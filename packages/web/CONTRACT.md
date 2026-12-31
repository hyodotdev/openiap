# Hosted-checkout client contract (`/v1`)

This is the HTTP contract between `HostedCheckoutClient` and a hosted-checkout
server. [`src/server`](src/server) implements it; any server that answers these
routes works with the client.

Status: alpha. A route or field can change until the package reaches beta.

## Where it sits

| Contract          | Between                                   | Trust                                                              |
| ----------------- | ----------------------------------------- | ------------------------------------------------------------------ |
| Client Protocol   | App code and a purchase client            | Types only; this contract carries them on the wire                 |
| This contract     | The app (browser or desktop) and a server | The caller is an end user: one account, no secret key              |
| Commerce Protocol | A developer's backend and IAPKit          | The caller holds a secret key and can read any user of its project |

The Commerce Protocol is not this contract: its callers are trusted backends.
`GET /v1/entitlements` returns its `EntitlementsResult` shape unchanged, so a
backend that already reads that shape needs no second parser.

## Types

Products, purchases, and subscriptions are Client Protocol types
(`@hyodotdev/openiap-client-protocol`), serialized as JSON. A product or a
purchase also carries `__typename`, the generated type's name, which the
Kotlin, Swift, and C# decoders read to pick a union member:

| Wire value   | Type                                   | Notes                                                                                                                        |
| ------------ | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Product      | `ProductWeb \| ProductSubscriptionWeb` | `platform` is `"web"`; `type` is `"in-app"` or `"subs"`; `__typename` is `"ProductWeb"` or `"ProductSubscriptionWeb"`        |
| Purchase     | `PurchaseWeb`                          | `store` and `storeId` are `stripe` or `paddle`; another provider is `"unknown"` with its id; `__typename` is `"PurchaseWeb"` |
| Subscription | `ActiveSubscription`                   | The `*Web` fields carry the expiry, renewal, scheduled plan, and environment                                                 |

`PurchaseAttempt` and the error body are this contract's own
([`src/core/types.ts`](src/core/types.ts)).

```ts
interface PurchaseAttempt {
  id: string; // a succeeded attempt's id is its purchase's id
  accountId: string;
  productId: string;
  storeId: string;
  status: "pending" | "processing" | "succeeded" | "cancelled" | "failed";
  checkoutUrl: string;
  createdAt: number; // epoch ms
  updatedAt: number;
}
```

`succeeded`, `cancelled`, and `failed` are terminal: an attempt never leaves
them.

## Authentication

Every route except `GET /v1/products` acts for one app account. The client
sends whatever its `headers` option returns (a session cookie, a bearer token);
the server's `authenticate` hook turns those headers into an account id or
refuses with `401`. A caller only ever reads or changes its own account: another
account's attempt or purchase answers `404`.

`devAccountHeader` trusts an `x-openiap-account` header, and only on a request
made to a loopback `Host`. It is for local development only.

## Errors

A failure is a non-2xx status with this body:

```json
{ "code": "already-owned", "message": "this account already owns the product" }
```

`code` is a Client Protocol `ErrorCode` value. The server sends these:

| Code                   | Status | When                                                                                                                                         |
| ---------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `developer-error`      | 400    | The body is not a JSON object, a field has the wrong type, `returnUrl` is not allowed, or `Idempotency-Key` is over 255 characters           |
| `developer-error`      | 401    | The request names no account                                                                                                                 |
| `developer-error`      | 404    | Unknown route, attempt, or purchase, another account's included                                                                              |
| `developer-error`      | 409    | The idempotency key was used for another product                                                                                             |
| `developer-error`      | 413    | The body is over 1 MB                                                                                                                        |
| `developer-error`      | 415    | A `POST` without `content-type: application/json`                                                                                            |
| `developer-error`      | 421    | The sample `listen` only: the `Host` header is neither the public URL's host nor a loopback name with the server's port; webhooks are exempt |
| `item-unavailable`     | 404    | Unknown product                                                                                                                              |
| `item-not-owned`       | 404    | No subscription, or none that is active, to change, renew, or manage; or finishing a purchase that was taken back                            |
| `already-owned`        | 409    | The account owns the non-consumable, or has a subscription that has not ended                                                                |
| `purchase-error`       | 409    | Changing the plan of a subscription that is past due or set to cancel                                                                        |
| `purchase-in-progress` | 409    | An earlier checkout could not be closed, or its payment is still being confirmed                                                             |
| `service-error`        | 502    | The payment provider did not answer or refused                                                                                               |
| `service-error`        | 500    | The server failed; the message is always `internal error` and the cause stays in the server log                                              |

An `already-owned` answer for a subscription that gives no access now says why
in `message`: it is unpaid or paused, which the buyer settles on the
management page, or its paid period is over and the provider has not renewed or
ended it yet. The client shows that message as it is.

A `502` from `change`, `auto-renew`, or `renew-now` does not prove that nothing
changed: the provider may have made the change before the answer was lost, or
the server could not read it back, which the `message` says. Read
`GET /v1/subscriptions` again before another change.

The client reports a code it does not know as `service-error`, with the
server's code at the start of the message. `waitForAttempt` does not throw for
an attempt that ended `failed` or `cancelled`: it returns the attempt, so the
caller checks `attempt.status`. The example page's adapter
(`src/clients/web/shops.ts`) turns `failed` into `purchase-error`.

Every `POST` carries `content-type: application/json`, also when it has no
body. A browser cannot send that type from a cross-site form, so a server whose
`authenticate` reads a cookie is not open to forged requests.

Every request carries the app's session, so the client raises
`developer-error` without sending anything when `serverUrl` is not `https`, or
`http` on `localhost`, `127.0.0.1`, or `[::1]`, or when it has a path, a query,
or a fragment, and it refuses a redirect. It raises `service-error` when an
answer is not JSON or not the shape below. `src/server` sends no CORS headers,
so a web page must be on the server's own origin.

`fetchProducts` returns in-app products when `type` is unset, as the Client
Protocol operation does; `type: "all"` returns the whole catalog.

The client raises `network-error` itself when the server does not answer within
3 minutes (12 for `renew-now`). The server may still have done the work, so ask
for the attempt or the subscription again. A cancelled checkout is not an error: the attempt ends `cancelled`. It raises
`service-error` without opening anything when a `checkoutUrl` or a management
`url` is not `https`, or `http` on `localhost`, `127.0.0.1`, or `[::1]`.

## Routes

| Method and path                         | Body                        | Answers                                                                                                                                                                       |
| --------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/products`                      |                             | `{ storeId, products: Product[], sandboxRenewal: boolean }`; no account needed                                                                                                |
| `POST /v1/purchase-attempts`            | `{ productId, returnUrl? }` | `201` with a new `PurchaseAttempt`; `200` with the earlier one when `Idempotency-Key` repeats or the account's checkout for that product is still open                        |
| `GET /v1/purchase-attempts/:id`         |                             | The `PurchaseAttempt`, after the server re-reads the payment from the provider                                                                                                |
| `POST /v1/purchase-attempts/:id/cancel` |                             | The `PurchaseAttempt`, terminal: `cancelled`, or how it ended first, such as `succeeded` when it was paid; `409` while its payment is being confirmed, `502` if it stays open |
| `GET /v1/purchases`                     |                             | `Purchase[]`: owned non-consumables, unfinished consumables, and live subscriptions' purchases                                                                                |
| `POST /v1/purchases/:id/finish`         |                             | The `Purchase` with `isFinishedWeb: true`, every time it is called; a consumable then leaves `GET /v1/purchases`                                                              |
| `GET /v1/subscriptions`                 |                             | `Subscription[]`: the account's subscriptions that entitle now, in a grace period included, with `currentPlanId` and `purchaseToken`                                          |
| `POST /v1/subscriptions/change`         | `{ productId }`             | The `Subscription`; a higher tier switches now, a lower tier at the renewal                                                                                                   |
| `POST /v1/subscriptions/auto-renew`     | `{ willRenew: boolean }`    | The `Subscription`; `false` cancels at the period end, `true` undoes that                                                                                                     |
| `POST /v1/subscriptions/manage`         | `{ returnUrl? }`            | `{ url }`: the provider's own management page                                                                                                                                 |
| `POST /v1/subscriptions/renew-now`      |                             | `{ subscription: Subscription \| null }`; sandbox only, `404` unless `sandboxRenewal` is true                                                                                 |
| `GET /v1/entitlements`                  |                             | Commerce Protocol `EntitlementsResult`                                                                                                                                        |

`returnUrl` must be the server's own origin. A server started with
`allowLoopbackReturn` also accepts an `http` loopback address, which a desktop
app's own listener needs. After checkout the browser lands on `returnUrl` with
two query parameters added: `attempt`, the attempt's id, and `result`, which is
`success` or `cancel`.

`change`, `auto-renew`, `manage`, and `renew-now` act on the account's
subscription that has not ended, so an account can turn off renewal for one
that is past due. `manage` also opens after it ended.
`GET /v1/subscriptions` lists only the ones that entitle now.
`change` answers `409` with `purchase-error` while the subscription is past due,
until its payment is settled, or set to cancel, until `auto-renew` turns renewal
back on. It answers `502` when the provider could not charge an upgrade; the
plan is then unchanged.

A subscription whose renewal payment failed while the provider still retries
it (`past_due`) is in a grace period: it stays `isActive: true` until the
period it already moved to ends, and `GET /v1/entitlements` reports its
`state` as `InGracePeriod`. Once the retries are over (`unpaid`) it is
`InBillingRetry`; `paused` is `Paused` and `incomplete` is `Unknown`. These
three do not entitle, so they leave `GET /v1/subscriptions` and
`GET /v1/entitlements`; the state is named in the message that refuses a
second subscription or a plan change.

`POST /v1/purchases/:id/finish` is idempotent: finishing a purchase again
answers `200` with `isFinishedWeb: true`. A purchase whose payment was
refunded or is in dispute before it was finished answers `404` with
`item-not-owned`, from the moment the server starts taking it back. A
consumable stays in `GET /v1/purchases` until it is finished, so a client that
stopped between the grant and the finish finds it there and finishes it.

## What the client may rely on

- Only the server grants, and only after the provider confirms the payment. The
  browser's return to `returnUrl` proves nothing; it tells the client to read
  the attempt again.
- The client polls `GET /v1/purchase-attempts/:id` with backoff until the
  status is terminal. The server pushes nothing to the client.
- When the browser returns with `result=cancel`, the client calls
  `POST /v1/purchase-attempts/:id/cancel` instead of polling until the
  checkout expires. The parameter is still not proof: the server closes the
  checkout at the provider and answers with what the provider reports, so a
  checkout that was paid answers `succeeded`.
- A payment that arrives for a checkout the server could not close is still
  confirmed and granted.
- A repeated `Idempotency-Key` for the same product returns the same attempt
  and opens no second checkout, also when the key's first request was answered
  with an attempt that was already open. It keeps that attempt's `returnUrl`,
  so a request that needs another return target sends a new key.
- An account has at most one open checkout per product, and one across all
  subscription plans. Asking again for the same product at the same price
  returns the open attempt, with `returnUrl` replaced by the new request's.
  Asking for another plan, after the price changed, or when the checkout is
  over seven days old closes the open checkout first and answers
  `purchase-in-progress` if it cannot be closed.
- The payment is checked against the price the attempt was created with, so a
  price change does not strand a checkout that is already open. Removing the
  product from the catalog can: a payment for it then grants nothing with
  Paddle, or for a Stripe subscription.
- `GET /v1/purchases`, `GET /v1/subscriptions`, and `GET /v1/entitlements`
  first re-read the account's unpaid checkouts of the last seven days and its
  payments still `processing`, so a payment made after the client stopped
  polling is restored without a webhook.
- A refund or a dispute takes the purchase back: it leaves
  `GET /v1/purchases` and `GET /v1/entitlements`, and a refunded non-consumable
  can be bought again. A payment refunded before the server confirmed it is
  never granted: its attempt ends `failed`. A one-time payment disputed before
  then keeps its attempt `processing`, and is granted only if the seller wins.
- A payment the server refuses to grant (a product, amount, currency, or
  subscription that does not match the attempt, or a non-consumable the account
  owns by then) ends the attempt `failed`; the server logs `REFUND NEEDED` with
  the session, since the provider still holds the money, and to `console.error`
  when it was given no `log`. A subscription such a checkout started is
  cancelled at the provider first.
- An attempt whose payment has been `processing` for seven days ends `failed`,
  except a one-time payment in dispute. An unpaid checkout stays `pending` until
  it is closed at the provider.

## Not part of this contract

`POST /v1/webhooks/:provider` and `/checkout/return` are between the server and
the payment provider. A client never calls them.
