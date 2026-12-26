import { describe, expect, test } from "bun:test";
import {
  auditActiveCodeExampleSource,
  auditCanonicalOfferDocs,
  auditKotlinTabPlatform,
  auditReleaseNotePackageLinks,
  auditReleaseNoteVersionAnchors,
  auditSubscriptionFailureDocs,
  auditVerifyPurchaseDocs,
  findWebhookTransportDrift,
  type CanonicalOfferDocsSources,
} from "./audit-docs";

describe("Kotlin tab platforms", () => {
  const tab = (key: string, code: string) =>
    `<LanguageTabs>{{ ${key}: (<CodeBlock language="kotlin">{\`${code}\`}</CodeBlock>) }}</LanguageTabs>`;

  test.each([
    "kmpIAP.syncIOS()",
    "import io.github.hyochan.kmpiap.kmpIapInstance",
    "suspend fun syncIOS(): Boolean",
  ])("flags KMP code under kotlin: %s", (code) => {
    expect(auditKotlinTabPlatform("sync.tsx", tab("kotlin", code))).toEqual([
      expect.objectContaining({ rule: "R16" }),
    ]);
    expect(auditKotlinTabPlatform("sync.tsx", tab("kmp", code))).toEqual([]);
  });

  test("accepts Android code that mentions KMP in a comment", () => {
    const code = "// kmpIAP is under KMP.\nopenIapStore.fetchProducts(request)";
    expect(auditKotlinTabPlatform("fetch.tsx", tab("kotlin", code))).toEqual(
      [],
    );
  });
});

describe("subscription failure docs", () => {
  const validClaims = `
    React Native, Expo, and native promise APIs reject on failure.
    React Native and Expo hooks call <code>onError</code> before rethrowing.
    Godot's compatibility boolean helper still maps failure to{' '}<code>false</code>.
  `;
  const renderPage = (body: string) => `
    export default function Page() {
      return <main>${body}</main>;
    }
  `;
  const valid = renderPage(validClaims);

  test("rejects obsolete React Native false-fallback guidance", () => {
    const source = renderPage(`${validClaims}
      React Native's root helper
      and hook map failures to{' '}<code>false</code>`);

    expect(auditSubscriptionFailureDocs("has-active.tsx", source)).toEqual([
      expect.objectContaining({ rule: "R15" }),
    ]);
  });

  test("ignores obsolete guidance in JSX comments", () => {
    const source = renderPage(`${validClaims}
      {/* React Native's root helper and hook map failures to <code>false</code> */}`);

    expect(auditSubscriptionFailureDocs("has-active.tsx", source)).toEqual([]);
  });

  test("accepts rejection guidance", () => {
    expect(auditSubscriptionFailureDocs("has-active.tsx", valid)).toEqual([]);
  });

  for (const [name, claim] of [
    [
      "promise rejection guidance",
      "React Native, Expo, and native promise APIs reject on failure.",
    ],
    [
      "hook rejection guidance",
      "React Native and Expo hooks call <code>onError</code> before rethrowing.",
    ],
    [
      "Godot false-fallback guidance",
      "Godot's compatibility boolean helper still maps failure to{' '}<code>false</code>.",
    ],
  ] as const) {
    test(`requires ${name}`, () => {
      expect(
        auditSubscriptionFailureDocs(
          "has-active.tsx",
          valid.replace(claim, ""),
        ),
      ).toEqual([expect.objectContaining({ rule: "R15" })]);
    });
  }

  test("rejects the wrong false-fallback owner", () => {
    expect(
      auditSubscriptionFailureDocs(
        "has-active.tsx",
        valid.replace("Godot's compatibility", "React Native compatibility"),
      ),
    ).toEqual([expect.objectContaining({ rule: "R15" })]);
  });

  for (const [name, source] of [
    ["JSX comments", renderPage(`{/* ${validClaims} */}`)],
    [
      "code blocks",
      renderPage(`<CodeBlock language="text">{\`${validClaims}\`}</CodeBlock>`),
    ],
  ] as const) {
    test(`${name} do not satisfy rendered guidance`, () => {
      expect(
        auditSubscriptionFailureDocs("has-active.tsx", source),
      ).toHaveLength(3);
    });
  }
});

describe("verify purchase type docs", () => {
  const valid = `
    <AnchorLink id="verify-purchase-result-ios"><table><tbody><tr><td><code>isValid</code></td></tr></tbody></table></AnchorLink>
    <AnchorLink id="verify-purchase-result-android"><table><tbody><tr><td><code>isValid</code></td></tr></tbody></table></AnchorLink>
    <AnchorLink id="verify-purchase-result-horizon"><table><tbody><tr><td><code>isValid</code></td></tr></tbody></table></AnchorLink>
  `;
  const generatedTypes = `export interface VerifyPurchaseResultCommon { isValid: boolean; }`;

  test("accepts uniform validity without the removed Horizon alias", () => {
    expect(
      auditVerifyPurchaseDocs("verify-purchase.tsx", valid, generatedTypes),
    ).toEqual([]);
  });

  test("rejects a missing Horizon validity field", () => {
    const drifts = auditVerifyPurchaseDocs(
      "verify-purchase.tsx",
      valid.replace(
        '<AnchorLink id="verify-purchase-result-horizon"><table><tbody><tr><td><code>isValid</code></td></tr>',
        '<AnchorLink id="verify-purchase-result-horizon"><table><tbody>',
      ),
      generatedTypes,
    );
    expect(drifts.some((drift) => drift.message.includes("Horizon"))).toBe(
      true,
    );
  });

  test("rejects a missing iOS validity field", () => {
    const drifts = auditVerifyPurchaseDocs(
      "verify-purchase.tsx",
      valid.replace("<tr><td><code>isValid</code></td></tr>", ""),
      generatedTypes,
    );
    expect(drifts.some((drift) => drift.message.includes("iOS"))).toBe(true);
  });

  test("rejects duplicate required fields in one result table", () => {
    const duplicate = valid.replace(
      '<AnchorLink id="verify-purchase-result-ios"><table><tbody>',
      '<AnchorLink id="verify-purchase-result-ios"><table><tbody><tr><td><code>isValid</code></td></tr>',
    );

    const drifts = auditVerifyPurchaseDocs(
      "verify-purchase.tsx",
      duplicate,
      generatedTypes,
    );

    expect(drifts.some((drift) => drift.message.includes("iOS"))).toBe(true);
  });

  test("rejects the removed Horizon success field even when described as deprecated", () => {
    const invalid = valid.replace(
      '<AnchorLink id="verify-purchase-result-horizon"><table><tbody>',
      '<AnchorLink id="verify-purchase-result-horizon"><table><tbody><tr><td><code>success</code></td><td>Deprecated alias for <code>isValid</code></td></tr>',
    );
    expect(
      auditVerifyPurchaseDocs("verify-purchase.tsx", invalid, generatedTypes),
    ).toEqual([
      expect.objectContaining({
        rule: "R14",
        message: expect.stringContaining("removed"),
      }),
    ]);
  });
});

const VALID_GENERATED_OFFER_TYPES = {
  typescript:
    "export type DiscountOfferType = 'introductory' | 'promotional' | 'one-time';",
  swift: `
enum DiscountOfferType: String {
  case introductory = "introductory"
  case promotional = "promotional"
  case oneTime = "one-time"
}`.trim(),
  kotlin: `
enum class DiscountOfferType(val rawValue: String) {
  Introductory("introductory"),
  Promotional("promotional"),
  OneTime("one-time")
}`.trim(),
  dart: `
enum DiscountOfferType {
  Introductory('introductory'),
  Promotional('promotional'),
  OneTime('one-time');
}`.trim(),
} as const;

type OfferTypeLanguage = keyof typeof VALID_GENERATED_OFFER_TYPES;

const offerTypeBlock = (language: OfferTypeLanguage, source: string): string =>
  `<CodeBlock language="${language}">{\`
${source}
\`}</CodeBlock>`;

const offerTypeBlockPattern = (language: OfferTypeLanguage): RegExp =>
  new RegExp(
    `<CodeBlock language="${language}">\\{\\\`[\\s\\S]*?\\\`\\}</CodeBlock>`,
  );

const replaceRequired = (
  source: string,
  search: string | RegExp,
  replacement: string,
): string => {
  const replaced = source.replace(search, replacement);
  if (replaced === source) {
    throw new Error(`Required fixture replacement did not match: ${search}`);
  }
  return replaced;
};

const VALID_DISCOUNT_OFFER_TYPE_BLOCKS = (
  Object.entries(VALID_GENERATED_OFFER_TYPES) as [OfferTypeLanguage, string][]
)
  .map(([language, source]) => offerTypeBlock(language, source))
  .join("\n");

const renderPage = (name: string, body: string): string =>
  `const ${name} = () => (<>${body}</>); export default ${name};`;

describe("active docs code-example audit", () => {
  test("flags recurring cross-language phantom patterns", () => {
    const source = [
      '<CodeBlock language="csharp">{`@Deprecated("old") Task<Boolean> Run()`}</CodeBlock>',
      '<CodeBlock language="dart">{`iap.purchaseUpdatedStream.listen(onPurchase); iap.finishTransaction(purchase);`}</CodeBlock>',
      '<CodeBlock language="swift">{`let store = OpenIapStore.shared; subscription.remove()`}</CodeBlock>',
      '<CodeBlock language="typescript">{`await verifyPurchase({ purchase, serverUrl: url }); await requestPurchase({ sku: "x" });`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`println("Offer token: ${offer.offerToken}")`}</CodeBlock>',
    ].join("\n");

    const drifts = auditActiveCodeExampleSource("/tmp/active.tsx", source);
    expect(drifts.map((drift) => drift.rule)).toEqual([
      "R11",
      "R11",
      "R11",
      "R11",
      "R11",
      "R11",
      "R11",
      "R11",
    ]);
  });

  test("accepts the current listener and purchase shapes", () => {
    const source = [
      '<CodeBlock language="dart">{`iap.purchaseUpdatedListener.listen(onPurchase); await iap.finishTransaction(purchase: purchase);`}</CodeBlock>',
      '<CodeBlock language="typescript">{`await requestPurchase({ request: { apple: { sku: "x" } }, type: "in-app" });`}</CodeBlock>',
    ].join("\n");

    expect(auditActiveCodeExampleSource("/tmp/active.tsx", source)).toEqual([]);
  });

  test("flags unchecked connections and unobserved async listeners", () => {
    const source = [
      '<CodeBlock language="typescript">{`await initConnection(); purchaseUpdatedListener(async (purchase) => finish(purchase)); useIAP({ onPurchaseSuccess: async (purchase) => finish(purchase) });`}</CodeBlock>',
      '<CodeBlock language="dart">{`await iap.initConnection(); iap.purchaseUpdatedListener.listen((purchase) async { await finish(purchase); });`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`store.initConnection(null)`}</CodeBlock>',
      '<CodeBlock language="csharp">{`await mutation.InitConnectionAsync(); stream.Subscribe(async purchase => await FinishAsync(purchase));`}</CodeBlock>',
      '<CodeBlock language="gdscript">{`await iap.init_connection()`}</CodeBlock>',
    ].join("\n");

    expect(
      auditActiveCodeExampleSource("/tmp/active.tsx", source).map(
        (drift) => drift.message,
      ),
    ).toEqual([
      expect.stringContaining("TypeScript examples must check"),
      expect.stringContaining("TypeScript event listeners"),
      expect.stringContaining("TypeScript hook callbacks"),
      expect.stringContaining("Flutter examples must check"),
      expect.stringContaining("Flutter stream listeners"),
      expect.stringContaining("Kotlin and KMP examples must check"),
      expect.stringContaining("MAUI examples must check"),
      expect.stringContaining("MAUI observable listeners"),
      expect.stringContaining("Godot examples must check"),
    ]);
  });

  test("accepts checked connections and failure-handling listeners", () => {
    const source = [
      '<CodeBlock language="typescript">{`const connected = await initConnection(); purchaseUpdatedListener((purchase) => { void finish(purchase).catch(onError); }); useIAP({ onPurchaseSuccess: (purchase) => { void finish(purchase).catch(onError); } });`}</CodeBlock>',
      '<CodeBlock language="dart">{`final connected = await iap.initConnection(); iap.purchaseUpdatedListener.listen((purchase) { unawaited(finish(purchase).catchError(onError)); });`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`check(store.initConnection(null))`}</CodeBlock>',
      '<CodeBlock language="csharp">{`var connected = await mutation.InitConnectionAsync(); stream.Subscribe(purchase => _ = FinishSafelyAsync(purchase));`}</CodeBlock>',
      '<CodeBlock language="gdscript">{`if not await iap.init_connection(): return`}</CodeBlock>',
    ].join("\n");

    expect(auditActiveCodeExampleSource("/tmp/active.tsx", source)).toEqual([]);
  });

  test("flags unchecked teardown results", () => {
    const source = [
      '<CodeBlock language="typescript">{`await endConnection();`}</CodeBlock>',
      '<CodeBlock language="swift">{`try? await OpenIapModule.shared.endConnection()`}</CodeBlock>',
      '<CodeBlock language="dart">{`await iap.endConnection();`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`store.endConnection()`}</CodeBlock>',
      '<CodeBlock language="csharp">{`await mutation.EndConnectionAsync();`}</CodeBlock>',
      '<CodeBlock language="gdscript">{`await iap.end_connection()`}</CodeBlock>',
    ].join("\n");

    expect(
      auditActiveCodeExampleSource("/tmp/active.tsx", source).map(
        (drift) => drift.message,
      ),
    ).toEqual([
      expect.stringContaining("TypeScript examples must check"),
      expect.stringContaining("Swift module examples must check"),
      expect.stringContaining("Flutter examples must check"),
      expect.stringContaining("Kotlin and KMP examples must check"),
      expect.stringContaining("MAUI examples must check"),
      expect.stringContaining("Godot examples must check"),
    ]);
  });

  test("flags inline unchecked teardown results", () => {
    const source = [
      '<CodeBlock language="typescript">{`if (disposing) await endConnection();`}</CodeBlock>',
      '<CodeBlock language="swift">{`if disposing { try? await OpenIapModule.shared.endConnection() }`}</CodeBlock>',
      '<CodeBlock language="dart">{`if (disposing) await iap.endConnection();`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`if (disposing) store.endConnection()`}</CodeBlock>',
      '<CodeBlock language="csharp">{`if (disposing) await mutation.EndConnectionAsync();`}</CodeBlock>',
      '<CodeBlock language="gdscript">{`if disposing: await iap.end_connection()`}</CodeBlock>',
    ].join("\n");

    expect(
      auditActiveCodeExampleSource("/tmp/active.tsx", source).map(
        (drift) => drift.message,
      ),
    ).toEqual([
      expect.stringContaining("TypeScript examples must check"),
      expect.stringContaining("Swift module examples must check"),
      expect.stringContaining("Flutter examples must check"),
      expect.stringContaining("Kotlin and KMP examples must check"),
      expect.stringContaining("MAUI examples must check"),
      expect.stringContaining("Godot examples must check"),
    ]);
  });

  test("accepts checked teardown results", () => {
    const source = [
      '<CodeBlock language="typescript">{`const ended = await endConnection(); if (!ended) warn();`}</CodeBlock>',
      '<CodeBlock language="typescript">{`if (!(await endConnection())) warn();`}</CodeBlock>',
      '<CodeBlock language="swift">{`let ended = try await OpenIapModule.shared.endConnection(); if !ended { warn() }`}</CodeBlock>',
      '<CodeBlock language="swift">{`if !(try await OpenIapModule.shared.endConnection()) { warn() }`}</CodeBlock>',
      '<CodeBlock language="swift">{`try await store.endConnection()`}</CodeBlock>',
      '<CodeBlock language="dart">{`final ended = await iap.endConnection(); if (!ended) warn();`}</CodeBlock>',
      '<CodeBlock language="dart">{`if (!await iap.endConnection()) warn();`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`val ended = store.endConnection(); if (!ended) warn()`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`if (!store.endConnection()) warn()`}</CodeBlock>',
      '<CodeBlock language="csharp">{`var ended = await mutation.EndConnectionAsync(); if (!ended) Warn();`}</CodeBlock>',
      '<CodeBlock language="csharp">{`if (!await mutation.EndConnectionAsync()) Warn();`}</CodeBlock>',
      '<CodeBlock language="gdscript">{`var ended = await iap.end_connection(); if not ended: warn()`}</CodeBlock>',
      '<CodeBlock language="gdscript">{`if not await iap.end_connection(): warn()`}</CodeBlock>',
    ].join("\n");

    expect(auditActiveCodeExampleSource("/tmp/active.tsx", source)).toEqual([]);
  });

  test("audits formatted multiline CodeBlock children", () => {
    const source = `<CodeBlock language="dart">
      {\`iap.purchaseUpdatedStream.listen(onPurchase);\`}
    </CodeBlock>`;

    expect(auditActiveCodeExampleSource("/tmp/active.tsx", source)).toEqual([
      expect.objectContaining({ rule: "R11", line: 2 }),
    ]);
  });

  test("flags offer-token logging across formatted lines", () => {
    const source = `<CodeBlock language="kotlin">{\`println(
  offer.offerToken
)\`}</CodeBlock>`;

    expect(auditActiveCodeExampleSource("/tmp/active.tsx", source)).toEqual([
      expect.objectContaining({ rule: "R11", line: 1 }),
    ]);
  });

  test("flags a top-level Godot purchase sku", () => {
    const source = `<CodeBlock language="gdscript">{\`var props = Types.RequestPurchaseProps.new()
props.sku = "premium"\`}</CodeBlock>`;

    expect(auditActiveCodeExampleSource("/tmp/active.tsx", source)).toEqual([
      expect.objectContaining({ rule: "R11", line: 1 }),
    ]);
  });

  test("flags obsolete Kotlin and KMP requestPurchase named arguments", () => {
    const source = [
      '<CodeBlock language="kotlin">{`iapStore.requestPurchase(activity = activity, props = request)`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`kmpIAP.requestPurchase(props = request)`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`openIapStore.requestPurchase(activity = activity, props = request)`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`OpenIapStore().requestPurchase(props = request)`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`stores[0].requestPurchase(props = request)`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`store./* current instance */requestPurchase(props = request)`}</CodeBlock>',
    ].join("\n");

    expect(auditActiveCodeExampleSource("/tmp/active.tsx", source)).toEqual([
      expect.objectContaining({ rule: "R11" }),
      expect.objectContaining({ rule: "R11" }),
      expect.objectContaining({ rule: "R11" }),
      expect.objectContaining({ rule: "R11" }),
      expect.objectContaining({ rule: "R11" }),
      expect.objectContaining({ rule: "R11" }),
    ]);
  });

  test("accepts current Kotlin and KMP requestPurchase calls", () => {
    const source = [
      '<CodeBlock language="kotlin">{`iapStore.requestPurchase(request)`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`kmpIAP.requestPurchase(RequestPurchaseProps(...))`}</CodeBlock>',
      '<CodeBlock language="kotlin">{`requestPurchase(validLocalProps)`}</CodeBlock>',
    ].join("\n");

    expect(auditActiveCodeExampleSource("/tmp/active.tsx", source)).toEqual([]);
  });
});

const validOfferDocsSources = (
  overrides: {
    discountOffer?: string;
    subscriptionOffer?: string;
    searchData?: string;
    generatedOfferTypes?: Partial<Record<OfferTypeLanguage, string>>;
  } = {},
): CanonicalOfferDocsSources => ({
  discountOffer: {
    file: "/tmp/discount-offer.tsx",
    source: renderPage(
      "DiscountOfferPage",
      overrides.discountOffer ??
        `<p>DiscountOffer represents one-time products on Android via ProductDetails.OneTimePurchaseOfferDetails.</p>
${VALID_DISCOUNT_OFFER_TYPE_BLOCKS}`,
    ),
  },
  subscriptionOffer: {
    file: "/tmp/subscription-offer.tsx",
    source: renderPage(
      "SubscriptionOfferPage",
      overrides.subscriptionOffer ??
        "<p>SubscriptionOffer maps to Product.SubscriptionOffer and ProductDetails.SubscriptionOfferDetails.</p>",
    ),
  },
  searchData: {
    file: "/tmp/searchData.ts",
    source:
      overrides.searchData ??
      `export const apiData = [
  {
    id: 'discount-offer',
    title: 'DiscountOffer',
    category: 'Types',
    path: '/docs/types/discount-offer',
  },
  {
    id: 'subscription-offer',
    title: 'SubscriptionOffer',
    category: 'Types',
    path: '/docs/types/subscription-offer',
  },
];`,
  },
  generatedOfferTypes: Object.fromEntries(
    (
      Object.entries(VALID_GENERATED_OFFER_TYPES) as [
        OfferTypeLanguage,
        string,
      ][]
    ).map(([language, source]) => [
      language,
      {
        file: `/tmp/generated-${language}-types`,
        source: overrides.generatedOfferTypes?.[language] ?? source,
      },
    ]),
  ) as CanonicalOfferDocsSources["generatedOfferTypes"],
});

describe("canonical offer docs audit", () => {
  test("accepts canonical one-time, subscription, and search semantics", () => {
    expect(auditCanonicalOfferDocs(validOfferDocsSources())).toEqual([]);
  });

  test("derives TypeScript wire values from the generated SSOT", () => {
    const drifts = auditCanonicalOfferDocs(
      validOfferDocsSources({
        generatedOfferTypes: {
          typescript:
            "export type DiscountOfferType = 'introductory' | 'promotional' | 'one-time' | 'seasonal';",
        },
      }),
    );

    expect(drifts).toEqual([
      expect.objectContaining({
        rule: "R12",
        message: expect.stringContaining(
          "'introductory', 'promotional', 'one-time', and 'seasonal'",
        ),
      }),
    ]);
  });

  test.each([
    [
      "swift",
      replaceRequired(
        VALID_GENERATED_OFFER_TYPES.swift,
        '  case oneTime = "one-time"',
        '  case oneTime = "one-time"\n  case seasonal = "seasonal"',
      ),
    ],
    [
      "kotlin",
      replaceRequired(
        VALID_GENERATED_OFFER_TYPES.kotlin,
        '  OneTime("one-time")',
        '  OneTime("one-time"),\n  Seasonal("seasonal")',
      ),
    ],
    [
      "dart",
      replaceRequired(
        VALID_GENERATED_OFFER_TYPES.dart,
        "  OneTime('one-time');",
        "  OneTime('one-time'),\n  Seasonal('seasonal');",
      ),
    ],
  ] as const)(
    "derives %s members from the generated SSOT",
    (language, generatedSource) => {
      const drifts = auditCanonicalOfferDocs(
        validOfferDocsSources({
          generatedOfferTypes: {
            [language]: generatedSource,
          },
        }),
      );

      expect(drifts).toEqual([
        expect.objectContaining({
          rule: "R12",
          message: expect.stringContaining(
            `The canonical DiscountOffer ${language} snippet must declare exactly the generated DiscountOfferType members`,
          ),
        }),
      ]);
    },
  );

  test("reads generated Swift cases before the raw-value initializers", () => {
    const generatedSwift = replaceRequired(
      VALID_GENERATED_OFFER_TYPES.swift,
      '  case oneTime = "one-time"\n}',
      `  case oneTime = "one-time"

  public init?(rawValue: String) {
    switch rawValue {
    case "one-time", "ONE_TIME", "OneTime":
      self = .oneTime
    default:
      return nil
    }
  }

  public init(from decoder: Decoder) throws {
    self = Self(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .promotional
  }
}`,
    );

    expect(
      auditCanonicalOfferDocs(
        validOfferDocsSources({
          generatedOfferTypes: { swift: generatedSwift },
        }),
      ),
    ).toEqual([]);
  });

  test("does not cascade docs errors when the TypeScript SSOT is invalid", () => {
    const drifts = auditCanonicalOfferDocs(
      validOfferDocsSources({
        generatedOfferTypes: {
          typescript: "export interface NotDiscountOfferType {}",
        },
      }),
    );

    expect(drifts).toEqual([
      expect.objectContaining({
        file: "/tmp/generated-typescript-types",
        rule: "R12",
        message:
          "The generated TypeScript SSOT must declare DiscountOfferType as a string-literal union.",
      }),
    ]);
  });

  test("flags missing one-time Android native semantics", () => {
    const drifts = auditCanonicalOfferDocs(
      validOfferDocsSources({
        discountOffer: `<p>A generic cross-platform discount.</p>
${VALID_DISCOUNT_OFFER_TYPE_BLOCKS}`,
      }),
    );

    expect(drifts).toEqual([
      expect.objectContaining({
        rule: "R12",
        message: expect.stringContaining("OneTimePurchaseOfferDetails"),
      }),
      expect.objectContaining({
        rule: "R12",
        message: expect.stringContaining("one-time product offers"),
      }),
    ]);
  });

  test("does not accept comments or CodeBlocks as native semantic evidence", () => {
    const decoyBlock = `<CodeBlock language="text">{\`
ProductDetails.OneTimePurchaseOfferDetails
Product.SubscriptionOffer
ProductDetails.SubscriptionOfferDetails
Android one-time
\`}</CodeBlock>`;
    const drifts = auditCanonicalOfferDocs(
      validOfferDocsSources({
        discountOffer: `<div>
  {/* ProductDetails.OneTimePurchaseOfferDetails; Android one-time */}
  ${decoyBlock}
  ${VALID_DISCOUNT_OFFER_TYPE_BLOCKS}
</div>`,
        subscriptionOffer: `<div>
  {/* Product.SubscriptionOffer and ProductDetails.SubscriptionOfferDetails */}
  ${decoyBlock}
</div>`,
      }),
    );

    expect(drifts).toEqual([
      expect.objectContaining({
        file: "/tmp/discount-offer.tsx",
        message: expect.stringContaining("OneTimePurchaseOfferDetails"),
      }),
      expect.objectContaining({
        file: "/tmp/discount-offer.tsx",
        message: expect.stringContaining("one-time product offers"),
      }),
      expect.objectContaining({
        file: "/tmp/subscription-offer.tsx",
        message: expect.stringContaining("Product.SubscriptionOffer"),
      }),
      expect.objectContaining({
        file: "/tmp/subscription-offer.tsx",
        message: expect.stringContaining(
          "ProductDetails.SubscriptionOfferDetails",
        ),
      }),
    ]);
  });

  test("does not accept unused JSX declarations as rendered semantic evidence", () => {
    const sources = validOfferDocsSources({
      discountOffer: `<p>A generic cross-platform discount.</p>
${VALID_DISCOUNT_OFFER_TYPE_BLOCKS}`,
    });
    sources.discountOffer.source +=
      "\nconst UNUSED_DECOY = <div>ProductDetails.OneTimePurchaseOfferDetails Android one-time product offers</div>;";

    expect(auditCanonicalOfferDocs(sources)).toEqual([
      expect.objectContaining({
        file: "/tmp/discount-offer.tsx",
        message: expect.stringContaining("OneTimePurchaseOfferDetails"),
      }),
      expect.objectContaining({
        file: "/tmp/discount-offer.tsx",
        message: expect.stringContaining("one-time product offers"),
      }),
    ]);
  });

  test("audits prose rendered by local JSX components", () => {
    const sources = validOfferDocsSources({
      discountOffer: `<LocalClaim />
<p>DiscountOffer represents one-time products on Android via ProductDetails.OneTimePurchaseOfferDetails.</p>
${VALID_DISCOUNT_OFFER_TYPE_BLOCKS}`,
    });
    sources.discountOffer.source = `const LocalClaim = () => <p>WinBack is supported.</p>;
${sources.discountOffer.source}`;

    expect(auditCanonicalOfferDocs(sources)).toEqual([
      expect.objectContaining({
        file: "/tmp/discount-offer.tsx",
        rule: "R12",
        message: expect.stringContaining("WinBack"),
      }),
    ]);
  });

  test("ignores forbidden claims that occur only in comments or CodeBlocks", () => {
    const commentsAndExamples = `<div>
  {/* Product.SubscriptionOffer SubscriptionOfferDetails WinBack */}
  <CodeBlock language="text">{\`Product.SubscriptionOffer SubscriptionOfferDetails WinBack\`}</CodeBlock>
</div>`;
    const sources = validOfferDocsSources();

    expect(
      auditCanonicalOfferDocs({
        ...sources,
        discountOffer: {
          ...sources.discountOffer,
          source: `${sources.discountOffer.source}\n${commentsAndExamples}`,
        },
        subscriptionOffer: {
          ...sources.subscriptionOffer,
          source: `${sources.subscriptionOffer.source}\n${commentsAndExamples}`,
        },
      }),
    ).toEqual([]);
  });

  test("flags subscription mappings and invented WinBack claims on DiscountOffer", () => {
    const drifts = auditCanonicalOfferDocs(
      validOfferDocsSources({
        discountOffer: `<p>Android one-time products use OneTimePurchaseOfferDetails.</p>
<p>Maps to Product.SubscriptionOffer and SubscriptionOfferDetails.</p>
<p>WinBack is supported.</p>
${VALID_DISCOUNT_OFFER_TYPE_BLOCKS}`,
      }),
    );

    expect(drifts).toEqual([
      expect.objectContaining({
        line: 2,
        message: expect.stringContaining("Product.SubscriptionOffer"),
      }),
      expect.objectContaining({
        line: 2,
        message: expect.stringContaining("SubscriptionOfferDetails"),
      }),
      expect.objectContaining({
        line: 3,
        message: expect.stringContaining("WinBack"),
      }),
    ]);
  });

  test("flags an invented WinBack claim on SubscriptionOffer", () => {
    const drifts = auditCanonicalOfferDocs(
      validOfferDocsSources({
        subscriptionOffer:
          "<p>SubscriptionOffer maps to Product.SubscriptionOffer and ProductDetails.SubscriptionOfferDetails, and includes WinBack.</p>",
      }),
    );

    expect(drifts).toEqual([
      expect.objectContaining({
        rule: "R12",
        line: 1,
        message: expect.stringContaining("WinBack"),
      }),
    ]);
  });

  test("requires both native subscription offer mappings", () => {
    for (const [subscriptionOffer, missingType] of [
      [
        "<p>SubscriptionOffer maps to ProductDetails.SubscriptionOfferDetails.</p>",
        "Product.SubscriptionOffer",
      ],
      [
        "<p>SubscriptionOffer maps to Product.SubscriptionOffer.</p>",
        "ProductDetails.SubscriptionOfferDetails",
      ],
      ["<p>A generic subscription offer.</p>", "Product.SubscriptionOffer"],
    ] as const) {
      const drifts = auditCanonicalOfferDocs(
        validOfferDocsSources({ subscriptionOffer }),
      );

      expect(drifts).toContainEqual(
        expect.objectContaining({
          rule: "R12",
          message: expect.stringContaining(missingType),
        }),
      );
    }
  });

  test("flags incorrect DiscountOfferType wire casing and extra members", () => {
    for (const declaration of [
      "type DiscountOfferType = 'Introductory' | 'Promotional' | 'OneTime';",
      "type DiscountOfferType = 'introductory' | 'promotional' | 'one-time' | 'legacy';",
    ]) {
      const discountOffer = replaceRequired(
        VALID_DISCOUNT_OFFER_TYPE_BLOCKS,
        offerTypeBlockPattern("typescript"),
        offerTypeBlock("typescript", declaration),
      );
      const drifts = auditCanonicalOfferDocs(
        validOfferDocsSources({
          discountOffer: `<p>DiscountOffer represents one-time products on Android via ProductDetails.OneTimePurchaseOfferDetails.</p>
${discountOffer}`,
        }),
      );

      expect(drifts).toEqual([
        expect.objectContaining({
          rule: "R12",
          line: 3,
          message: expect.stringContaining(
            "exactly the generated wire values 'introductory', 'promotional', and 'one-time'",
          ),
        }),
      ]);
    }
  });

  test("accepts a multiline TypeScript union with leading delimiters", () => {
    const discountOffer = replaceRequired(
      VALID_DISCOUNT_OFFER_TYPE_BLOCKS,
      offerTypeBlockPattern("typescript"),
      `<CodeBlock language="typescript">{\`
type DiscountOfferType =
  | 'introductory'
  | 'promotional'
  | 'one-time';
\`}</CodeBlock>`,
    );

    expect(
      auditCanonicalOfferDocs(
        validOfferDocsSources({
          discountOffer: `<p>DiscountOffer represents one-time products on Android via ProductDetails.OneTimePurchaseOfferDetails.</p>
${discountOffer}`,
        }),
      ),
    ).toEqual([]);
  });

  test("accepts a parenthesized TypeScript union", () => {
    const discountOffer = replaceRequired(
      VALID_DISCOUNT_OFFER_TYPE_BLOCKS,
      offerTypeBlockPattern("typescript"),
      `<CodeBlock language="typescript">{\`
type DiscountOfferType = (
  | 'introductory'
  | 'promotional'
  | 'one-time'
);
\`}</CodeBlock>`,
    );

    expect(
      auditCanonicalOfferDocs(
        validOfferDocsSources({
          discountOffer: `<p>DiscountOffer represents one-time products on Android via ProductDetails.OneTimePurchaseOfferDetails.</p>
${discountOffer}`,
        }),
      ),
    ).toEqual([]);
  });

  test("ignores commented TypeScript declarations", () => {
    const discountOffer = replaceRequired(
      VALID_DISCOUNT_OFFER_TYPE_BLOCKS,
      offerTypeBlockPattern("typescript"),
      `<CodeBlock language="typescript">{\`
// type DiscountOfferType = 'introductory' | 'promotional' | 'one-time';
\`}</CodeBlock>`,
    );
    const drifts = auditCanonicalOfferDocs(
      validOfferDocsSources({
        discountOffer: `<p>DiscountOffer represents one-time products on Android via ProductDetails.OneTimePurchaseOfferDetails.</p>
${discountOffer}`,
      }),
    );

    expect(drifts).toEqual([
      expect.objectContaining({
        rule: "R12",
        message: expect.stringContaining("TypeScript snippet"),
      }),
    ]);
  });

  test("ignores generated-language enum declarations inside comments and strings", () => {
    for (const language of ["swift", "kotlin", "dart"] as const) {
      const canonical = VALID_GENERATED_OFFER_TYPES[language];
      const stringDecoy =
        language === "swift"
          ? `let decoy = """
${canonical}
"""`
          : language === "kotlin"
            ? `val decoy = """
${canonical}
"""`
            : `const decoy = r'''
${canonical}
''';`;
      const wrongDeclaration = replaceRequired(
        canonical,
        "one-time",
        "OneTime",
      );
      const brokenBlock = offerTypeBlock(
        language,
        `/*
${canonical}
*/
${stringDecoy}
${wrongDeclaration}`,
      );
      const discountOffer = replaceRequired(
        VALID_DISCOUNT_OFFER_TYPE_BLOCKS,
        offerTypeBlockPattern(language),
        brokenBlock,
      );

      expect(
        auditCanonicalOfferDocs(
          validOfferDocsSources({
            discountOffer: `<p>DiscountOffer represents one-time products on Android via ProductDetails.OneTimePurchaseOfferDetails.</p>
${discountOffer}`,
          }),
        ),
      ).toEqual([
        expect.objectContaining({
          rule: "R12",
          message: expect.stringContaining(`${language} snippet`),
        }),
      ]);
    }
  });

  test("ignores nested Swift enum declarations when selecting the canonical declaration", () => {
    const canonical = VALID_GENERATED_OFFER_TYPES.swift;
    const wrongDeclaration = replaceRequired(canonical, "one-time", "OneTime");
    const brokenBlock = offerTypeBlock(
      "swift",
      `struct Decoy {
${canonical}
}
${wrongDeclaration}`,
    );
    const discountOffer = replaceRequired(
      VALID_DISCOUNT_OFFER_TYPE_BLOCKS,
      offerTypeBlockPattern("swift"),
      brokenBlock,
    );

    expect(
      auditCanonicalOfferDocs(
        validOfferDocsSources({
          discountOffer: `<p>DiscountOffer represents one-time products on Android via ProductDetails.OneTimePurchaseOfferDetails.</p>
${discountOffer}`,
        }),
      ),
    ).toEqual([
      expect.objectContaining({
        rule: "R12",
        message: expect.stringContaining("swift snippet"),
      }),
    ]);
  });

  test("flags incorrect generated-language DiscountOfferType wire values", () => {
    for (const [language, brokenBlock] of [
      [
        "swift",
        `<CodeBlock language="swift">{\`
enum DiscountOfferType: String {
  case introductory = "introductory"
  case promotional = "promotional"
  case oneTime = "OneTime"
}
\`}</CodeBlock>`,
      ],
      [
        "kotlin",
        `<CodeBlock language="kotlin">{\`
enum class DiscountOfferType(val rawValue: String) {
  Introductory("introductory"),
  Promotional("promotional"),
  OneTime("OneTime")
}
\`}</CodeBlock>`,
      ],
      [
        "dart",
        `<CodeBlock language="dart">{\`
enum DiscountOfferType {
  Introductory('introductory'),
  Promotional('promotional'),
  OneTime('OneTime');
}
\`}</CodeBlock>`,
      ],
    ] as const) {
      const discountOffer = replaceRequired(
        VALID_DISCOUNT_OFFER_TYPE_BLOCKS,
        offerTypeBlockPattern(language),
        brokenBlock,
      );
      const drifts = auditCanonicalOfferDocs(
        validOfferDocsSources({
          discountOffer: `<p>DiscountOffer represents one-time products on Android via ProductDetails.OneTimePurchaseOfferDetails.</p>
${discountOffer}`,
        }),
      );

      expect(drifts).toEqual([
        expect.objectContaining({
          rule: "R12",
          message: expect.stringContaining(`${language} snippet`),
        }),
      ]);
    }
  });

  test("flags unmatched extra generated-language enum members", () => {
    for (const [language, brokenBlock] of [
      [
        "swift",
        `<CodeBlock language="swift">{\`
enum DiscountOfferType: String {
  case introductory = "introductory"
  case promotional = "promotional"
  case oneTime = "one-time",
       legacy = "legacy"
}
\`}</CodeBlock>`,
      ],
      [
        "kotlin",
        `<CodeBlock language="kotlin">{\`
enum class DiscountOfferType(val rawValue: String) {
  Introductory("introductory"),
  Promotional("promotional"),
  OneTime("one-time"),
  Legacy
}
\`}</CodeBlock>`,
      ],
      [
        "dart",
        `<CodeBlock language="dart">{\`
enum DiscountOfferType {
  Introductory('introductory'),
  Promotional('promotional'),
  OneTime('one-time'),
  Legacy("legacy");
}
\`}</CodeBlock>`,
      ],
    ] as const) {
      const discountOffer = replaceRequired(
        VALID_DISCOUNT_OFFER_TYPE_BLOCKS,
        offerTypeBlockPattern(language),
        brokenBlock,
      );
      const drifts = auditCanonicalOfferDocs(
        validOfferDocsSources({
          discountOffer: `<p>DiscountOffer represents one-time products on Android via ProductDetails.OneTimePurchaseOfferDetails.</p>
${discountOffer}`,
        }),
      );

      expect(drifts).toEqual([
        expect.objectContaining({
          rule: "R12",
          message: expect.stringContaining(`${language} snippet`),
        }),
      ]);
    }
  });

  test("accepts valid Swift combined cases and Dart double quotes", () => {
    const swiftCombined = `<CodeBlock language="swift">{\`
enum DiscountOfferType: String {
  case introductory = "introductory",
       promotional = "promotional",
       oneTime = "one-time"
}
\`}</CodeBlock>`;
    const dartDoubleQuoted = `<CodeBlock language="dart">{\`
enum DiscountOfferType {
  Introductory("introductory"),
  Promotional("promotional"),
  OneTime("one-time");
}
\`}</CodeBlock>`;
    const discountOffer = replaceRequired(
      replaceRequired(
        VALID_DISCOUNT_OFFER_TYPE_BLOCKS,
        offerTypeBlockPattern("swift"),
        swiftCombined,
      ),
      offerTypeBlockPattern("dart"),
      dartDoubleQuoted,
    );

    expect(
      auditCanonicalOfferDocs(
        validOfferDocsSources({
          discountOffer: `<p>DiscountOffer represents one-time products on Android via ProductDetails.OneTimePurchaseOfferDetails.</p>
${discountOffer}`,
        }),
      ),
    ).toEqual([]);
  });

  test("flags legacy native search routes and missing canonical entries", () => {
    const legacySearchData = `export const apiData = [
  {
    title: 'DiscountOffer',
    path: '/docs/types/ios/discount-offer-ios',
  },
  {
    title: 'SubscriptionOffer',
    path: '/docs/types/android/subscription-offer-android',
  },
];`;
    const wrongRouteDrifts = auditCanonicalOfferDocs(
      validOfferDocsSources({ searchData: legacySearchData }),
    );

    expect(wrongRouteDrifts).toEqual([
      expect.objectContaining({
        line: 4,
        message: expect.stringContaining("/docs/types/discount-offer"),
      }),
      expect.objectContaining({
        line: 8,
        message: expect.stringContaining("/docs/types/subscription-offer"),
      }),
    ]);

    const missingEntryDrifts = auditCanonicalOfferDocs(
      validOfferDocsSources({ searchData: "export const apiData = [];" }),
    );
    expect(missingEntryDrifts).toEqual([
      expect.objectContaining({
        message: expect.stringContaining("canonical DiscountOffer entry"),
      }),
      expect.objectContaining({
        message: expect.stringContaining("canonical SubscriptionOffer entry"),
      }),
    ]);
  });

  test("ignores commented search entries and path-like description strings", () => {
    const commentedEntries = `export const apiData = [];
// { title: 'DiscountOffer', path: '/docs/types/discount-offer' }
/* { title: 'SubscriptionOffer', path: '/docs/types/subscription-offer' } */`;
    const commentedDrifts = auditCanonicalOfferDocs(
      validOfferDocsSources({ searchData: commentedEntries }),
    );
    expect(commentedDrifts).toEqual([
      expect.objectContaining({
        message: expect.stringContaining("canonical DiscountOffer entry"),
      }),
      expect.objectContaining({
        message: expect.stringContaining("canonical SubscriptionOffer entry"),
      }),
    ]);

    const misleadingDescriptions = `export const apiData = [
  {
    title: 'DiscountOffer',
    description: "path: '/docs/types/discount-offer'",
    path: '/wrong-discount-path',
  },
  {
    title: 'SubscriptionOffer',
    description: "path: '/docs/types/subscription-offer'",
    path: '/wrong-subscription-path',
  },
];`;
    const pathDrifts = auditCanonicalOfferDocs(
      validOfferDocsSources({ searchData: misleadingDescriptions }),
    );
    expect(pathDrifts).toEqual([
      expect.objectContaining({
        line: 5,
        message: expect.stringContaining("/wrong-discount-path"),
      }),
      expect.objectContaining({
        line: 10,
        message: expect.stringContaining("/wrong-subscription-path"),
      }),
    ]);
  });

  test("finds canonical search paths across indentation and nested formatting", () => {
    const reformattedSearchData = `export const apiData = [
\t{
\t\tmetadata: {
\t\t\tpath: '/internal/discount-offer-metadata',
\t\t},
\t\ttitle: 'DiscountOffer',
\t\tpath: '/docs/types/discount-offer',
\t},
    { metadata: { path: '/internal/subscription-offer-metadata' }, title: 'SubscriptionOffer', path: '/docs/types/subscription-offer' },
];`;

    expect(
      auditCanonicalOfferDocs(
        validOfferDocsSources({ searchData: reformattedSearchData }),
      ),
    ).toEqual([]);
  });

  test("accepts parenthesized and typed apiData array initializers", () => {
    const entries = `[
  { title: 'DiscountOffer', path: '/docs/types/discount-offer' },
  { title: 'SubscriptionOffer', path: '/docs/types/subscription-offer' },
]`;
    for (const searchData of [
      `export const apiData = (${entries});`,
      `export const apiData = ${entries} as const;`,
      `export const apiData = ${entries} satisfies readonly SearchItem[];`,
    ]) {
      expect(
        auditCanonicalOfferDocs(validOfferDocsSources({ searchData })),
      ).toEqual([]);
    }
  });

  test("accepts wrapped apiData elements and string properties", () => {
    const searchData = `export const apiData = [
  ({
    title: ('DiscountOffer' as const),
    path: '/docs/types/discount-offer' as const,
  }),
  ({
    title: 'SubscriptionOffer' as const,
    path: ('/docs/types/subscription-offer'),
  } as const),
];`;

    expect(
      auditCanonicalOfferDocs(validOfferDocsSources({ searchData })),
    ).toEqual([]);
  });

  test("ignores nested apiData shadow declarations", () => {
    const searchData = `export const apiData = [
  { title: 'DiscountOffer', path: '/docs/types/discount-offer' },
  { title: 'SubscriptionOffer', path: '/docs/types/subscription-offer' },
];
function shadow() {
  const apiData = [];
  return apiData;
}`;

    expect(
      auditCanonicalOfferDocs(validOfferDocsSources({ searchData })),
    ).toEqual([]);
  });

  test("parses search entries after nested template literals", () => {
    const searchData = [
      "export const apiData = [",
      "  {",
      "    title: 'DiscountOffer',",
      "    description: `outer ${`}`}`,",
      "    path: '/docs/types/discount-offer',",
      "  },",
      "  {",
      "    title: 'SubscriptionOffer',",
      "    description: `outer ${`}`}`,",
      "    path: '/docs/types/subscription-offer',",
      "  },",
      "];",
    ].join("\n");

    expect(
      auditCanonicalOfferDocs(validOfferDocsSources({ searchData })),
    ).toEqual([]);
  });

  test("ignores braces inside search strings and comments", () => {
    const edgeCases = [
      `export const apiData = [
  {
    title: 'DiscountOffer',
    description: 'Placeholder {value',
    path: '/docs/types/discount-offer',
  },
  {
    title: 'SubscriptionOffer',
    description: "Quoted } delimiter",
    path: '/docs/types/subscription-offer',
  },
];`,
      `export const apiData = [
  {
    title: 'DiscountOffer',
    // Ignore an unmatched {
    path: '/docs/types/discount-offer',
  },
  {
    title: 'SubscriptionOffer',
    // Ignore an unmatched }
    path: '/docs/types/subscription-offer',
  },
];`,
      `export const apiData = [
  {
    title: 'DiscountOffer',
    /* Ignore an unmatched { */
    path: '/docs/types/discount-offer',
  },
  {
    title: 'SubscriptionOffer',
    /* Ignore an unmatched } */
    path: '/docs/types/subscription-offer',
  },
];`,
    ];

    for (const searchData of edgeCases) {
      expect(
        auditCanonicalOfferDocs(validOfferDocsSources({ searchData })),
      ).toEqual([]);
    }
  });
});

describe("R15 webhook transport constants", () => {
  const vectors = {
    headers: {
      signature: "openiap-signature",
      timestamp: "openiap-timestamp",
      eventId: "openiap-event-id",
      deliveryId: "openiap-delivery-id",
    },
    toleranceSeconds: 300,
  };

  const specification = `
#### 9.4.3 Response semantics

| Consumer returns            | Emitter behaviour                |
| --------------------------- | -------------------------------- |
| \`2xx\`                     | Delivered                        |
| \`408\`, \`429\`, \`5xx\`     | Retry                            |
| \`3xx\`                     | Permanent failure; do not follow |
| Other \`4xx\`               | Permanent failure; do not retry  |
| Timeout or connection error | Retry                            |

### 6.4 Delivery guarantees
`;
  const allResponseRows = `
      { response: '2xx', behavior: 'Delivered' },
      { response: '408, 429, 5xx', behavior: 'Retry' },
      { response: '3xx', behavior: 'Permanent failure; do not follow' },
      { response: 'Other 4xx', behavior: 'Permanent failure; do not retry' },
      { response: 'Timeout or connection error', behavior: 'Retry' },`;
  const page = (
    rows: string,
    window = "|now - timestamp| &lt;= 300 seconds",
    responseRows = allResponseRows,
  ) => `
    const HEADER_ROWS: HeaderRow[] = [
${rows}
    ];
    const RESPONSE_ROWS: ResponseRow[] = [
${responseRows}
    ];
    <p>Accept only when <code>${window}</code>.</p>
  `;

  const allRows = Object.values(vectors.headers)
    .map((h) => `      { header: '${h}', value: 'x', authority: 'y' },`)
    .join("\n");

  const rowsWith = (replaced: string, by: string) =>
    allRows.replace(`header: '${replaced}'`, `header: '${by}'`);
  const audit = (source: string, spec = specification) =>
    findWebhookTransportDrift(source, vectors, spec);

  test("accepts a page that names every header and states the window", () => {
    expect(audit(page(allRows))).toEqual([]);
  });

  test("rejects a header renamed by suffix", () => {
    const drift = audit(
      page(rowsWith("openiap-delivery-id", "openiap-delivery-identifier")),
    );
    expect(drift.map((d) => d.message)).toEqual([
      "Webhook docs must name the openiap-delivery-id header the protocol publishes.",
    ]);
  });

  test("rejects a header renamed by prefix", () => {
    const drift = audit(
      page(rowsWith("openiap-signature", "x-openiap-signature")),
    );
    expect(drift).toHaveLength(1);
    expect(drift[0]?.message).toContain("openiap-signature");
  });

  test("rejects a header replaced outright", () => {
    const drift = audit(page(rowsWith("openiap-timestamp", "x-ts")));
    expect(drift).toHaveLength(1);
  });

  // A code sample elsewhere on the page carries the same `header: '...'` shape.
  // Only the rendered table is the contract, so a deleted row must still fail.
  test("rejects a renamed row when a code sample repeats the old name", () => {
    const source =
      page(rowsWith("openiap-event-id", "x-evt")) +
      "<pre>{`fetch(url, { headers: { header: 'openiap-event-id' } })`}</pre>";
    expect(audit(source)).toHaveLength(1);
  });

  test("rejects a widened replay window", () => {
    const drift = audit(page(allRows, "|now - timestamp| &lt;= 600 seconds"));
    expect(drift).toHaveLength(1);
    expect(drift[0]?.message).toContain("300");
  });

  // A bare 300 anywhere in the page is not the rule; the comparison is.
  test("rejects a page carrying 300 without the comparison", () => {
    const source = page(allRows, "retry after 300 attempts");
    expect(audit(source)).toHaveLength(1);
  });

  test("rejects a missing response class", () => {
    const source = page(
      allRows,
      undefined,
      allResponseRows.replace(
        "      { response: '3xx', behavior: 'Permanent failure; do not follow' },\n",
        "",
      ),
    );
    expect(audit(source)).toEqual([
      expect.objectContaining({
        message: "Webhook response rows must match SPEC.md §9.4.3 exactly.",
      }),
    ]);
  });

  test("rejects response behavior that differs from the specification", () => {
    const source = page(
      allRows,
      undefined,
      allResponseRows.replace(
        "Permanent failure; do not retry",
        "Permanent failure",
      ),
    );
    expect(audit(source)).toHaveLength(1);
  });

  test("reports a missing header table", () => {
    const drift = audit("<p>nothing here</p>");
    expect(drift.some((d) => d.message.includes("HEADER_ROWS"))).toBe(true);
  });
});

describe("release note version anchors", () => {
  const card = (id: string, anchors = "") => `    {
      id: '${id}',
      date: new Date('2026-09-17'),
      element: (
        <div key="${id}">
${anchors}          <h5>Package Releases</h5>
        </div>
      ),
    },
`;
  const tagSpans = `          {MY_RELEASES.map((release) => (
            <span key={release.tag} id={release.tag} aria-hidden="true" />
          ))}
`;

  test("flags a card that lists releases without a span per tag", () => {
    const drifts = auditReleaseNoteVersionAnchors(
      "releases.tsx",
      card("new-card-2026-09-17"),
      new Set(),
    );
    expect(drifts).toHaveLength(1);
    expect(drifts[0].message).toContain("new-card-2026-09-17");
    expect(drifts[0].line).toBeGreaterThan(0);
  });

  test("accepts a card that renders a hidden span per release tag", () => {
    expect(
      auditReleaseNoteVersionAnchors(
        "releases.tsx",
        card("new-card-2026-09-17", tagSpans),
        new Set(),
      ),
    ).toEqual([]);
  });

  test("ignores a card with no Package Releases list", () => {
    const prose = `    {
      id: 'prose-only-2026-09-17',
      date: new Date('2026-09-17'),
      element: (
        <div key="prose-only-2026-09-17">
          <p>No packages here.</p>
        </div>
      ),
    },
`;
    expect(
      auditReleaseNoteVersionAnchors("releases.tsx", prose, new Set()),
    ).toEqual([]);
  });

  test("respects the grandfathered set", () => {
    expect(
      auditReleaseNoteVersionAnchors(
        "releases.tsx",
        card("old-card-2026-01-01"),
        new Set(["old-card-2026-01-01"]),
      ),
    ).toEqual([]);
  });
});

describe("release note package links", () => {
  const block = (heading: string, item: string) => `
          <h5>${heading}</h5>
          <ul>
            <li>${item}</li>
          </ul>
`;
  const linked =
    '<a href="https://github.com/hyodotdev/openiap/releases/tag/google-9.9.9">openiap-google 9.9.9</a>';

  test("accepts a linked package release", () => {
    expect(
      auditReleaseNotePackageLinks(
        "releases.tsx",
        block("Package Releases", linked),
      ),
    ).toEqual([]);
  });

  test("flags a package release without its GitHub Release link", () => {
    const drifts = auditReleaseNotePackageLinks(
      "releases.tsx",
      block("Package Releases", "openiap-google 9.9.9"),
    );
    expect(drifts).toHaveLength(1);
    expect(drifts[0].rule).toBe("R9");
  });

  test("rejects a Planned Package Releases heading", () => {
    const drifts = auditReleaseNotePackageLinks(
      "releases.tsx",
      block("Planned Package Releases", linked),
    );
    expect(drifts).toHaveLength(1);
    expect(drifts[0].message).toContain("Planned Package Releases");
  });
});
