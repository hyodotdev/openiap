import { describe, expect, it } from 'vitest';
import { buildASTSchema, parse } from 'graphql';
import { transformSchema } from '../codegen/core/transformer';
import { CSharpPlugin } from '../codegen/plugins/csharp';
import { DartPlugin } from '../codegen/plugins/dart';
import { GDScriptPlugin } from '../codegen/plugins/gdscript';
import { KotlinPlugin } from '../codegen/plugins/kotlin';
import { SwiftPlugin } from '../codegen/plugins/swift';
import {
  GRAPHQL_TO_CSHARP,
  GRAPHQL_TO_DART,
  GRAPHQL_TO_GDSCRIPT,
  GRAPHQL_TO_KOTLIN,
  GRAPHQL_TO_SWIFT,
  GRAPHQL_TO_TYPESCRIPT,
  SUPPORTED_GRAPHQL_SCALARS,
} from '../codegen/core/utils';
import { extractSchemaDeprecations } from '../schema-deprecations.mjs';

function transform(sdl: string, unionWrappers: string[] = []) {
  const source = `directive @openiapDeprecated(reason: String!) on OBJECT | INTERFACE | UNION | ENUM | INPUT_OBJECT
${sdl}`;
  return transformSchema({
    schema: buildASTSchema(parse(source)),
    markers: {
      unionWrappers: new Set(unionWrappers),
      futureFields: new Set(),
      issues: [],
    },
    deprecations: extractSchemaDeprecations([source]),
    sdlContents: new Map([['schema.graphql', source]]),
  });
}

describe('deprecation documentation transformation', () => {
  it('rejects ambiguous enum wire values and unmapped scalars', () => {
    expect(() => transform('enum Ambiguous { FooBar Foo_Bar }')).toThrow(
      'Ambiguous enum values FooBar and Foo_Bar both serialize as "foo-bar".',
    );
    expect(() => transform('scalar Money type Query { price: Money }')).toThrow('Unsupported GraphQL scalar Money');
    expect(() => transform('scalar Money type Query { ok: Boolean }')).toThrow('Unsupported GraphQL scalar Money');

    for (const mapping of [
      GRAPHQL_TO_TYPESCRIPT,
      GRAPHQL_TO_SWIFT,
      GRAPHQL_TO_KOTLIN,
      GRAPHQL_TO_DART,
      GRAPHQL_TO_GDSCRIPT,
      GRAPHQL_TO_CSHARP,
    ]) {
      expect(new Set(Object.keys(mapping))).toEqual(SUPPORTED_GRAPHQL_SCALARS);
    }
    for (const plugin of [
      new SwiftPlugin({ outputPath: 'Types.swift' }),
      new KotlinPlugin({ outputPath: 'Types.kt' }),
      new DartPlugin({ outputPath: 'types.dart' }),
      new GDScriptPlugin({ outputPath: 'types.gd' }),
      new CSharpPlugin({ outputPath: 'Types.cs' }),
    ]) {
      expect(() => plugin.mapScalar('Money')).toThrow('GraphQL scalar mapping');
    }
  });

  it('rejects SDL defaults that do not coerce to the declared type', () => {
    const query = 'type Query { ping(request: ProductRequest!): Boolean }';
    expect(() => transform(`enum ProductQueryType { InApp Subs } input ProductRequest { type: ProductQueryType = InAp } ${query}`)).toThrow(
      'ProductRequest.type default InAp is not a valid ProductQueryType.',
    );
    expect(() => transform(`input ProductRequest { count: Int = "ten" } ${query}`)).toThrow(
      'ProductRequest.count default "ten" is not a valid Int.',
    );
    expect(() => transform('type Query { ping(limit: Int = "ten"): Boolean }')).toThrow('Query.ping(limit) default "ten" is not a valid Int.');

    const schema = transform(`enum Category { TRANSACTIONAL } input Params { categories: [Category!] = TRANSACTIONAL } type Query { ping(params: Params): Boolean }`);
    expect(schema.inputs[0].fields[0].defaultValue).toEqual(['TRANSACTIONAL']);
  });

  it('records every legacy spelling in the IR and renders that set in every language', () => {
    const schema = transform('enum Mode { InApp BILLING_CHOICE Ios } type Query { mode: Mode }');
    expect(schema.enums[0].values.map((value) => [value.rawValue, value.legacyAliases])).toEqual([
      ['in-app', ['IN_APP', 'InApp']],
      ['billing-choice', ['BILLING_CHOICE']],
      ['ios', ['IOS', 'Ios']],
    ]);

    expect(new SwiftPlugin({ outputPath: 'Types.swift' }).generate(schema)).toContain('case "in-app", "IN_APP", "InApp":');
    expect(new KotlinPlugin({ outputPath: 'Types.kt' }).generate(schema)).toContain('"InApp" -> Mode.InApp');
    expect(new CSharpPlugin({ outputPath: 'Types.cs' }).generate(schema)).toContain('["InApp"] = Mode.InApp,');
    expect(new GDScriptPlugin({ outputPath: 'types.gd' }).generate(schema)).toContain('"InApp": Mode.IN_APP');
    // Dart matches case-insensitively, so it renders the normalized spellings.
    expect(new DartPlugin({ outputPath: 'types.dart' }).generate(schema)).toContain("case 'in-app':\n      case 'inapp':\n        return Mode.InApp;");
  });

  it('fails closed when ProductCommon platform defaults lose exact schema ownership', () => {
    const productContract = `
      enum IapPlatform { IOS Android Web Windows }
      enum ProductType { InApp Subs }
      interface ProductCommon {
        platform: IapPlatform!
        type: ProductType!
      }
      type ProductAndroid implements ProductCommon {
        platform: IapPlatform!
        type: ProductType!
      }
      type ProductIOS implements ProductCommon {
        platform: IapPlatform!
        type: ProductType!
      }
      type ProductSubscriptionAndroid implements ProductCommon {
        platform: IapPlatform!
        type: ProductType!
      }
      type ProductSubscriptionIOS implements ProductCommon {
        platform: IapPlatform!
        type: ProductType!
      }
      type ProductWeb implements ProductCommon {
        platform: IapPlatform!
        type: ProductType!
      }
      type ProductSubscriptionWeb implements ProductCommon {
        platform: IapPlatform!
        type: ProductType!
      }
      type ProductWindows implements ProductCommon {
        platform: IapPlatform!
        type: ProductType!
      }
      type ProductSubscriptionWindows implements ProductCommon {
        platform: IapPlatform!
        type: ProductType!
      }
      type Query { product: ProductAndroid }
    `;

    const schema = transform(productContract);
    expect(
      schema.objects.find((objectType) => objectType.name === 'ProductSubscriptionIOS')?.fields.find((field) => field.name === 'type')
        ?.defaultValue,
    ).toBe('subs');

    expect(() =>
      transform(
        productContract.replace(
          'type Query { product: ProductAndroid }',
          `type ProductVision implements ProductCommon {
            platform: IapPlatform!
            type: ProductType!
          }
          type Query { product: ProductAndroid }`,
        ),
      ),
    ).toThrow('ProductCommon platform-default coverage drifted');

    expect(() =>
      transform(
        productContract.replace(
          `type ProductIOS implements ProductCommon {
        platform: IapPlatform!`,
          `type ProductIOS implements ProductCommon {
        platform: String!`,
        ),
      ),
    ).toThrow('ProductIOS.platform platform-default contract must remain non-null IapPlatform');

    expect(() => transform(productContract.replace('IOS Android', 'IOS'))).toThrow(
      'ProductAndroid.platform platform default "android" is not a IapPlatform wire value',
    );
  });

  it('uses directive reasons once for object types and fields', () => {
    const schema = transform(`
      """Legacy offer metadata."""
      type LegacyOffer @openiapDeprecated(reason: "Use DiscountOffer instead. Scheduled for removal in client protocol 3.0.0.") {
        """Legacy identifier."""
        legacyId: String! @deprecated(reason: "Use id instead. Scheduled for removal in client protocol 3.0.0.")
      }

      """Legacy billing selector."""
      enum LegacyBillingMode @openiapDeprecated(reason: "Use BillingProgram instead. Scheduled for removal in client protocol 3.0.0.") {
        """Legacy choice."""
        LEGACY @deprecated(reason: "Use MODERN instead. Scheduled for removal in client protocol 3.0.0.")
        MODERN
      }
    `);
    const legacyOffer = schema.objects.find((object) => object.name === 'LegacyOffer');
    const legacyBillingMode = schema.enums.find((enumeration) => enumeration.name === 'LegacyBillingMode');

    expect(legacyOffer?.description).toBe(
      'Legacy offer metadata.\n@deprecated Use DiscountOffer instead. Scheduled for removal in client protocol 3.0.0.',
    );
    expect(legacyOffer?.fields[0]?.description).toBe(
      'Legacy identifier.\n@deprecated Use id instead. Scheduled for removal in client protocol 3.0.0.',
    );
    expect(legacyBillingMode?.description).toBe(
      'Legacy billing selector.\n@deprecated Use BillingProgram instead. Scheduled for removal in client protocol 3.0.0.',
    );
    expect(legacyBillingMode?.values[0]?.description).toBe(
      'Legacy choice.\n@deprecated Use MODERN instead. Scheduled for removal in client protocol 3.0.0.',
    );

    const kotlin = new KotlinPlugin({ outputPath: 'Types.kt' }).generate(schema);
    expect(kotlin).toContain(
      '@Deprecated("Use DiscountOffer instead. Scheduled for removal in client protocol 3.0.0.", ReplaceWith("DiscountOffer"))\npublic data class LegacyOffer(',
    );
    expect(kotlin).toContain(
      '    @Deprecated("Use id instead. Scheduled for removal in client protocol 3.0.0.", ReplaceWith("id"))\n    val legacyId:',
    );
    expect(new SwiftPlugin({ outputPath: 'Types.swift' }).generate(schema)).toContain(
      '    @available(*, deprecated, message: "Use id instead. Scheduled for removal in client protocol 3.0.0.")\n    public var legacyId:',
    );
    expect(new CSharpPlugin({ outputPath: 'Types.cs' }).generate(schema)).toContain(
      '    [Obsolete("Use id instead. Scheduled for removal in client protocol 3.0.0.")]\n    [JsonPropertyName("legacyId")]',
    );
    expect(new CSharpPlugin({ outputPath: 'Types.cs' }).generate(schema)).toContain(
      '    public string LegacyId { get; init; }',
    );
    expect(kotlin).toContain(
      '@Deprecated("Use BillingProgram instead. Scheduled for removal in client protocol 3.0.0.", ReplaceWith("BillingProgram"))\npublic enum class LegacyBillingMode',
    );
    expect(kotlin).toContain(
      '    @Deprecated("Use MODERN instead. Scheduled for removal in client protocol 3.0.0.", ReplaceWith("Modern"))\n    Legacy("legacy")',
    );
  });

  it('annotates deprecated Swift and Dart types, enum cases, and resolver methods', () => {
    const schema = transform(`
      type LegacyOffer @openiapDeprecated(reason: "Use DiscountOffer instead. Scheduled for removal in client protocol 3.0.0.") {
        id: String!
      }
      enum LegacyBillingMode {
        LEGACY @deprecated(reason: "Use MODERN instead. Scheduled for removal in client protocol 3.0.0.")
        MODERN
      }
      type Query {
        legacyOffer: LegacyOffer @deprecated(reason: "Use 'offer' instead. Scheduled for removal in client protocol 3.0.0.")
      }
    `);

    const swift = new SwiftPlugin({ outputPath: 'Types.swift' }).generate(schema);
    expect(swift).toContain(
      '@available(*, deprecated, message: "Use DiscountOffer instead. Scheduled for removal in client protocol 3.0.0.")\npublic struct LegacyOffer',
    );
    expect(swift).toContain(
      '    @available(*, deprecated, message: "Use MODERN instead. Scheduled for removal in client protocol 3.0.0.")\n    case legacy = "legacy"',
    );
    // An @available case stops Swift from synthesizing CaseIterable.
    expect(swift).toContain('    public static let allCases: [LegacyBillingMode] = [.legacy, .modern]');
    expect(swift).toContain(
      '    @available(*, deprecated, message: "Use \'offer\' instead. Scheduled for removal in client protocol 3.0.0.")\n    func legacyOffer() async throws',
    );
    expect(swift).toContain(
      '    @available(*, deprecated, message: "Use \'offer\' instead. Scheduled for removal in client protocol 3.0.0.")\n    public var legacyOffer: QueryLegacyOfferHandler?',
    );

    const dart = new DartPlugin({ outputPath: 'types.dart' }).generate(schema);
    expect(dart).toContain("@Deprecated('Use DiscountOffer instead. Scheduled for removal in client protocol 3.0.0.')\nclass LegacyOffer");
    expect(dart).toContain("  @Deprecated('Use MODERN instead. Scheduled for removal in client protocol 3.0.0.')\n  Legacy('legacy')");
    expect(dart).toContain("  @Deprecated('Use \\'offer\\' instead. Scheduled for removal in client protocol 3.0.0.')\n  Future<LegacyOffer?> legacyOffer();");
    expect(dart).toContain("  @Deprecated('Use \\'offer\\' instead. Scheduled for removal in client protocol 3.0.0.')\n  final QueryLegacyOfferHandler? legacyOffer;");
  });

  it('preserves shared-interface deprecations on Swift union accessors', () => {
    const schema = transform(`
      interface ResultCommon {
        legacy: String @deprecated(reason: "Use current instead. Scheduled for removal in client protocol 3.0.0.")
      }
      type FirstResult implements ResultCommon {
        legacy: String @deprecated(reason: "Use current instead. Scheduled for removal in client protocol 3.0.0.")
      }
      type SecondResult implements ResultCommon {
        legacy: String @deprecated(reason: "Use current instead. Scheduled for removal in client protocol 3.0.0.")
      }
      union Result = FirstResult | SecondResult
    `);

    const swift = new SwiftPlugin({ outputPath: 'Types.swift' }).generate(schema);
    expect(swift).toContain(
      '    @available(*, deprecated, message: "Use current instead. Scheduled for removal in client protocol 3.0.0.")\n    public var legacy:',
    );
  });

  it('preserves type-level reasons on operation roots', () => {
    const schema = transform(`
      """Legacy query root."""
      type Query @openiapDeprecated(reason: "Use the replacement root. Scheduled for removal in client protocol 3.0.0.") {
        value: String
      }
    `);

    expect(schema.operations[0]?.description).toBe(
      'Legacy query root.\n@deprecated Use the replacement root. Scheduled for removal in client protocol 3.0.0.',
    );
    expect(new GDScriptPlugin({ outputPath: 'types.gd' }).generate(schema)).toContain(
      '## Legacy query root. @deprecated Use the replacement root. Scheduled for removal in client protocol 3.0.0.\nclass Query:',
    );
    expect(new KotlinPlugin({ outputPath: 'Types.kt' }).generate(schema)).toContain(
      '@Deprecated("Use the replacement root. Scheduled for removal in client protocol 3.0.0.")\npublic interface Query',
    );
  });

  it('escapes Kotlin string templates in deprecation messages', () => {
    const schema = transform(`
      type Legacy @openiapDeprecated(reason: "Use $modern instead. Scheduled for removal in client protocol 3.0.0.") {
        value: String
      }
    `);

    const kotlin = new KotlinPlugin({ outputPath: 'Types.kt' }).generate(schema);
    expect(kotlin).toContain('@Deprecated("Use \\$modern instead. Scheduled for removal in client protocol 3.0.0.")');
    expect(kotlin).not.toContain('@Deprecated("Use $modern instead.');
  });

  it('emits blank Kotlin KDoc lines without trailing whitespace', () => {
    const schema = transform(`
      """First paragraph.

      Second paragraph."""
      type Example {
        value: String
      }
    `);

    const kotlin = new KotlinPlugin({ outputPath: 'Types.kt' }).generate(schema);
    expect(kotlin).toContain(' * First paragraph.\n *\n * Second paragraph.');
    expect(kotlin).not.toMatch(/[ \t]+$/m);
  });

  it('preserves operation argument reasons in every custom generator', () => {
    const schema = transform(`
      type Query {
        value(
          """Legacy selector."""
          legacy: String @deprecated(reason: "Use modern instead. Scheduled for removal in client protocol 3.0.0.")
        ): String
      }
    `);
    const plugins = [
      new SwiftPlugin({ outputPath: 'Types.swift' }),
      new KotlinPlugin({ outputPath: 'Types.kt' }),
      new DartPlugin({ outputPath: 'types.dart' }),
      new GDScriptPlugin({ outputPath: 'types.gd' }),
      new CSharpPlugin({ outputPath: 'Types.cs' }),
    ];

    for (const plugin of plugins) {
      expect(plugin.generate(schema)).toContain('@deprecated Use modern instead.');
    }
    const kotlin = new KotlinPlugin({ outputPath: 'Types.kt' }).generate(schema);
    expect(kotlin).toContain('@deprecated Use modern instead.');
    expect(kotlin).toContain('suspend fun value(legacy: String? = null): String?');
    expect(kotlin).not.toContain('@Deprecated("Use modern instead.');
  });

  it('warns on Kotlin operation handlers without unsafe ReplaceWith code', () => {
    const schema = transform(`
      type Query {
        legacy(value: String!): String @deprecated(reason: "Use modern instead. Scheduled for removal in client protocol 3.0.0.")
        modern(options: String!): String
      }
    `);

    const kotlin = new KotlinPlugin({ outputPath: 'Types.kt' }).generate(schema);
    const warning = '@Deprecated("Use modern instead. Scheduled for removal in client protocol 3.0.0.")';
    expect(kotlin).toContain(`${warning}\n    suspend fun legacy(`);
    expect(kotlin).toContain(`${warning}\n    val legacy: QueryLegacyHandler?`);
    expect(kotlin).not.toContain('@Deprecated("Use modern instead. Scheduled for removal in client protocol 3.0.0.", ReplaceWith("modern"))');
  });

  it('preserves reasons on custom VoidResult declarations', () => {
    const schema = transform(`
      """Generic completion result."""
      type VoidResult @openiapDeprecated(reason: "Use the operation return value instead. Scheduled for removal in client protocol 3.0.0.") {
        success: Boolean!
      }
    `);
    const plugins = [
      new SwiftPlugin({ outputPath: 'Types.swift' }),
      new KotlinPlugin({ outputPath: 'Types.kt' }),
      new DartPlugin({ outputPath: 'types.dart' }),
      new CSharpPlugin({ outputPath: 'Types.cs' }),
    ];

    for (const plugin of plugins) {
      expect(plugin.generate(schema)).toContain('@deprecated Use the operation return value instead.');
    }
    expect(new KotlinPlugin({ outputPath: 'Types.kt' }).generate(schema)).toContain(
      '@Deprecated("Use the operation return value instead. Scheduled for removal in client protocol 3.0.0.")\npublic typealias VoidResult = Unit',
    );
  });

  it('preserves reasons on result-union variants', () => {
    const schema = transform(
      `
        type LegacyResult {
          """Legacy result branch."""
          legacy: String @deprecated(reason: "Use modern instead. Scheduled for removal in client protocol 3.0.0.")
          modern: String
        }
      `,
      ['LegacyResult'],
    );
    const plugins = [
      new SwiftPlugin({ outputPath: 'Types.swift' }),
      new KotlinPlugin({ outputPath: 'Types.kt' }),
      new DartPlugin({ outputPath: 'types.dart' }),
      new CSharpPlugin({ outputPath: 'Types.cs' }),
    ];

    for (const plugin of plugins) {
      expect(plugin.generate(schema)).toContain('@deprecated Use modern instead.');
    }
    expect(new KotlinPlugin({ outputPath: 'Types.kt' }).generate(schema)).toContain(
      '@Deprecated("Use modern instead. Scheduled for removal in client protocol 3.0.0.", ReplaceWith("modern"))',
    );
  });

  it('fails closed when a custom input gains an unhandled field', () => {
    expect(() =>
      transform(`
        input RequestPurchaseProps {
          requestPurchase: RequestPurchasePropsByPlatforms
          requestSubscription: RequestSubscriptionPropsByPlatforms
          type: ProductQueryType = InApp
          unexpected: String
        }
        input RequestPurchasePropsByPlatforms {
          apple: String
          google: String
        }
        input RequestSubscriptionPropsByPlatforms {
          apple: String
          google: String
        }
        enum ProductQueryType { InApp Subs All }
      `),
    ).toThrow('RequestPurchaseProps custom input contract fields drifted');
    expect(() =>
      transform(`
        input DiscountOfferInputIOS {
          identifier: String!
          keyIdentifier: String!
          nonce: String!
          signature: String!
          timestamp: Float!
          unexpected: String
        }
      `),
    ).toThrow('DiscountOfferInputIOS custom input contract fields drifted');
  });

  it('fails closed when custom input type, nullability, or defaults drift', () => {
    expect(() =>
      transform(`
        input PurchaseInput {
          id: String!
          productId: String!
          ids: [String!]
          transactionDate: Float!
          purchaseToken: String
          store: IapStore
          quantity: Int!
          purchaseState: PurchaseState!
          isAutoRenewing: Boolean!
        }
        enum IapStore { Apple Google }
        enum PurchaseState { Purchased }
      `),
    ).toThrow('PurchaseInput.id custom input contract drifted');

    expect(() =>
      transform(`
        input DiscountOfferInputIOS {
          identifier: String!
          keyIdentifier: String!
          nonce: String!
          signature: String!
          timestamp: Int!
        }
      `),
    ).toThrow('DiscountOfferInputIOS.timestamp custom input contract drifted');

    expect(() =>
      transform(`
        input RequestPurchaseProps {
          requestPurchase: RequestPurchasePropsByPlatforms
          requestSubscription: RequestSubscriptionPropsByPlatforms
          type: ProductQueryType = Subs
        }
        input RequestPurchasePropsByPlatforms {
          apple: RequestPurchaseIosProps
          google: RequestPurchaseAndroidProps
        }
        input RequestSubscriptionPropsByPlatforms {
          apple: RequestSubscriptionIosProps
          google: RequestSubscriptionAndroidProps
        }
        input RequestPurchaseIosProps { value: String }
        input RequestPurchaseAndroidProps { value: String }
        input RequestSubscriptionIosProps { value: String }
        input RequestSubscriptionAndroidProps { value: String }
        enum ProductQueryType { InApp Subs All }
      `),
    ).toThrow('RequestPurchaseProps.type custom input contract drifted');
  });

  it('fails closed when nested platform input projections drift', () => {
    expect(() =>
      transform(`
        input RequestPurchasePropsByPlatforms {
          apple: RequestPurchaseIosProps
          google: String
        }
        input RequestPurchaseIosProps { value: String }
        input RequestPurchaseAndroidProps { value: String }
      `),
    ).toThrow('RequestPurchasePropsByPlatforms.google custom input contract drifted');
  });

  it('requires exact concrete projections of interface field deprecations', () => {
    const schema = transform(`
      interface LegacyCommon {
        platform: String @deprecated(reason: "Use store instead. Scheduled for removal in client protocol 3.0.0.")
      }
      type LegacyAndroid implements LegacyCommon {
        platform: String @deprecated(reason: "Use store instead. Scheduled for removal in client protocol 3.0.0.")
      }
    `);
    const legacy = schema.objects.find((object) => object.name === 'LegacyAndroid');

    expect(legacy?.fields[0]?.description).toBe('@deprecated Use store instead. Scheduled for removal in client protocol 3.0.0.');
    expect(new GDScriptPlugin({ outputPath: 'types.gd' }).generate(schema)).toContain(
      '## @deprecated Use store instead. Scheduled for removal in client protocol 3.0.0.\n\tvar platform: Variant = null',
    );
  });

  it('fails closed when an implementation omits or conflicts with interface deprecation guidance', () => {
    expect(() =>
      transform(`
        interface LegacyCommon {
          platform: String @deprecated(reason: "Use store instead. Scheduled for removal in client protocol 3.0.0.")
        }
        type LegacyAndroid implements LegacyCommon {
          platform: String
        }
      `),
    ).toThrow('must repeat the exact interface-owned deprecation guidance');

    expect(() =>
      transform(`
        interface LegacyCommon {
          platform: String @deprecated(reason: "Use store instead. Scheduled for removal in client protocol 3.0.0.")
        }
        type LegacyAndroid implements LegacyCommon {
          platform: String @deprecated(reason: "Use purchaseStore instead. Scheduled for removal in client protocol 3.0.0.")
        }
      `),
    ).toThrow('conflicts with the exact interface-owned deprecation guidance');
  });

  it('fails closed when descriptions duplicate directive-owned tags', () => {
    expect(() =>
      transform(`
        """
        Legacy offer metadata.
        @deprecated Manual duplicate.
        """
        type LegacyOffer @openiapDeprecated(reason: "Canonical reason. Scheduled for removal in client protocol 3.0.0.") {
          id: String
        }
      `),
    ).toThrow('duplicates directive-owned @deprecated guidance');
  });

  it('fails closed for an explicitly empty canonical reason', () => {
    expect(() =>
      transform(`
        type LegacyOffer @openiapDeprecated(reason: "") {
          id: String
        }
      `),
    ).toThrow('must declare exactly one non-empty string');
  });

  it('fails closed for missing or unknown type-level directive arguments', () => {
    expect(() =>
      transform(`
        type LegacyOffer @openiapDeprecated {
          id: String
        }
      `),
    ).toThrow();

    expect(() =>
      transform(`
        type LegacyOffer @openiapDeprecated(foo: "Use DiscountOffer instead.") {
          id: String
        }
      `),
    ).toThrow();
  });
});

describe('generation marker transformation', () => {
  it('fails closed when a union wrapper has a required field', () => {
    expect(() =>
      transform(
        `
          type Result {
            value: String!
          }
        `,
        ['Result'],
      ),
    ).toThrow('Result # => Union wrapper fields must all be nullable; required: value.');
  });

  it('fails closed when a union wrapper is empty', () => {
    expect(() =>
      transform(
        `
          type Result
        `,
        ['Result'],
      ),
    ).toThrow('Result # => Union wrapper must declare at least one nullable result field.');
  });

  it('fails closed when a union wrapper targets an operation root', () => {
    expect(() =>
      transform(
        `
          type Query {
            value: String
          }
        `,
        ['Query'],
      ),
    ).toThrow('Query cannot use # => Union because operation root types cannot be union wrappers.');
  });
});
