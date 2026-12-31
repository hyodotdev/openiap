# OpenIAP Client Specification Conventions

`specs/client` is the authored source of truth for the OpenIAP client API and
multiplatform type system. Its publishable npm package is
`@hyodotdev/openiap-client-protocol`; the private repository root is not that package.

This directory is a specification and code-generation toolchain, not a hosted
service. It may publish generated types and portable client source artifacts,
including the `kit-api`, `purchase-flow`, `purchase-flow-core`, and
`purchase-flow-confirmers` helpers
copied into JavaScript SDKs, but it must not own deployment configuration,
production credentials, runtime data, or migrations.
Hosted and store implementations belong under `packages/` or `libraries/`.

The independent server-side Commerce Protocol is its sibling at
`specs/commerce-protocol`. Never add its schema layers to this
directory's `schema-files.mjs` or merge the two generation pipelines.

## Files

Before changing the public contract, follow the
[Public Contract Design Gate](../../knowledge/internal/02-architecture.md#public-contract-design-gate).
Hyo reviews the concrete design before merge; IAPKit uses the same
vendor-independent contract as other verification services.

Keep the published `/purchase-flow-vectors` keys and optional adapter-evidence
fields in `PurchaseFlowPurchase` compatible through minor releases. Removing
them requires a separately reviewed major design.

- The layout matches `specs/commerce-protocol`: `schema/` holds the authored
  SDL (`*.graphql`) and nothing else, `src/` the hand-written code the package
  publishes (`kit-api`, `purchase-flow*`), `generated/` the generated types,
  `vectors/` the shared purchase-flow vectors, and `test/` the tests. `data/`
  holds the store registry and capability matrix, which are not published.
- `schema-files.mjs` is the ordered production schema inventory SSOT. Generator
  code must import it directly. Do not add parallel schema lists or external
  generator manifests.
- `schema-source-utils.mjs` owns source identity normalization and block-string
  line detection shared by every SDL metadata extractor.
- `schema-markers.mjs` is the only parser for `# Future` and `# => Union`.
- `schema-deprecations.mjs` is the only extractor and validator for canonical
  deprecation metadata.
- `custom-input-contracts.ts` is the typed shape/default SSOT for every input
  that a generator projects or aliases specially. Plugins must not maintain
  parallel field lists.
- `generated-sync-manifest.mjs` is the only generated source/target path map
  used by platform sync and commit-time drift checks. Groups without an
  `exportKey` are library-to-library mirrors (such as react-native-iap's
  `errorMapping.ts` into expo-iap) that the client package does not publish.
  Expo owns its `src/purchase-flow.ts` compatibility facade so its deep imports
  can retire independently; its core and adapters remain generated mirrors.
- `data/store-registry.json` owns provider ids, aliases, tiers, and reports; see
  [02-architecture.md](../../knowledge/internal/02-architecture.md#store-providers)
  and regenerate consumers with `bun run stores:generate` from the repo root.
- `schema/type.graphql`: common cross‑platform SDL only.
- `schema/type-ios.graphql`: iOS‑specific SDL only.
- `schema/type-android.graphql`: Android‑specific SDL only.
- `schema/type-web.graphql`: hosted‑checkout SDL only.
- `schema/type-windows.graphql`: Microsoft Store SDL only.

## Released compatibility

CI checks the Client SDL against the PR base and every stable Client release
from the [minimum checked version](compatibility.json).
This compares the published schema shape and existing input field and operation
argument defaults. Runtime behavior is verified by the Client conformance and
purchase-flow tests. Changing the compatibility floor
requires an approved design and migration guidance.

## Platform Suffix Rules

- iOS‑specific identifiers include `IOS` when it appears as the final suffix.
- Example: `requestPurchaseIOS`, `SubscriptionPeriodIOS`, `VerifyPurchaseResultIOS`.
- If the iOS marker appears mid‑identifier (i.e., more words follow), use `Ios`.
  - Example: `ProductIosType`, `RequestPurchaseIosProps`.
- Android‑specific identifiers use `Android` (PascalCase) and typically as a suffix.
  - Example: `ProductAndroid`, `PurchaseAndroid`, `RequestSubscriptionAndroidProps`.

## Type and Field Casing

- Types, interfaces, inputs, unions: PascalCase.
- Fields and arguments: camelCase.
- iOS/Android fields should follow the same suffix rules as types
  (e.g., `displayNameIOS`, `offerTokenAndroid`).
- Enum values: see [Enums](#enums). Generated clients serialize every value
  as kebab-case (e.g., `PurchaseUpdated` → `purchase-updated`).

## Enums

- Enum names: PascalCase (e.g., `ProductType`).
- Enum values: PascalCase (`Consumable`, `FreeTrial`, `PayAsYouGo`). Enums that
  mirror Play Billing constants use CONSTANT_CASE (`BILLING_CHOICE`,
  `TRANSACTIONAL`). Renaming an existing value is a breaking schema change, so
  keep the spelling an enum already uses.
- The wire value is kebab-case in every language (`FreeTrial` and `FREE_TRIAL`
  both become `free-trial`). Compare against that string, not the SDL name.
- Decoders also accept each value's SDL name and its CONSTANT_CASE spelling.
  The transformer records that set as `legacyAliases` in the IR, and every
  plugin renders exactly it.
- Output decoding maps an unrecognized value to the enum's `Unknown*` case when
  it has one; input decoding always rejects unrecognized values.

## Defaults

- Prefer explicit defaults for input fields and arguments using `=` in SDL.
  - Example: `type: ProductQueryType = InApp`.
- The transformer coerces every default against its declared type and fails
  generation on an invalid one.
- When decoding JSON, an omitted key means the default in every language.
  Swift, Kotlin, Dart, and GDScript treat an explicit `null` the same way; C#
  keeps it as `null` (or rejects it for a non-null field), since C# apps build
  inputs in code rather than decode them.
- Document defaults in the field description if behavior matters.

## Field and Operation Descriptions

- A description is copied verbatim into every generated language, so it is the
  most duplicated prose in the repo. Keep it to the contract: one line on what
  the API does, the single point a caller gets wrong without it, the
  availability line, and the `See:` link.
- Do not restate the docs page's per-platform behavior matrix here. Link to it.
  Full rule and examples:
  [`knowledge/internal/03-coding-style.md`](../../knowledge/internal/03-coding-style.md#doc-comments-are-not-the-docs-site).
- Existing operation descriptions in `api.graphql` run two lines at the median.
  A description several times that length is a signal that it belongs on the
  docs page instead.

## API Availability Comments

- Lead with the OpenIAP release that exposes the API, then state the upstream
  platform requirement as compatibility context.
- Android example: `Available in OpenIAP 2.1.0 / openiap-google 2.3.0
(requires Play Billing 9.1.0+).`
- Do not document a new OpenIAP field only as `Play Billing 9.1.0+`; consumers
  need the spec and platform-package versions to know which SDK release contains
  it.

## Unions

- Cross‑platform unions combine platform types (e.g., `Product = ProductAndroid | ProductIOS`).
- `ProductOrSubscription` intentionally composes the generated `Product` and
  `ProductSubscription` union wrappers. This nested-union form is an OpenIAP
  code-generation DSL extension, not a portable executable GraphQL service
  schema. Use `bun run generate`; do not feed these SDL files directly to
  general-purpose client generators.
- When a wrapper object should behave like a union in generated code (e.g.,
  `FetchProductsResult`, `RequestPurchaseResult`), precede the type definition
  with a `# => Union` comment in the SDL:

  ```graphql
  # => Union
  type RequestPurchaseResult {
    purchase: Purchase
    purchases: [Purchase!]
  }
  ```

  A marked wrapper must be a non-root object with at least one field, and every
  field must be nullable so exactly one result branch can be represented.
  Query, Mutation, Subscription, empty wrappers, and wrappers with required
  fields are rejected. The shared transformer then flattens the wrapper into
  the appropriate union type in TypeScript/Dart/Swift/Kotlin outputs while
  keeping the SDL schema intact.

- Only `*Args` wrapper inputs (and `VoidResult`) are collapsed to inline
  scalars in generated clients. Structural wrappers (e.g.,
  `PricingPhasesAndroid`) stay as interfaces/structs even if they contain a
  single field.

## SDL Organization Guidance

- Common interfaces and shared inputs remain in `type.graphql`.
- Platform-specific types/inputs/enums live in their respective files and include
  platform suffixes per the above rules.
- List all enum declarations at the top of each SDL file, before type, interface,
  or input definitions.

## Examples

- iOS types: `ProductIOS`, `ProductSubscriptionIOS`, `SubscriptionInfoIOS`, `RenewalInfoIOS`.
- iOS inputs: `RequestPurchaseIosProps`, `DiscountOfferInputIOS`.
- Android types: `ProductAndroid`, `ProductSubscriptionAndroid`.
- Enums: `ProductTypeIOS { Consumable, NonConsumable }`,
  `PaymentModeIOS { FreeTrial, PayAsYouGo }`.
- When multiple platform types share a base interface, keep the common prefix
  aligned across the variants. Example: the `ProductCommon` interface is
  implemented by `ProductAndroid`, `ProductIOS`, `ProductSubscriptionAndroid`,
  and `ProductSubscriptionIOS` so they are easy to discover together.

## Notes

- Enum values are API‑visible; changing them is a breaking change.
- Keep platform suffixes consistent to avoid ambiguity in codegen and resolvers.
- Use standard `@deprecated(reason: "...")` only on fields, arguments, input
  fields, and enum values. Named types use the project-scoped
  `@openiapDeprecated(reason: "...")` directive declared in `schema.graphql`.
  Descriptions must not duplicate either directive as an `@deprecated` tag.
  When an object implements a deprecated interface field, the interface owns
  the canonical reason, but every concrete field must repeat that exact
  directive because GraphQL introspection does not inherit field metadata.
  The IR transformer rejects an omitted or conflicting concrete projection
  and emits only one generated deprecation tag per concrete field.
- Resolver fields (Query/Mutation) model asynchronous behavior. The docs refer
  to these as `Future`. Mark each one with a `# Future` comment in the SDL; the
  schema linter rejects a Query or Mutation field without it. Every generator
  makes Query and Mutation fields asynchronous (`Promise<…>` in TypeScript), so
  the marker documents that and does not select it.

---

## Code Generation Architecture

Every language, TypeScript included, is generated from one IR built from the
schema inventory and contract metadata.

### Generation Flow

```text
GraphQL Schema (schema/*.graphql)
         ↓
    Inventory + metadata + custom-input contracts
         ↓
    Strict parser → IR
         ↓
    TypeScript/Swift/Kotlin/Dart/GDScript/C# plugins
         ↓
    Generated Files (generated/*)
                          ↓
      generated-sync-manifest.mjs → sync-to-platforms.mjs
                          ↓
 Apple, Google, RN, Expo, Flutter, Godot, KMP, and MAUI copies
```

### Directory Structure

```text
codegen/
├── index.ts                     # Entry point and language registry
├── core/
│   ├── parser.ts                # Schema inventory → GraphQLSchema + SDL metadata
│   ├── schema-linter.ts         # Naming and marker conventions
│   ├── transformer.ts           # GraphQLSchema → IR (aliases, defaults, deprecations)
│   ├── types.ts                 # IR type definitions
│   ├── utils.ts                 # Case conversion, keywords, scalar mappings
│   ├── store-ids.ts             # StoreIds constants and store identity resolver
│   ├── operation-compatibility.ts # Operations added after a published resolver
│   ├── generated-header.ts      # Shared generated-file banner
│   └── dart-keywords.mjs        # Dart reserved words
├── fixtures/                    # Runtime fixtures for generated-code tests
└── plugins/
    ├── base-plugin.ts           # Shared rendering rules (enum spellings, deprecations)
    ├── typescript.ts
    ├── swift.ts
    ├── kotlin.ts
    ├── dart.ts
    ├── gdscript.ts
    └── csharp.ts
```

### IR Types

| IR Type       | Description                                               |
| ------------- | --------------------------------------------------------- |
| `IREnum`      | Enum with values, raw values (kebab-case), legacy aliases |
| `IRInterface` | Protocol/Interface with typed fields                      |
| `IRObject`    | Struct/Class with fields, implements, union membership    |
| `IRInput`     | Input type with required field tracking                   |
| `IRUnion`     | Union with members, nested union support                  |
| `IROperation` | Query/Mutation/Subscription definitions                   |

### Language Plugin Features

| Plugin         | Key Features                                                    |
| -------------- | --------------------------------------------------------------- |
| **TypeScript** | types only: literal-union enums, `Args` aliases, no decoders    |
| **Swift**      | Codable structs, flat `__typename` union coding, input defaults |
| **Kotlin**     | sealed interface, fromJson/toJson, nullable patterns            |
| **Dart**       | sealed class, factory constructors, extends/implements          |
| **GDScript**   | \_init() pattern, from_json/to_json, Variant type               |
| **C#**         | records, JsonConverter, [JsonPolymorphic] unions                |

Swift, Kotlin, Dart, and C# encode a union value flat: the member's own fields
plus `__typename` set to the member's GraphQL type name (`PurchaseIOS`), and
decode by dispatching on that name. A nested union (`ProductOrSubscription`)
dispatches on the leaf name. GDScript has no union classes: a union-typed field
holds the dictionary it received as a `Variant`, so it keeps whatever
`__typename` the native bridge sent but never adds or checks one.
`test/generated-wire.test.ts` builds a value for every object, input, and union
from the SDL (`codegen/fixtures/wire-cases.ts`), round-trips it through every
installed Swift, Kotlin, Dart, .NET, and Godot toolchain, and feeds each
language's output to the others. The Kotlin run compiles
`generated/Types.kt` itself, the file the npm package exports. `VoidResult`,
`# => Union` wrappers, and `PurchaseInput` are left out: they have no plain
JSON round trip. `RequestPurchaseProps` gets one case per request branch, and
Dart, which builds it in code, skips it. CI's `test-gql` job, which has all
five toolchains, sets `OPENIAP_WIRE_TOOLCHAINS=required` to fail when one is
missing.

### Scripts

```bash
# Generate all platform types
bun run generate

# Typecheck (strict) and run the test suite
bun run test

# Only re-copy outputs to platforms
bun run sync

# Diagnostic single-plugin generation (always finish with `bun run generate`
# before committing so every manifest target is synchronized)
bun run generate:ts
bun run generate:swift
bun run generate:kotlin
bun run generate:dart
bun run generate:gdscript
bun run generate:csharp
```

### Adding a New Language

1. Create `codegen/plugins/<language>.ts` extending `CodegenPlugin`
2. Implement abstract methods:
   - `mapScalar(name)` - Map GraphQL scalars to language types
   - `mapType(type)` - Map IR types to language type strings
   - `generateEnum()`, `generateObject()`, `generateUnion()`, etc.
3. Register in `codegen/index.ts`
4. Add script to `package.json`
