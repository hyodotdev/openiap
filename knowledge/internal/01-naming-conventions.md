# OpenIAP Naming Conventions

> **Priority: MANDATORY**
> These rules MUST be followed without exception.

## Store, Platform, and Framework

Three separate axes. A name, option, table column, or list uses one of them
and never mixes them.

| Axis      | Answers                                      | Values                                                                                            | Lives in                                                                |
| --------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Store     | Who charges the buyer and issues the receipt | `apple`, `play`, `horizon`, `amazon`, `microsoft`, `stripe`, `paddle`, or a community id          | `IapStore`, `storeId`, registry `id`, IAPKit `store`, verification keys |
| Platform  | Which purchase API the app calls             | `ios`, `android`, `windows`, `web`                                                                | `IapPlatform`, type and field suffixes, registry `platform`             |
| Framework | Which SDK the app is written with            | react-native-iap, expo-iap, flutter_inapp_purchase, kmp-iap, maui-iap, godot-iap, native packages | package names and docs language tabs                                    |

A store is a payment provider. `apple`, `play`, `horizon`, `amazon`, and
`microsoft` are stores a platform owner runs; `stripe` and `paddle` are
payment providers behind the app's own hosted checkout.

A platform names a purchase API, not the device's operating system:

| Platform  | Purchase API                  | Runs on                                                         | Stores                                        |
| --------- | ----------------------------- | --------------------------------------------------------------- | --------------------------------------------- |
| `ios`     | StoreKit                      | iOS, iPadOS, macOS, tvOS, visionOS                              | `apple`                                       |
| `android` | Each store's Android SDK      | Android, Fire OS, Horizon OS                                    | `play`, `amazon`, `horizon`, community stores |
| `windows` | Windows.Services.Store        | Windows apps the Microsoft Store distributes                    | `microsoft`                                   |
| `web`     | The app's own hosted checkout | Browsers, Linux, and Windows or macOS apps distributed directly | `stripe`, `paddle`, another provider's own id |

- The registry (`specs/client/src/store-registry.json`) is the only list of
  stores and of the platform each one bills on. Code that needs "the stores of
  other platforms" or "the ids a provider cannot claim" gets a generated block
  from `bun run stores:generate` (`storeIdsOutside`, `reservedProviderIds`);
  never write such a list by hand.
- `google` is not a store id: it is an alias of `play` on Android, the
  `IapStore` wire value of Play, and Play's Commerce Protocol key.
- Say "Microsoft Store" for the store and "Windows" for the platform; say
  "Stripe" or "Paddle" for the provider and "hosted checkout" or "web" for the
  platform. A Windows app sold directly uses the `web` platform with `stripe`
  or `paddle`, not `windows`.

## Package Names

A package under `packages/` or `specs/` takes its name from its folder:
`openiap-<folder>`.

| Folder            | Workspace name (npm)        | Released as                                                       |
| ----------------- | --------------------------- | ----------------------------------------------------------------- |
| `packages/apple`  | `@hyodotdev/openiap-apple`  | `openiap-apple` releases (Swift package `OpenIAP`, pod `openiap`) |
| `packages/google` | `@hyodotdev/openiap-google` | `openiap-google` on Maven Central, plus `-amazon` and `-horizon`  |
| `packages/win`    | `@hyodotdev/openiap-win`    | `openiap-win` crate, not published yet                            |
| `packages/linux`  | `@hyodotdev/openiap-linux`  | nothing; holds the `openiap-linux-example` crate                  |
| `packages/web`    | `@hyodotdev/openiap-web`    | `@hyodotdev/openiap-web` on npm, not published yet                |

- npm: `@hyodotdev/openiap-<folder>`. Crate: `openiap-<folder>`; its example
  app: `openiap-<folder>-example`.
- The folder names a host (`apple`, `google`, `win`, `linux`, `web`), not a
  store: one package can serve several stores (`packages/google` serves Play,
  Amazon, and Horizon). A store is at most a suffix on that name
  (`openiap-google-amazon`), never the name itself.
- A name that was already published stays: `@hyodotdev/openiap` (`packages/cli`),
  `openiap-conformance` (`packages/conformance`), and
  `@hyodotdev/openiap-client-protocol` (`specs/client`). Framework libraries
  keep their registry names.
- `bun run audit:layout` enforces this (`findPackageNameViolations`).

## Platform-Specific Function Naming

### iOS Functions (packages/apple)

All iOS-specific functions MUST end with `IOS` suffix:

```swift
// CORRECT
func clearTransactionIOS()
func syncIOS()
func presentExternalPurchaseNoticeSheetIOS()
func showManageSubscriptionsIOS()
func isEligibleForIntroOfferIOS()
func subscriptionStatusIOS()
func currentEntitlementIOS()
func latestTransactionIOS()
func beginRefundRequestIOS()
func getReceiptDataIOS()
func getAppTransactionIOS()
func getTransactionJwsIOS()
func getPendingTransactionsIOS()
func getPromotedProductIOS()

// INCORRECT - Missing IOS suffix
func clearTransaction()
func presentExternalPurchaseNoticeSheet()
func sync()
```

### Android Functions (packages/google)

In the `packages/google` directory (Android-only package), **DO NOT** add `Android` suffix:

```kotlin
// CORRECT - No Android suffix in Android package
fun acknowledgePurchase()
fun consumePurchase()
fun getPackageName()
fun buildModule(context: Context)
fun isFeatureSupported(feature: FeatureType)

// INCORRECT - Unnecessary Android suffix
fun acknowledgePurchaseAndroid()
fun consumePurchaseAndroid()
fun buildModuleAndroid()
```

**Exception**: Generated GraphQL operation names and generated handler fields keep
the schema name exactly, including `Android` when the operation is Android-only.
For example, `MutationHandlers.isBillingProgramAvailableAndroid` must
be wired in `packages/google` because it is generated from
`specs/client/src/api-android.graphql`; the hand-written implementation it
delegates to should still be suffix-free, such as
`isBillingProgramAvailable()`.

Only use `Android` suffix for types that are part of a cross-platform API (e.g.,
`ProductAndroid`, `PurchaseAndroid` that contrast with iOS types), or for
generated GraphQL operation/handler identifiers that must match the schema.

## Platform-Specific Field Naming (CRITICAL)

> **This is the most commonly violated rule. Pay extra attention.**

### GraphQL Input Types (API Fields)

Fields inside platform-specific input types do NOT need platform suffix (the type name already indicates the platform):

```graphql
# CORRECT - Fields inside AndroidProps don't need Android suffix
input RequestPurchaseAndroidProps {
  skus: [String!]! # Cross-platform, no suffix
  offerToken: String # No suffix - already in Android type
  isOfferPersonalized: Boolean # No suffix - already in Android type
  obfuscatedAccountId: String # No suffix - already in Android type
  obfuscatedProfileId: String # No suffix - already in Android type
  developerBillingOption: DeveloperBillingOptionParamsAndroid # Type has suffix (cross-platform type)
}

# INCORRECT - Redundant Android suffix inside Android-specific type
input RequestPurchaseAndroidProps {
  offerTokenAndroid: String # ❌ Redundant - type already indicates Android
  isOfferPersonalizedAndroid: Boolean # ❌ Redundant - type already indicates Android
}
```

### Why This Matters

1. **Parent type context**: `RequestPurchaseAndroidProps` already indicates Android
2. **Cleaner API**: `google: { offerToken: "..." }` is cleaner than `google: { offerTokenAndroid: "..." }`
3. **Type names still use suffix**: Cross-platform types like `DeveloperBillingOptionParamsAndroid` keep the suffix

### Field Suffix Rules

| Field Location                 | Suffix Required?          | Example                                                       |
| ------------------------------ | ------------------------- | ------------------------------------------------------------- |
| Inside Android-only input type | NO                        | `offerToken` in `RequestPurchaseAndroidProps`                 |
| Inside iOS-only input type     | NO                        | `appAccountToken` in `RequestPurchaseIosProps`                |
| Cross-platform type            | YES for platform-specific | `nameAndroid` in `ProductAndroid`                             |
| Cross-platform type reference  | YES                       | `developerBillingOption: DeveloperBillingOptionParamsAndroid` |
| Internal implementation        | NO (not API)              | `val offerToken` in Kotlin data class                         |

### Store-Specific Fields (Amazon / Horizon)

A platform type such as `PurchaseAndroid` can carry data that only one _store_
provides (Google Play, Amazon Appstore, Horizon). Rules:

- The `store: IapStore` discriminator identifies the store; store-exclusive
  fields are nullable and null on every other store.
- When a field only exists for one store, suffix it with the store name:
  `userIdAmazon`, `userMarketplaceAmazon` in `PurchaseAndroid`. Do NOT stack
  suffixes (`amazonUserIdAndroid` is wrong).
- Fields sourced from Play Billing keep the plain `Android` suffix for
  backward compatibility (`signatureAndroid`, `isSuspendedAndroid`), even
  though other stores return null for them.
- When several store fields travel together as one concept, prefer a dedicated
  store-named type with clean inner fields
  (`RequestVerifyPurchaseWithIapkitAmazonProps.userId`).
- Where react-native-iap defined a legacy name for the same datum, keep that
  exact name (`userIdAmazon`) so migration stays mechanical.

### Web and Windows Suffixes

Client Protocol 2.0.0 adds two platforms with the same rules: `Web` for the
hosted checkout (`ProductWeb`, `PurchaseWeb`, `isFinishedWeb`,
`ActiveSubscription.expirationDateWeb`) and `Windows` for the Microsoft Store
(`ProductWindows`, `PurchaseWindows`, `storeProductIdWindows`,
`ActiveSubscription.expirationDateWindows`).

- A field of a cross-platform type that only the web or Windows fills takes
  the suffix, as `…IOS` and `…Android` do.
- A field of a `Web` or `Windows` type takes the suffix too when the type
  extends a shared interface (`PurchaseCommon`, `ProductCommon`), so the field
  stays apart from the other platforms' fields in generated code.
- Store-scoped verification inputs are named for the store, not the platform:
  `RequestVerifyPurchaseWithIapkitStripeProps`, `…PaddleProps`,
  `…MicrosoftProps`, with plain fields inside.
- The web and Windows packages (`packages/web`, `packages/win`) are not
  single-platform SDKs for those names: their client methods keep the
  generated operation names (`fetchProducts`, `finishTransaction`), and
  methods that exist only there (`changeSubscription`, `setAutoRenew`) need
  no suffix because no other package has them.

### Type vs Field Suffix

- **Type names**: Cross-platform types ALWAYS use platform suffix (`DeveloperBillingOptionParamsAndroid`)
- **Fields in platform-specific inputs**: NO suffix needed (parent type indicates platform)
- **Fields in cross-platform types**: Use suffix for platform-specific fields

```kotlin
// Cross-platform SDK usage
requestPurchase {
  google {
    skus = listOf("product_id")
    offerToken = "discount_offer_token"      // ✓ Clean - no redundant suffix
    isOfferPersonalized = false
  }
}
```

### Cross-Platform Functions

Functions available on BOTH platforms have **NO** platform suffix:

```typescript
// CORRECT - Cross-platform, no suffix
fetchProducts();
requestPurchase();
getAvailablePurchases();
finishTransaction();
verifyPurchase();
initConnection();
endConnection();
getActiveSubscriptions();
hasActiveSubscriptions();
deepLinkToSubscriptions();
getStorefront();
```

## Action Prefix Rules

| Prefix         | When to Use                      | Examples                                                              |
| -------------- | -------------------------------- | --------------------------------------------------------------------- |
| `get`          | Synchronous data retrieval       | `getReceiptDataIOS`, `getPackageName`                                 |
| `fetch`        | Async data retrieval from server | `fetchProducts`                                                       |
| `request`      | User-initiated async operations  | `requestPurchase`                                                     |
| `clear`        | Remove/reset data                | `clearTransactionIOS`                                                 |
| `is/has`       | Boolean checks                   | `isEligibleForIntroOfferIOS`, `hasActiveSubscriptions`                |
| `show/present` | Display UI                       | `showManageSubscriptionsIOS`, `presentExternalPurchaseNoticeSheetIOS` |
| `begin`        | Start a multi-step process       | `beginRefundRequestIOS`                                               |
| `finish/end`   | Complete a process               | `finishTransaction`, `endConnection`                                  |
| `init`         | Initialize resources             | `initConnection`                                                      |
| `verify`       | Validate data                    | `verifyPurchase`                                                      |
| `acknowledge`  | Confirm receipt (Android)        | `acknowledgePurchase`                                                 |
| `consume`      | Mark as consumed (Android)       | `consumePurchase`                                                     |

## Swift Acronym Rules

- **Acronyms should be ALL CAPS only when they appear as a suffix**
- **When acronyms appear at the beginning or middle, use Pascal case**

```swift
// CORRECT
OpenIAP       // Package name: Open at beginning, IAP as suffix
IapManager    // IAP at beginning
IapPurchase   // IAP at beginning
ProductIAP    // IAP as suffix

// INCORRECT
OpenIap       // Should be OpenIAP - IAP is suffix
IAPManager    // Should be IapManager - IAP at beginning
```

## File Naming

### TypeScript/JavaScript

- Use `kebab-case` for file names: `purchase-validator.ts`
- Use `PascalCase` for class/type files: `PurchaseValidator.ts` (when single class)

### Swift

- Use `PascalCase`: `OpenIapModule.swift`, `ProductManager.swift`

### Kotlin

- Use `PascalCase`: `OpenIapModule.kt`, `BillingManager.kt`

## URL Anchors and Search IDs

### URL Anchors

Use kebab-case for all URL anchors:

```
Function: fetchProducts     -> Anchor: #fetch-products
Function: getAppTransactionIOS -> Anchor: #get-app-transaction-ios
```

### Search Modal IDs

Use kebab-case for search modal IDs:

```typescript
// CORRECT
{
  id: "request-products";
}
{
  id: "fetch-products";
}

// INCORRECT
{
  id: "requestproducts";
}
{
  id: "fetchProducts";
}
```

## Variable Naming

```typescript
// CORRECT - camelCase for variables
const productId: string;
const isSubscription: boolean;
const purchaseToken: string;

// INCORRECT
const product_id: string; // No snake_case
const IsSubscription: boolean; // No PascalCase for variables
```
