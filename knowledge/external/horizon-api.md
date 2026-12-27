# Meta Horizon IAP API Reference

> External reference for Meta Horizon Store in-app purchase APIs.
> Source: [Meta Horizon Documentation](https://developers.meta.com/horizon/documentation/)

## Overview

Meta Horizon provides IAP functionality for Quest VR applications. There are two main integration paths:

1. **Platform SDK IAP** - Native Horizon IAP APIs
2. **Billing Compatibility SDK** - Google Play Billing Library-compatible wrapper

## Version Compatibility Matrix

| Library                                   | Version            | Compatible With                        |
| ----------------------------------------- | ------------------ | -------------------------------------- |
| horizon-billing-compatibility             | **2.0.0** (latest) | Google Play Billing **7.0** API        |
| Google Play Billing (upstream latest)     | **9.1.0**          | N/A                                    |
| Google Play Billing (OpenIAP Play flavor) | **9.1.0**          | N/A                                    |
| react-native-iap                          | v14+               | Billing 7.0+, RN 0.79+, Kotlin 2.1.20+ |
| expo-iap                                  | latest             | Billing 7.0+, Kotlin 2.0+              |

**CRITICAL**: Horizon Billing Compatibility SDK implements Google Play Billing **7.0** API surface, NOT 8.x or 9.x.

When writing shared code for both Play and Horizon flavors:

- Use only APIs that exist in **both** Billing 7.0 and the Play-flavor Billing version
- Horizon SDK does NOT support Billing 8.x/9.x features like auto-reconnect, product status codes, `includeSuspended`, or Billing Choice
- OpenIAP handles this automatically with flavor-specific implementations

### Latest Horizon Billing Release

Meta released Horizon Billing Compatibility Library **2.0.0** on 2026-01-06.
The release notes call out a fix for querying subscription purchases with a
single billing plan and dependencies on Horizon Platform SDK Kotlin
`iap-kotlin` 0.2.0 and `core-kotlin` 0.2.0.

OpenIAP uses `horizon-billing-compatibility` 2.0.0 and its transitive Horizon
Platform Kotlin SDK modules. The Horizon flavor is compiled and tested
separately, including subscription-purchase restore coverage. Play Billing
9.1.0 features remain Play-flavor-only because Horizon compatibility still
targets the Billing 7.0 API surface.

### APIs Available in Both (Safe to use in shared code)

- `BillingClient.Builder`, `BillingClient.newBuilder()`
- `queryProductDetailsAsync()` - Core product query
- `launchBillingFlow()` - Purchase flow
- `acknowledgePurchase()` - Acknowledge (no-op in Horizon)
- `consumeAsync()` - Consume purchase
- `queryPurchasesAsync()` - Query purchases

### APIs Only in Billing 8.x (DO NOT use in shared code)

- `enableAutoServiceReconnection()` - Auto-reconnect feature (8.0+)
- Product-level status codes in `queryProductDetailsAsync()` response (8.0+)
- One-time products with multiple offers (8.0+)
- Sub-response codes in `BillingResult` (8.0+)
- `isSuspended` on Purchase (8.1+)
- `includeSuspended` parameter in `QueryPurchasesParams` (8.1+)
- `SubscriptionProductReplacementParams` (8.1+)
- Billing Programs API (`isBillingProgramAvailableAsync`, etc.) (8.2+)
- External Payments / Developer Billing Options (8.3+)

### APIs Only in Billing 9.x (DO NOT use in shared code)

- Billing Choice information APIs (`getBillingChoiceInfoAsync`, `BillingChoiceInfo`, `ChoiceScreenType`)
- Billing-program information dialog APIs (`showBillingProgramInformationDialog`)
- PBL 9 migration assumptions around APIs removed from the Billing 7.0 surface

## Billing Compatibility SDK

For apps already using Google Play Billing Library, the Horizon Billing Compatibility SDK provides a minimal migration path.

### Compatibility

- Compatible with **Google Play Billing Library 7.0** API
- Supports: consumable, durable, and subscription IAP
- Kotlin 2+ required

### Migration Steps

Replace imports from:

```kotlin
import com.android.billingclient.api.*
```

To:

```kotlin
import com.meta.horizon.billingclient.api.*
```

### Key Differences from Google Play Billing

| Feature                          | Google Play               | Horizon                   |
| -------------------------------- | ------------------------- | ------------------------- |
| `acknowledgePurchase()`          | Required within 3 days    | No-op (not required)      |
| Non-acknowledgement              | Auto-refund after 3 days  | No auto-refund            |
| `enablePendingPurchases()`       | Enables pending purchases | No-op (for compatibility) |
| `onBillingServiceDisconnected()` | Called on disconnect      | Never invoked             |

### Important Notes

- The Billing Compatibility SDK initializes Horizon platform state from an
  Android `Activity`. OpenIAP therefore requires a current foreground Activity
  for Horizon `initConnection`; it returns `MissingCurrentActivity` instead of
  falling back to an application context.
- Horizon Billing Compatibility 2.x reads the app id from Android manifest
  meta-data key `com.meta.horizon.platform.HORIZON_APP_ID`. The older
  `com.meta.horizon.platform.ovr.OCULUS_APP_ID` key is deprecated; OpenIAP also
  accepts it and other historical keys only for migration compatibility.
- Keep SKUs on Meta Horizon Developer Center same as Google Play Console product IDs
- Only call `consumeAsync()` on consumable items
- `acknowledgePurchase()` is no-op - no acknowledgement requirements

## Server-to-Server (S2S) APIs

### Authentication

Access token format: `OC|App_ID|App_Secret`

### Verify Entitlement

Verify that a user owns an item (app or add-on).

**Endpoint:**

```http
POST https://graph.oculus.com/$APP_ID/verify_entitlement
```

**Parameters:**

| Parameter      | Type   | Description                            |
| -------------- | ------ | -------------------------------------- |
| `access_token` | string | `OC\|App_ID\|App_Secret` format        |
| `user_id`      | string | The user ID to verify                  |
| `sku`          | string | (Optional) SKU for add-on verification |

**Example - Verify App Ownership:**

```bash
curl -d "access_token=OC|$APP_ID|$APP_SECRET" \
     -d "user_id=$USER_ID" \
     https://graph.oculus.com/$APP_ID/verify_entitlement
```

**Example - Verify Add-on/IAP:**

```bash
curl -d "access_token=OC|$APP_ID|$APP_SECRET" \
     -d "user_id=$USER_ID" \
     -d "sku=$SKU" \
     https://graph.oculus.com/$APP_ID/verify_entitlement
```

**Response:**

```json
{
  "success": true,
  "grant_time": 1744148687
}
```

### Viewer Purchases

List the items a user owns, with the identity and expiry that
`verify_entitlement` does not return.

**Endpoint:**

```http
GET https://graph.oculus.com/$APP_ID/viewer_purchases
```

**Parameters:**

| Parameter      | Type   | Description                     |
| -------------- | ------ | ------------------------------- |
| `access_token` | string | `OC\|App_ID\|App_Secret` format |
| `user_id`      | string | The user ID                     |
| `fields`       | string | (Optional) Fields to return     |

Each purchase carries `id`, `grant_time`, `expiration_time` (`0` means
indefinite) and `item{sku}`.

### Refund IAP Entitlement

Refund a DURABLE or CONSUMABLE entitlement (not yet consumed).

**Endpoint:**

```http
POST https://graph.oculus.com/$APP_ID/refund_iap_entitlement
```

**Parameters:**

| Parameter      | Type   | Description                     |
| -------------- | ------ | ------------------------------- |
| `access_token` | string | `OC\|App_ID\|App_Secret` format |
| `user_id`      | string | The user ID                     |
| `sku`          | string | SKU of item to refund           |

**Note:** Can only refund items not yet consumed via `consumeAsync()`.

### Subscriptions (S2S)

Meta exposes a server-side subscription resource.

**Endpoint:**

```http
GET https://graph.oculus.com/application/subscriptions
```

**Parameters:**

| Parameter      | Type    | Description                                             |
| -------------- | ------- | ------------------------------------------------------- |
| `access_token` | string  | `OC\|App_ID\|App_Secret` format, or a user access token |
| `owner_id`     | string  | (Optional) App-secret access token only                 |
| `skus`         | string  | (Optional) Restrict to these subscription SKUs          |
| `is_active`    | boolean | (Optional) Filter by active state                       |
| `is_trial`     | boolean | (Optional) Filter by trial state                        |
| `fields`       | string  | (Optional) Fields to return                             |

**Response fields:**

| Field                | Description                                |
| -------------------- | ------------------------------------------ |
| `id`                 | Subscription identifier                    |
| `sku`                | Subscription SKU                           |
| `owner{id}`          | User identifier                            |
| `is_active`          | Whether the subscription is active         |
| `is_trial`           | Whether the current period is a free trial |
| `trial_type`         | `FREE_TRIAL` or `INTRO_OFFER`              |
| `period_start_time`  | Most recent period start                   |
| `period_end_time`    | Most recent period end                     |
| `cancellation_time`  | When the user cancelled                    |
| `next_renewal_time`  | Next billing date, including extensions    |
| `current_price_term` | `{ term, currency, price }`                |
| `next_price_term`    | `{ term, currency, price }`                |

Two endpoints modify a subscription, both POST and both answering `success`:
`https://graph.oculus.com/application/cancel_subscription` and
`.../extend_subscription`. There is no refund or billing-history endpoint.

### Webhooks

Meta publishes server-to-server webhooks. Subscribe under **Development >
Webhooks** in the Developer Dashboard with a callback URL and verify token; the
endpoint must serve HTTPS with a certificate from a trusted CA. Subscription
fields additionally require a completed Data Use Checkup for Subscriptions and
User ID.

Commerce fields:

| Field                          | Fires when                                                      |
| ------------------------------ | --------------------------------------------------------------- |
| `order_status`                 | An add-on purchase completes or an existing purchase is updated |
| `subscription_started`         | A user starts or restarts a subscription                        |
| `subscription_renewal_success` | A renewal succeeds                                              |
| `subscription_canceled`        | A user cancels                                                  |
| `subscription_uncanceled`      | A user restores a cancelled subscription before it expires      |
| `subscription_expired`         | A subscription period ends                                      |

`order_status` carries `event_time`, `user_id`, and `product_info` with
`notification_type` (`PURCHASED`, `REFUNDED`, `CHARGEBACKED`), `sku`,
`reporting_id` (a per-order UUID) and `developer_payload`. The subscription
payloads carry the subscription id and SKU, `owner_id`, `period_start_time`,
`period_end_time`, `next_renewal_time`, `is_active`, `is_trial`, and a price-term
pair — `current_price_term` / `next_price_term`, spelled `current_offer` /
`next_offer` in the renewal payload — with term, price and currency.
`subscription_canceled` adds a user-facing `cancel_reason`; nothing reports a
subscription refund, chargeback or revocation.

Renewal and expiry volume scale with the subscriber base, so a receiver has to
tolerate concurrent `subscription_renewal_success` and `subscription_expired`
deliveries.

> **OpenIAP Note**: IAPKit reads none of these surfaces today. Which of them the
> specification treats as available, and how each is delivered, is stated in
> `specs/commerce-protocol/examples/store-facts.json`; what IAPKit consumes is
> the `implementation` axis of the capability descriptor beside it.

## Platform SDK IAP (Native)

### Product Types

| Type           | Description                                   |
| -------------- | --------------------------------------------- |
| `CONSUMABLE`   | Can be purchased multiple times (e.g., coins) |
| `DURABLE`      | One-time purchase, permanent ownership        |
| `SUBSCRIPTION` | Recurring billing                             |

### Key APIs

#### Get Products

Retrieve product information and pricing.

#### Launch Purchase Flow

Initiate purchase for an item.

#### Query Purchase History

Get user's purchase history.

#### Consume Purchase

Mark consumable item as used (required for re-purchase).

## OpenIAP Type Mapping

| OpenIAP Type                   | Description                     |
| ------------------------------ | ------------------------------- |
| `IapStore.Horizon`             | Store identifier for Horizon    |
| `VerifyPurchaseHorizonOptions` | Horizon verification parameters |
| `VerifyPurchaseResultHorizon`  | Horizon verification result     |

### VerifyPurchaseHorizonOptions

```typescript
interface VerifyPurchaseHorizonOptions {
  userId: string; // Horizon user ID
  sku: string; // Product SKU
  accessToken: string; // Format: "OC|APP_ID|APP_SECRET"
}
```

> **OpenIAP Note**: The GraphQL schema takes a single `accessToken` formatted as `OC|APP_ID|APP_SECRET` rather than separate `appId` / `appSecret` fields. Build the token server-side and pass it as one string.

### VerifyPurchaseResultHorizon

```typescript
interface VerifyPurchaseResultHorizon {
  isValid: boolean;
  grantTime?: number | null;
}
```

## Entitlement Check

Apps must perform entitlement check within 10 seconds of launch for VRC.Quest.Security.1 compliance.

## React Native / Expo Support

Meta Quest supports React Native and Expo applications.

### Requirements

| Library          | Minimum Version | Notes                                  |
| ---------------- | --------------- | -------------------------------------- |
| react-native-iap | v14+            | Billing 7.0+, Kotlin 2.1.20+, RN 0.79+ |
| expo-iap         | latest          | Uses expo-horizon-core plugin          |
| React Native     | 0.79+           | Required for Nitro modules             |
| Kotlin           | 2.0+            | Required for both billing SDKs         |

### Expo Integration

Use `expo-horizon-core` plugin for Quest support:

```bash
npx expo install expo-horizon-core
```

The plugin:

- Removes unsupported dependencies/permissions
- Configures Android product flavors
- Specifies Meta Horizon App ID
- Provides Quest-specific JS utilities

### Known Limitations on Quest

- No GPS sensor (limited location accuracy)
- No geocoding support
- No device heading
- No background location
- Some Expo libraries need forks (expo-location, expo-notifications)

## Documentation Links

- [Platform SDK IAP Package](https://developers.meta.com/horizon/documentation/android-apps/ps-platform-sdk-iap)
- [S2S APIs](https://developers.meta.com/horizon/documentation/unity/ps-iap-s2s/)
- [Billing Compatibility SDK](https://developers.meta.com/horizon/documentation/spatial-sdk/horizon-billing-compatibility-sdk/)
- [Entitlement Check](https://developers.meta.com/horizon/documentation/android-apps/ps-entitlement-check/)
- [React Native on Quest](https://developers.meta.com/horizon/documentation/android-apps/react-native-apps)
- [Expo Quest Setup](https://blog.swmansion.com/how-to-add-meta-quest-support-to-your-expo-app-68c52778b1fe)
- [Subscriptions](https://developers.meta.com/horizon/resources/subscriptions/)
- [Server APIs for Subscriptions](https://developers.meta.com/horizon/documentation/unity/ps-subscriptions-s2s/)
- [Getting Started with Webhooks](https://developers.meta.com/horizon/documentation/unreal/ps-webhooks-getting-started/)
- [Setting up Add-ons](https://developers.meta.com/horizon/resources/add-ons-setup/)
