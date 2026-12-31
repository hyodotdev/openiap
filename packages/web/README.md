# Web purchase adapter (experimental)

This package shows OpenIAP selling consumables, non-consumables, and
subscriptions outside the mobile stores through hosted checkout: on the web,
and in a desktop app you distribute yourself. It is an alpha on npm, versioned
`0.0.x` (`npm install @hyodotdev/openiap-web`);
[`DESIGN.md`](DESIGN.md) has the target structure and the release stages. The
catalog uses the product ids of the framework example apps
(`dev.hyo.martie.10bulbs`, `30bulbs`, `certified`, `premium`, `premium_year`),
and the screens follow
[`libraries/expo-iap/example`](../../libraries/expo-iap/example). The
[Web and Linux Setup guide](https://openiap.dev/docs/setup/platform/web) and the
[purchase guide](https://openiap.dev/docs/features/purchase#web-and-desktop) are
the short version of this file for an app developer, and the
[reference](https://openiap.dev/docs/guides/hosted-checkout-reference) lists every
option, call, status, and error code.

The package has three parts:

- **The client** ([`src/index.ts`](src/index.ts)): `HostedCheckoutClient` and
  its types. It runs in a browser and in Node, and its only dependency is the
  Client Protocol's types. `requestPurchase` is not the Client Protocol
  operation of that name: it opens checkout and resolves a `PurchaseAttempt`,
  and the settled `PurchaseWeb` comes from `getAvailablePurchases` once
  `waitForAttempt` reports `succeeded`. A checkout the buyer left ends as the
  attempt's `status: "cancelled"`, not as a thrown `user-cancelled`.
  `fetchProducts` follows the protocol: without a `type` it returns in-app
  products only, and `type: "all"` returns everything. `serverUrl` is a bare
  origin, with no path. The entry also exports `isOpenableUrl` and
  `requireOpenableUrl`, the checks an app's own `openUrl` should repeat, and
  `devAccountHeaders`, the client half of the server's development-only
  `devAccountHeader`.
- **The server** ([`src/server/index.ts`](src/server/index.ts), imported as
  `@hyodotdev/openiap-web/server`): `CheckoutServer`, the Stripe and Paddle
  providers, and the ledger store interface. Node only. The app supplies the
  catalog, the `authenticate` hook that names the account, and where the
  ledger is stored.
- **The examples**: the server's entry point
  ([`src/server/main.ts`](src/server/main.ts)), the web example page
  (`src/clients/web`), and a Node desktop client (`src/clients/desktop`). They
  stay in the repository and are not shipped.

`bun run build:package` builds the client and the server into `dist/`, the
only directory the npm package ships.

The desktop platforms have their own packages, each with an example app that
wraps this package's page in a Tauri window:

- [`packages/win`](../win): the Microsoft Store adapter (Rust) and the Windows
  example app
- [`packages/linux`](../linux): the Linux example app

Products, purchases, subscriptions, and error codes are Client Protocol types:
`ProductWeb`, `ProductSubscriptionWeb`, `PurchaseWeb`, `ActiveSubscription`
with its `*Web` fields, and `ErrorCode` values. The schema defines them in
[`specs/client/schema/type-web.graphql`](../../specs/client/schema/type-web.graphql).
The example page maps the Microsoft Store's add-ons
and licenses onto the Windows types from
[`type-windows.graphql`](../../specs/client/schema/type-windows.graphql) in
[`src/clients/web/store-view.ts`](src/clients/web/store-view.ts).
[`CONTRACT.md`](CONTRACT.md) is the HTTP contract
between the client and a server. What stays this package's own is in
[`src/core/types.ts`](src/core/types.ts): the purchase attempt and the adapter
descriptor. The server answers `/v1/entitlements` in the Commerce Protocol
`EntitlementsResult` shape; the client's types declare the fields the server
sends, which leaves out the optional `store` and `cancellationReason` of a
subscription's status.

## What was verified, and how

Stripe and Paddle support is experimental and works in test mode only: the
providers refuse live keys, so no live payment has been taken. There is no
simulated checkout page: `bun run e2e` pays with Stripe's test cards in a real
Stripe sandbox. The Paddle Billing provider (`PROVIDER=paddle`, sandbox only)
has unit tests with a fake `fetch`, and its flows were run by a script outside
this repository against a Paddle sandbox.

Verified between 2026-12-17 and 2026-12-23 for this version, except Paddle's
own webhooks, which ran on 2026-12-15:

| Channel                             | Environment                                             | What ran                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit tests                          | Windows 11 and Ubuntu 24.04 (WSL2), Node 26, Bun 1.3    | `bun run test` on both; `bun run typecheck` and `bun run format:check` on Windows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Web, Stripe                         | Stripe sandbox, Windows 11, Chrome                      | `bun run e2e`: a non-consumable 4242 payment is verified, finished, and survives a reload; a consumable is consumed on finish and sells again; a subscription subscribes, upgrades now with proration, schedules a downgrade for the renewal, cancels at period end, reactivates, and opens the billing portal; Renew Now runs a renewal that Stripe bills, a scheduled downgrade taking effect, and a cancelled subscription ending; a 3D Secure payment grants nothing when the bank check fails and grants the product once it is completed; declined, cancelled, unpaid-success-URL, replayed-event, and forged-signature cases grant nothing extra; a refunded non-consumable is revoked and sells again, a payment disputed at once grants nothing and the product still sells, and refunding a subscription's latest invoice ends it at Stripe and in the ledger                                                                                                                                                              |
| Windows app you distribute yourself | Stripe sandbox, Windows 11, WebView2                    | `bun run e2e` runs the desktop client as an OS process (non-consumable; subscription with upgrade, downgrade, cancel, reactivate) and the [Windows example app](../win/Example) (non-consumable with restart; a consumable bought twice; a checkout the buyer left; subscription with upgrade, downgrade, cancel, reactivate, and the billing portal)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Linux app you distribute yourself   | Stripe sandbox, Ubuntu 24.04 under WSLg, WebKitGTK 2.52 | The [Linux example app](../linux/Example), driven by `tauri-driver`, bought a non-consumable and a consumable through `xdg-open` checkout and the loopback return, then subscribed, upgraded, scheduled a downgrade, and renewed onto it; leaving checkout cancelled the attempt, and a second subscription was cancelled, reactivated, and opened in the billing portal                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Web, Paddle                         | Paddle sandbox, Windows 11, Edge                        | In the example page: a non-consumable, and a subscription that upgrades now with proration, schedules a downgrade, cancels at period end, reactivates, and opens the customer portal; a declined card and a closed overlay grant nothing; a whole refund made in Paddle's dashboard and approved reads as refunded; a chargeback and a chargeback warning revoke, and one won back restores a one-time purchase, tested by adding the adjustment to Paddle's real answer because its sandbox cannot make one; with the billing date moved to about 30 minutes ahead, Paddle renews a subscription and ends a cancelled one. IAPKit, run locally, gave the matching verdicts. Through a temporary public address, webhooks Paddle itself sent granted a purchase and a subscription with no other confirmation, turned auto-renew off and on, ended a cancelled subscription, and revoked a purchase once Paddle approved its refund; its simulator's chargeback and reversal events, naming a real payment, revoked and restored one |
| Desktop apps, Paddle                | Paddle sandbox, Windows 11 and Ubuntu 24.04 (WSLg)      | Both example apps bought a non-consumable and a consumable through the server's checkout page and the loopback return, re-read the purchase after a restart, then subscribed, upgraded, scheduled a downgrade, cancelled, and reactivated; closing the overlay cancelled the attempt, and Manage Subscriptions opened the customer portal                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## Tests

The test names carry the detail. `e2e/` runs with `bun run e2e` against a Stripe
sandbox and needs its keys; `test/` runs with `bun run test` and in CI.

| Suite                              | Covers                                           |
| ---------------------------------- | ------------------------------------------------ |
| `e2e/web.spec.ts`                  | The example page in a browser                    |
| `e2e/refund.spec.ts`               | Refunds and disputes made at Stripe              |
| `e2e/desktop.spec.ts`              | The desktop client as an OS process              |
| `e2e/win-example.spec.ts`          | The [Windows example app](../win/Example)        |
| `test/ledger.test.ts`              | What moves an attempt, grants, and takes back    |
| `test/server.test.ts`              | The HTTP routes, webhooks, and hooks             |
| `test/client.test.ts`              | The client against a sample server               |
| `test/client-errors.test.ts`       | Error codes, and the URLs the client refuses     |
| `test/stripe.test.ts`              | The Stripe provider, with a fake `fetch`         |
| `test/paddle.test.ts`              | The Paddle provider, with a fake `fetch`         |
| `test/wire.test.ts`                | Purchases and products as Client Protocol values |
| `test/iapkit-verification.test.ts` | `verifyPurchaseWithProvider`                     |
| `test/iapkit-client.test.ts`       | The page's IAPKit settings and grant rules       |
| `test/purchase-flow.test.ts`       | Verify, finish, and recovery on the page         |
| `test/shops.test.ts`               | The page's shops behind a fake desktop bridge    |
| `test/store-view.test.ts`          | Microsoft Store data as Client Protocol types    |
| `test/desktop-process.test.ts`     | The desktop client, without a browser            |
| `test/bridge-contract.test.ts`     | The page's commands and events in both shells    |
| `test/run-scripts.test.ts`         | The run scripts, with fake tools                 |
| `test/web-assets.test.ts`          | The page's scripts as the server serves them     |
| `test/export-page.test.ts`         | `scripts/export-page.ts`                         |

`e2e/win-example.spec.ts` is skipped until the Windows example is built with the
page exported into it: run `bun run example` in `packages/win` once, or
`node scripts/export-page.ts ../win/Example/dist` here and then
`cargo build --manifest-path ../win/Example/Cargo.toml`. It blanks the app's own
IAPKit settings.

`bun run test` needs no keys or network: it checks the server's rules with a
test double ([`test/stub-provider.ts`](test/stub-provider.ts)) that only sets
what the provider API reports. Card checkout has no delayed settlement, so the
delayed-confirmation path is covered there rather than in the sandbox.

## Capabilities by channel

| Capability           | Browser, direct                                             | Desktop, direct (Windows, Linux)      | Windows, Microsoft Store                                                                                      |
| -------------------- | ----------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Billing route        | direct (no app store on this channel)                       | direct (no app store on this channel) | store                                                                                                         |
| Payment UI           | Hosted checkout in the page                                 | Hosted checkout in the system browser | Store purchase sheet                                                                                          |
| Non-consumable       | supported                                                   | supported                             | supported (durable add-on)                                                                                    |
| Consumable           | supported (consumed on finish)                              | supported (consumed on finish)        | supported (fulfilled on finish)                                                                               |
| Subscription         | supported                                                   | supported                             | supported (subscription add-on)                                                                               |
| Plan change          | upgrade now, downgrade at renewal                           | upgrade now, downgrade at renewal     | unsupported: each plan is a separate Store subscription; cancel the other one on the Microsoft account page   |
| Manage subscription  | Stripe billing portal                                       | Stripe billing portal                 | account.microsoft.com/services                                                                                |
| Offer code           | unsupported                                                 | unsupported                           | unsupported: codes are redeemed in the Store (microsoft.com/redeem)                                           |
| Alternative billing  | not applicable                                              | not applicable                        | unsupported                                                                                                   |
| App ownership        | unsupported                                                 | unsupported                           | Store app license: Licensed and Trial are `licensed` (a trial says so in the reason); Unknown when unpackaged |
| Restore              | server re-query                                             | server re-query                       | Store ownership, not an app-account grant                                                                     |
| Unfinished purchases | server's unfinished purchases, finished on open and Restore | same as web                           | `store_unfulfilled` consumables, fulfilled with a tracking id kept until the Store confirms                   |
| Client receipt       | none                                                        | none                                  | none (the Store has no client receipt API)                                                                    |

The billing route says who takes the payment. A channel with an app store uses
`store`; a channel with no app store uses `direct`, the app's own checkout with
a payment provider, behind the same calls. Alternative billing is an app
store's approved outside payment, so only a `store` route can offer it.

The hosted-checkout columns hold for both providers of the sample server,
except where Paddle works differently:

| Capability            | Stripe                                        | Paddle                                                                                                                                                                                                                                                                  |
| --------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout page         | Stripe-hosted                                 | the server's `/paddle/checkout` page, which opens Paddle's overlay with Paddle.js                                                                                                                                                                                       |
| Downgrade at renewal  | a subscription schedule                       | no scheduled plan change exists: the plan is replaced now with `do_not_bill` and the paid-through date kept. Until the renewal the server still grants the paid plan, and IAPKit names it too, from `heldProductId` and `heldUntil` in the subscription's `custom_data` |
| Cancel at period end  | drops a scheduled downgrade                   | drops a waiting downgrade: the current plan ends at the period end, and turning renewal back on renews it                                                                                                                                                               |
| Manage subscription   | Stripe billing portal, returns to `returnUrl` | Paddle customer portal, no return URL                                                                                                                                                                                                                                   |
| Refund                | a fully refunded charge                       | approved refund adjustments that return the whole payment: a `full` one, or `partial` ones that add up to it (Paddle's dashboard types even a whole refund `partial`); the sandbox approves refunds about ten minutes after they are made                               |
| Dispute               | open or lost dispute, inquiries included      | an approved `chargeback` or `chargeback_warning` adjustment, which both return the money, with no later `chargeback_reverse` or `chargeback_warning_reverse`                                                                                                            |
| Renew Now             | `SANDBOX_RENEWAL=1`                           | unsupported: the sandbox has no test clock, and a billing date cannot move closer than 30 minutes                                                                                                                                                                       |
| Open checkout expiry  | the session expires after a day               | a transaction stays open until it is paid or cancelled; the server replaces one older than a week when the product is asked for again                                                                                                                                   |
| Cancelling an attempt | expires the Checkout Session                  | sets the transaction's `status` to `canceled`                                                                                                                                                                                                                           |

The samples show the same flow menu as every framework example app (All
Products, Purchase, Subscription Flow, Available Purchases, Offer Code
Redemption, Alternative Billing, App Ownership). An unsupported flow opens and
says why, using the adapter's capability descriptor
([`src/core/example-flows.ts`](src/core/example-flows.ts)).

## How a hosted-checkout purchase is trusted

1. The client asks the server for a purchase attempt. The server binds the
   attempt to the app account and the product, and creates the provider
   session with that binding in its metadata.
2. The client opens the checkout URL: the page itself on web, the system
   browser on desktop.
3. Only the server grants, and only after the provider confirms: a signed
   webhook, or the server reading the session from the provider's API. Both
   paths go through one function (`Ledger.confirm`), which checks the attempt,
   account, and product, and the amount and currency against the price stored
   on the attempt when it was created, so overlapping confirmations grant
   once.
4. The browser's return (success URL, loopback, focus) only tells the client to
   re-query. The client polls with backoff; there is no SSE, WebSocket,
   long-poll, or webhook to the client. A return from a cancelled checkout
   makes the client ask the server to cancel the attempt
   (`POST /v1/purchase-attempts/:id/cancel`); the server closes the checkout
   at the provider and answers with what the provider reports, so a checkout
   that was paid after all is granted.
5. Restarting the app or the server re-reads the grant from the server's ledger
   (`DATA_DIR/ledger.json`, by default under `.data/stripe` or `.data/paddle`).
   Each provider keeps its own: the sample refuses a `DATA_DIR` that holds the
   other's purchases.
6. The client then finishes the verified purchase
   (`POST /v1/purchases/:id/finish`): a consumable is consumed and leaves the
   available purchases, anything else is acknowledged. Finishing is
   idempotent, and an unfinished purchase stays in `GET /v1/purchases`, so the
   example page finishes any it finds when a purchase screen or Available
   Purchases opens, and on Restore.

A payment the server refuses to grant ends the attempt `failed`, and the server
logs `REFUND NEEDED` with the session, because the provider still holds the
money: a product, amount, currency, or subscription that does not match the
attempt, or a non-consumable the account owns by then, because a dispute was won
while it was bought again. An attempt whose payment has been `processing` for
seven days ends `failed` too, except a one-time payment in dispute.

Subscriptions follow the same path; the paid session also carries the
subscription, whose metadata names the account and plan. After that, Stripe's
`customer.subscription.*`, `invoice.*`, and `subscription_schedule.*` events
only tell the server which subscription to re-read, and only a subscription
this server sold is updated. A higher tier switches now with
`proration_behavior=always_invoice` and
`payment_behavior=error_if_incomplete`, so a declined charge leaves the plan
as it was; a lower tier is a subscription schedule that starts at the period
end. With either provider, a plan change is refused (`409`, `purchase-error`)
while the subscription is past due or set to cancel. Cancelling sets
`cancel_at_period_end` (and drops a scheduled change, as Stripe requires), and
access lasts until `expiresAt`. A cancel in Stripe's customer portal sets only
`cancel_at`; the server reads it as the same cancel, and turning renewal back on
clears both. `GET /v1/entitlements` returns Commerce Protocol
`SubscriptionStatusSnapshot`s; `GET /v1/subscriptions` returns Client Protocol
`ActiveSubscription`s, whose `*Web` fields carry the expiry, renewal, scheduled
plan, and environment.

A refund or a dispute takes a purchase back. The provider's event only names
what to re-read; the server reads the payment from the provider's API and
applies what it finds:

- A full refund revokes the purchase for good. A refunded non-consumable can
  be bought again.
- An open or lost dispute revokes it; once the seller has won every dispute of
  the payment, a one-time purchase is restored.
- A subscription whose latest plan invoice was refunded or disputed is cancelled
  at the provider first, then revoked. A refund or dispute of an earlier invoice,
  or of an extra the seller billed by hand, changes nothing.
- A paid subscription checkout the server refuses to grant is cancelled at the
  provider before its attempt fails, so it does not keep billing. Until the
  payment settles, such an attempt stays `processing`, for at most a week.
- A purchase taken back before it was finished cannot be finished
  (`404`, `item-not-owned`), also while `onPurchaseRevoked` runs, so an app that
  credits on finish hands out nothing for it.
- A refund or dispute that arrives before the server confirmed the payment is
  remembered, and nothing is granted: the attempt ends `failed`. The attempt of
  a one-time payment in dispute stays `processing` instead, without blocking a
  new checkout, and is granted if the seller wins. A subscription's billing is
  ended at the provider before its attempt fails. The server also reads both
  with the paid checkout, in case the notice never came.
- A non-consumable bought again during a dispute the seller then wins has two
  purchases. Taking one back leaves the product granted through the other, so
  **`onPurchaseRevoked` should look in the entitlements it is given** before
  it removes access to a product. Both hooks get them as the second argument,
  as the change leaves them; `GET /v1/entitlements` answers without the change
  until the hook returns.
- `onPurchaseRevoked` tells the app to take back what it already handed out
  for a one-time purchase, such as consumed credit, and `onPurchaseRestored`
  tells it to hand that back when a dispute is won. The server awaits the hook
  before it records the change. If the hook throws, the webhook answers `502`,
  the change is not recorded, and the provider delivers the event again. A hook
  can therefore run more than once for one change, so **both hooks must be
  idempotent**. The ledger notes that a hook began: if the dispute is won
  before the change was recorded, `onPurchaseRestored` still runs. A disputed
  purchase that is then refunded stays revoked and calls no hook a second time.

An account has one open checkout per product, and one across all subscription
plans. A second request for the same product returns the open attempt; a
request for another plan closes the open checkout first. A subscription that
is past due, unpaid, or paused still counts as the account's subscription: it
blocks a second one (`already-owned`), and the account can still turn off its
renewal or open the management page. For one that gives no access now, the
message says why.

A past-due subscription, whose renewal payment the provider still retries, is
in a grace period: it keeps access until the period it already moved to ends,
and `GET /v1/entitlements` reports its state as `InGracePeriod`; the example's
Subscription Flow then shows a billing-issue note. Unpaid (`InBillingRetry`),
paused (`Paused`), and incomplete (`Unknown`) subscriptions do not entitle.

The server does not know who the user is. The app passes an `authenticate`
hook that turns the request's headers into an account id from its own session;
the client sends those headers through its `headers` option. The examples use
`devAccountHeader`, which trusts an `x-openiap-account` header and is for
local development only. Every account `POST` must be
`content-type: application/json`, which a cross-site form cannot send, so a
cookie session is not open to forged requests.

A return URL must be the server's own origin. `allowLoopbackReturn: true` also
accepts `http` loopback addresses; a desktop app that listens on `127.0.0.1`
needs it, and the example server turns it on for the desktop client and the
Windows and Linux example apps. A server that only serves a web page should
leave it off.

The ledger is kept behind `LedgerStore` (`load`, `save`). `fileLedgerStore`
writes one JSON file and suits one server process; several instances need a
store with its own locking. On Windows a power loss may bring back the previous
file, whole, since Node cannot flush a rename there; use a database where that
must not happen.

## Run it

Requires Bun 1.3.13 (installs), Node 22.18+ (runs the TypeScript directly),
and the [Stripe CLI](https://docs.stripe.com/stripe-cli).

### 1. Stripe sandbox

Test mode only: the adapter refuses live keys and live events.

```sh
stripe sandbox create --from-git --non-interactive --project-name openiap-poc
stripe listen --print-secret --project-name openiap-poc
```

Put the sandbox's secret key and the `whsec_` secret in
`packages/web/.env.local` (gitignored; see
[`.env.example`](.env.example)). Never run `stripe sandbox claim` for this
test. The Windows and Linux example apps use this file too.

A sandbox of your own Stripe account works as well, and does not expire: pick
it in `stripe login --project-name <name>`, set `STRIPE_PROJECT_NAME=<name>`,
and use its `sk_test_` key.

### 1b. Paddle sandbox instead of Stripe

Sandbox only: the adapter calls `sandbox-api.paddle.com` and refuses live and
legacy API keys. In the
[sandbox dashboard](https://sandbox-vendors.paddle.com/):

1. **Checkout > Checkout configuration > Default payment link**: set any URL
   of your own. Paddle refuses to create transactions without one; the sample
   does not use it, because it sends the buyer to its own
   `PUBLIC_URL/paddle/checkout` page.
2. **My account > Settings > Authentication**: create an API key with
   `transaction.read`, `transaction.write`, `subscription.read`,
   `subscription.write`, `adjustment.read`, and
   `customer_portal_session.write`, and a client-side token.
3. **Events > Notifications > New destination**: a webhook for
   `<public URL of the tunnel>/v1/webhooks/paddle` (Paddle must reach it, so
   `localhost` needs a tunnel: set `WEBHOOK_PORT` and point the tunnel at that
   port, which answers nothing but webhooks) with `transaction.paid`,
   `transaction.completed`, `transaction.payment_failed`,
   `transaction.past_due`, `transaction.canceled`, every `subscription.*`
   event, `adjustment.created`, and `adjustment.updated`. Copy its secret key.
   Purchases are confirmed without it, since the server also reads the
   transaction from Paddle's API; refunds and chargebacks need the
   events. To run without a tunnel, set
   `PADDLE_WEBHOOK_SECRET` to any `pdl_ntfset_` placeholder. Paddle's event
   simulator sends made-up IDs, which the server answers with `502` because it
   re-reads every object; put a real `transaction_id` in the payload.

Set `PROVIDER=paddle`, `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, and
`PADDLE_CLIENT_TOKEN` in `.env.local`, then `bun run server`. The products
need no setup: every transaction carries its price inline. Pay with
`4242 4242 4242 4242`; `4000 0000 0000 0002` is declined. `bun run e2e` and
the run scripts are Stripe only.

### 2. Tests

```sh
bun install
cd packages/web
bun run test                  # server rules, no keys or network
PW_CHANNEL=msedge bun run e2e # Stripe sandbox, web + desktop; omit PW_CHANNEL after `bunx playwright install chromium`
```

`bun run e2e` starts `stripe listen` and the server itself, so stop any you
started by hand first.

Without a logged-in `stripe` CLI, `bun run e2e:no-webhooks` needs only
`STRIPE_SECRET_KEY` (a test-mode key) in `.env.local`: it skips `stripe listen`,
the server confirms each payment by reading it from Stripe's API, and
`e2e/refund.spec.ts` is left out because refunds and disputes arrive only as
webhooks.

### 3. Try it by hand

`scripts/run-example.ps1` (Windows) or `scripts/run-example.sh` (macOS, Linux)
starts `stripe listen` and the server, opens the page in the default browser,
and stops both on Ctrl+C; VS Code runs it as "🌐 Web: Example". Both use the
`openiap-poc` Stripe project unless the environment's `STRIPE_PROJECT_NAME`
names another; `bun run e2e` also reads it from `.env.local`. They use the
`PORT` in `.env.local` (default 8787) with `PUBLIC_URL` set to
`http://localhost:<PORT>`. They stop with an error when the port is in use, or
when `stripe listen` is not ready within 30 seconds or ends. Or by hand:

```sh
stripe listen --project-name openiap-poc --all-snapshot --forward-to localhost:8787/v1/webhooks/stripe
bun run server                                         # http://localhost:8787, reads .env.local
# web:     open http://localhost:8787/?account=dev-account
# desktop: node --env-file-if-exists=.env.local src/clients/desktop/main.ts            (prints the flow menu)
node --env-file-if-exists=.env.local src/clients/desktop/main.ts purchase-flow         # opens the system browser (--product dev.hyo.martie.10bulbs, ...)
node --env-file-if-exists=.env.local src/clients/desktop/main.ts available-purchases   # re-query, e.g. after a restart
node --env-file-if-exists=.env.local src/clients/desktop/main.ts subscription-flow subscribe --product dev.hyo.martie.premium
node --env-file-if-exists=.env.local src/clients/desktop/main.ts subscription-flow change --product dev.hyo.martie.premium_year
node --env-file-if-exists=.env.local src/clients/desktop/main.ts subscription-flow cancel   # also: reactivate, manage, status
```

Pay with card `4242 4242 4242 4242`, any future expiry, and any CVC;
`4000 0000 0000 0002` is declined. The desktop client opens the browser with
`rundll32` on Windows, `open` on macOS, and `xdg-open` on Linux; pass
`--open print` to print the URL instead. The client opens only an `https` URL,
or `http` on `localhost`, `127.0.0.1`, or `[::1]` (the sample server's own
Paddle checkout page), so a server cannot make the app run a file or a script.

`purchase-flow` exits 0 when the purchase is finished or already owned, 2 when
the buyer left checkout, and 1 on any other failure. `available-purchases`
first finishes the purchases an earlier run left unfinished, and logs one that
fails. It and `subscription-flow status` then list what the account has and exit
3 unless it owns `--product` (default `dev.hyo.martie.certified`), so pass the
plan's id to check a subscription.
After a poll sees the payment, the client keeps its loopback listener for the
browser still on its way back, for up to `--return-wait` seconds (default 15).
In the Windows and Linux example apps the window waits for the checkout's
return for up to 30 minutes and has no control that cancels the wait.

The sample server answers only requests whose `Host` is `PUBLIC_URL`'s host or
`localhost`, `127.0.0.1`, or `[::1]` with its own port, and refuses anything
else with `421`: a page that rebinds its own name to `127.0.0.1` cannot use the
development account header. Webhooks are exempt, since they are signed and may
arrive through a tunnel. The sample has no sign-in, so `HOST` and `PUBLIC_URL`
must be loopback addresses, and it trusts the account header only on a loopback
`Host` with no forwarding header. A proxy that rewrites `Host` and adds no such
header looks like this computer, so never point one at `PORT`: point it at
`WEBHOOK_PORT`, where every other route answers `404`. A deployed server passes
its own `authenticate`.

Observed with a claimable sandbox: its `rkcs_test_` restricted key could create
Checkout Sessions and read them with `expand[]=payment_intent`, and Adaptive
Pricing showed KRW while the session still reported `amount_total` in USD.

## Where IAPKit fits

This package's server depends on nothing in `packages/kit`; IAPKit is one
verification service among peers. Its `externalCheckouts` covers these server
roles:

- verifying Stripe's signature (`t=`, `v1`, five-minute tolerance), then
  re-reading the PaymentIntent from Stripe before applying anything;
- deduplicating by event id, idempotency key, order id, and payment
  reference;
- binding a payment to `orderId`, `userId`, and `productId` metadata,
  checking amount and currency, and granting once in one transaction;
- refunds and disputes;
- a checkout with no app store: the request leaves out `reporting` and names the
  Stripe integration with `integrationId`, and IAPKit verifies and grants without
  queuing an Apple or Google report (`reportingStatus: "not_required"`).

These stay with the developer's own server, by IAPKit's design:

- creating Checkout Sessions and return URLs: IAPKit accepts a finished
  payment (`pi_`/`in_` references), not a checkout to open;
- the end user's reads: every IAPKit read needs the project's secret key, so
  the client polls the developer's server, which can ask IAPKit;
- any provider other than Stripe.

So an app can run this package's server alone, or keep its checkout routes and
hand verification and entitlements to IAPKit.

### Verifying from the app

The client also exports `verifyPurchaseWithProvider`, the same call the
native SDKs make: it posts one purchase to IAPKit's `/v1/purchase/verify` with
a publishable key and returns `VerifyPurchaseWithProviderResult`, whose
`iapkit` field is the `RequestVerifyPurchaseWithIapkitResult` (with
`clientPayload` when IAPKit sends one). The
request carries the key and the evidence, so `baseUrl` must be a bare `https`
origin, or `http` on `localhost`, `127.0.0.1`, or `[::1]`, and a redirect is
refused. A key IAPKit refuses (401, 403) is a `developer-error`, a rate limit
or an outage (429, 5xx) a `service-error`, and an unreachable IAPKit a
`network-error`; `purchase-verification-failed` is IAPKit's answer about the
purchase itself.

| Purchase               | Payload                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| Stripe hosted checkout | `stripe: { checkoutSessionId }`, the `cs_…` id the server returns as `purchaseToken`              |
| Paddle hosted checkout | `paddle: { transactionId }`, the `txn_…` id the server returns as `purchaseToken`                 |
| Microsoft Store add-on | `microsoft: { productId, storeProductId, collectionsKey }`, plus `purchaseKey` for a subscription |

The server's `PurchaseWeb.purchaseToken` is the attempt's checkout reference.
For the Microsoft Store, the page asks IAPKit for service tickets
(`/v1/microsoft/service-tickets`), and the Windows example turns them into the
signed-in account's Store ID keys (`store_id_keys`). IAPKit needs the store's
credentials in its deployment (`IAPKIT_DIRECT_STORES_CONFIG`; see the
[IAPKit README](../kit/README.md#hosted-checkout-and-microsoft-store-alpha)) and
answers browsers on these two routes (CORS, any origin, no credentials).

The example page has the framework examples' **Receipt verification**
setting: **Local (IAPKit)**, **IAPKit**, or **None (Skip)**. Above it, a
**Purchase confirmation** note says who confirms the purchase: on the hosted
channels the sample server already does (**Your app backend**), and the page
has an **App account** field that switches the development account (the
`?account=` parameter); the Store build has no app backend, so receipt
verification is its only check. The Windows and Linux examples read
`OPENIAP_IAPKIT_API_KEY` and `OPENIAP_IAPKIT_BASE_URL`; when the shell has no
key, the page reads the server's `/iapkit.json`, which serves `IAPKIT_API_KEY` (a publishable key; the server
and the page both refuse `openiap-kit_sk_`) and `IAPKIT_BASE_URL`. When the
settings cannot be read, the settings card says so rather than turning
verification off silently. With a hosted checkout the server still
confirms the payment first, and IAPKit checks it again; with the Microsoft
Store, IAPKit is the only verification. A purchase IAPKit does not verify
stays unfinished, and its row in Available Purchases has a **Finish** action
that retries it. An owned Store add-on, already finished, has a **Verify**
action there when IAPKit is set up. IAPKit reports `ready-to-consume` only for developer-managed
consumables, so a Store-managed consumable skips IAPKit with a note and is
fulfilled.

## Not covered

- Partial refunds: only a refund of the whole payment revokes
- The app's sign-in: the server takes an `authenticate` hook, and the examples
  use the development header
- A ledger store for more than one server process
- A chargeback Paddle itself made: its sandbox has none, so the event came from
  its simulator and the adjustment was added to Paddle's answer
- A renewal on its real date. With `SANDBOX_RENEWAL=1` (set by the run
  scripts and `bun run e2e`), the Subscription Flow's Renew Now moves the
  period end to now: Stripe's own scheduler then renews, in one to several minutes,
  and its renewal invoice is collected at once instead of an hour later, a
  cancelled subscription ends, and a scheduled downgrade is applied by the
  server with that renewal rather than by the schedule's own phase change.
  Test clocks would run the real date, but a claimable sandbox's key cannot
  use them.
- Offers, trials, and offer codes
- Stripe's own list of zero-decimal currencies: `price` uses the ISO 4217
  exponent, except on Stripe for ISK and UGX (two decimals) and MGA (none)
- A grace period of the server's own: a past-due subscription keeps access
  until the provider ends its retries or the unpaid period ends, whichever
  comes first, so the provider account's failed-payment rule must cancel the
  subscription or mark it unpaid
- A refund or dispute of any invoice but a subscription's latest for its plan,
  and a one-time payment whose dispute the seller loses: its attempt stays
  `processing`
- A Paddle downgrade that stops between its two updates, because the second one
  failed twice or the server ended: Paddle then bills the new plan too early.
  Asking for the same change again, or cancelling, puts the date back
- A read while the provider cannot be reached: it answers from the ledger as
  last recorded. Every account read asks the provider, with no cache
- A retry at the provider after a rate limit (`429`) or Stripe's
  `lock_timeout`: the caller tries again
- A Stripe refund that fails later (`refund.failed`): the purchase stays
  revoked, and nothing is logged
- A Paddle transaction paid more than a week after it was made whose webhook is
  lost: the account's reads no longer ask about it
- A pinned Stripe API version: the adapter sends no `Stripe-Version`, so it
  follows the account's default, which must be `2025-07-30.basil` or later
- A product removed from the catalog while its checkout is open: with Paddle, or
  for a Stripe subscription, a payment for it grants nothing and is logged
  `REFUND NEEDED`
- Pruning the ledger: handled webhook events and ended attempts are kept
- Steam

<!-- sponsors:start -->
<!-- Generated by scripts/sync-sponsors.mjs from packages/docs/sponsor-registry.json. -->

## Sponsors

<p align="center">
  <a href="https://meta.com"><img src="https://openiap.dev/meta.svg" alt="Meta" height="80" align="middle"></a>
  &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://developer.amazon.com/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://openiap.dev/sponsors/amazon-dark.webp"><img src="https://openiap.dev/sponsors/amazon.webp" alt="Amazon Developer" height="44" align="middle"></picture></a>
  &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://codemagic.io/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://openiap.dev/sponsors/codemagic-dark.svg"><img src="https://openiap.dev/sponsors/codemagic.svg" alt="Codemagic" height="22" align="middle"></picture></a>
</p>

Thank you to [Meta](https://meta.com), [Amazon Developer](https://developer.amazon.com/), and [Codemagic](https://codemagic.io/) for supporting OpenIAP. [View sponsorship options](https://openiap.dev/sponsors).

### In-kind support

<p align="center">
  <a href="https://claude.com/contact-sales/claude-for-oss"><picture><source media="(prefers-color-scheme: dark)" srcset="https://openiap.dev/sponsors/claude-dark.svg"><img src="https://openiap.dev/sponsors/claude.svg" alt="Claude" height="17" align="middle"></picture></a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://codemagic.io/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://openiap.dev/sponsors/codemagic-dark.svg"><img src="https://openiap.dev/sponsors/codemagic.svg" alt="Codemagic" height="19" align="middle"></picture></a>
</p>

[Claude for Open Source](https://claude.com/contact-sales/claude-for-oss) provides the Claude Ultra plan for the maintainer for 6 months.<br>[Codemagic](https://codemagic.io/) provides infrastructure support for OpenIAP.

### OpenCollective

We also recognize sponsors and backers through OpenCollective. The original react-native-iap collective now supports the broader OpenIAP ecosystem and is managed separately from the main sponsor program.

**Sponsors:** <a href="https://opencollective.com/openiap#sponsors"><img src="https://opencollective.com/openiap/sponsors.svg?width=890&cache=20260706" alt="OpenCollective sponsors" /></a>

**Backers:** <a href="https://opencollective.com/openiap#backers"><img src="https://opencollective.com/openiap/backers.svg?width=890&cache=20260706" alt="OpenCollective backers" /></a>

[Become a sponsor](https://opencollective.com/openiap#sponsor) | [Become a backer](https://opencollective.com/openiap#backer)

### Past supporters

Supported the project before the OpenIAP sponsor program: Nami for 30 months and Courier for 1 month.

<p align="center">
  <a href="https://namiml.com"><img src="https://openiap.dev/sponsors/nami.webp" alt="Nami" height="20" align="middle"></a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://www.courier.com/?utm_source=react-native-iap&utm_campaign=osssponsors"><img src="https://openiap.dev/sponsors/courier.webp" alt="Courier" height="15" align="middle"></a>
</p>

[openiap-sponsors]: https://openiap.dev/sponsors
[openiap-github-sponsors]: https://github.com/sponsors/hyodotdev
[openiap-opencollective]: https://opencollective.com/openiap
[openiap-paypal]: https://www.paypal.me/dooboolab
[openiap-company-contact]: mailto:hyo@hyo.dev

<!-- sponsors:end -->
