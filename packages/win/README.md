# Microsoft Store adapter and Windows example app (experimental)

This package holds the Microsoft Store adapter (Rust), an alpha on crates.io as
`openiap-win`, and a Windows example app. The example app wraps the web sample from
[`packages/web`](../web) in a Tauri window, the way an app like Martie ships
its web build to Windows, and bridges purchases to native code. The page is
the same one the browser gets; it is wrapped in a WebView only so the example
can reuse that page and its server. To use the adapter in your own app, read
the [Windows Setup guide](https://openiap.dev/docs/setup/platform/windows).

Three separate things are named here:

- **Store**, who charges the buyer: `microsoft` for the Microsoft Store, or
  `stripe` / `paddle` behind hosted checkout.
- **Platform**, which purchase API the app calls: `windows` is the Microsoft
  Store API (`Windows.Services.Store`) and `web` is hosted checkout. A Windows
  app you distribute yourself uses `web`.
- **Distribution**, how the build reaches the user: through the Microsoft
  Store, or directly (a download). The adapter serves the first, hosted
  checkout the second.

The Store types live in [`src/mapping.rs`](src/mapping.rs) and reuse Client
Protocol names (`ErrorCode` values, `SubscriptionPeriod`) where the meaning
matches; `STORE_ID` is the registered `storeId`, `microsoft`, while a product's
`store_id` (`storeId` on the bridge) is that add-on's own Store ID. The Client
Protocol's Windows types
([`type-windows.graphql`](../../specs/client/schema/type-windows.graphql)) are
shaped from this adapter, and the example page maps onto them in
[`packages/web/src/clients/web/store-view.ts`](../web/src/clients/web/store-view.ts).
The example app has bought free add-ons from the Store through both.

| Path                                   | What it is                                                                         |
| -------------------------------------- | ---------------------------------------------------------------------------------- |
| [`src/`](src)                          | `openiap-win` crate: `Windows.Services.Store` behind one narrow type               |
| [`examples/store_sample.rs`](examples) | Native Win32 sample that runs every flow against the Store                         |
| [`Example/`](Example)                  | Tauri example app: the web sample with hosted checkout or the Store, per build     |
| [`scripts/run-example.ps1`](scripts)   | Builds the example app, starts `stripe listen` and the web sample server, opens it |
| [`scripts/register.ps1`](scripts)      | Registers the sample or the example app under the Partner Center identity (MSIX)   |

## What was verified, and how

Experimental. Verified on Windows 11:

| App and distribution                            | Status                                        | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Example app, direct (Stripe, Paddle)            | Ran (Stripe and Paddle sandboxes), 2026-12-23 | `e2e/win-example.spec.ts` in `packages/web` drives the built exe against Stripe, and a script outside this repository drives it against Paddle; the [web README](../web/README.md#what-was-verified-and-how) lists what each bought                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Example app, Microsoft Store (MSIX)             | Ran (Store, free add-ons)                     | Installed from a hidden Store listing with five free add-ons, builds up to 2026-12-13 bought and fulfilled both developer-managed consumables, bought them again, and bought the durable and the monthly and yearly subscriptions, which still read as owned after an app update. On 2026-12-15 a later build, run inside that installed package, listed all five add-ons, read the three owned licenses and the app license, and made Store ID keys with which IAPKit, run locally, verified each owned add-on; it bought nothing. The yearly subscription was then cancelled through Microsoft's recurrence API, which ends it at once: the app no longer listed it and IAPKit answered `CANCELED`. The same API moved the monthly subscription's end one day later, as a renewal does, and the app showed the new date. On 2026-12-16 that build bought a sixth add-on, a Store-managed consumable of five units, twice: each time the app fulfilled all five and the Store sold it again. A purchase that went through after the app had closed was found and fulfilled at the next start. On 2026-12-17 this version listed all six add-ons, read the two licenses still owned, and made Store ID keys, with and without the purchase key, with which the local IAPKit verified both, also from the **Verify** action of each one; it bought nothing. On 2026-12-22 a script outside this repository bought both kinds of consumable repeatedly by pressing the Store sheet's free button, and an app killed between the Store's answer and its fulfilment finished the purchase at the next start. The Store has no sandbox and shows its own sheet, so subscriptions, whose sheet accepts its terms, are bought by hand. Paid add-ons and a subscription renewing or lapsing by itself have not run |
| Native sample (`store_sample`), Microsoft Store | Ran (Store, read-only flows), 2026-12-17      | `cargo test` passes the crate's 28 unit tests (product kinds, consumable managers, billing periods, consumable fulfillment and balances, display prices, license expiry, Store HRESULTs, Store ID and tracking id parsing, failed enumerations, a null Store object) and `cargo build --examples` builds the sample. Its `--auto` run inside the installed package read the listing, an add-on, the owned licenses, and the app license; it made no purchase, which the example app above covers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

## The example app

| Build                           | `channel` command | Distribution and payment provider | Purchase path                                                                                                                                                                                                                                                                                                 |
| ------------------------------- | ----------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unpackaged exe                  | `desktop-direct`  | Direct; Stripe or Paddle          | `open_external` opens hosted checkout in the system browser; `checkout_return_url` starts a one-shot loopback whose hit emits `checkout-return` with `{ returnUrl, result }`, the URL it gave out and how checkout ended; the page then re-queries the server, or asks it to close the attempt the buyer left |
| Packaged (has package identity) | `microsoft-store` | Microsoft Store                   | The `store_*` commands below call the crate on a worker thread, parented to the app's top-level window                                                                                                                                                                                                        |

The app only checks for package identity. That is not the same as being
distributed by the Store: a packaged build that is sideloaded, run as
administrator, or not associated with a Partner Center app still reports
`microsoft-store`. Its `store_*` commands then fail with `developer-error`
and a message naming the cause, and it has no hosted-checkout path, so such a
build cannot sell. The example has no "packaged and direct" mode.

| Command             | Arguments                                  | Returns                                                                                                                                                                                                                             |
| ------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `store_products`    | none                                       | `[{ id, storeId, title, description, displayPrice, currency, type, consumableManagedBy?, subscriptionPeriod }]`; `consumableManagedBy` is `"store"` (`Consumable`) or `"developer"` (`UnmanagedConsumable`), consumables only       |
| `store_purchase`    | `storeId`                                  | `{ status: "succeeded" \| "cancelled" \| "failed", error }`; a second call while one is open rejects with `purchase-in-progress`; a blank `storeId` fails with `developer-error`, and a SKU Store ID is cut to its product Store ID |
| `store_fulfill`     | `storeId`, `quantity`, `trackingId` (GUID) | nothing; the page creates `trackingId` once per purchase and reuses it on retry, so the Store counts the report once; a malformed GUID is a `developer-error`                                                                       |
| `store_unfulfilled` | none                                       | `[{ productId, storeId, quantity }]`: consumables the account owns but the app has not fulfilled                                                                                                                                    |
| `store_ownership`   | none                                       | `[{ productId, storeId, isActive, expiresAt }]`: add-on licenses of the signed-in Store account; `storeId` is the license's SKU Store ID (`9NBLGGH4R315/0010`), not the product Store ID                                            |
| `store_app_license` | none                                       | `Licensed`, `Trial`, `Unlicensed`, or `Unknown`                                                                                                                                                                                     |
| `store_id_keys`     | `collectionsTicket`, `purchaseTicket?`     | `{ collectionsKey, purchaseKey? }`; the purchase ticket and key are for subscriptions only; a blank ticket is a `developer-error`, and an empty key from the Store (no Microsoft account signed in) is a `service-error`            |

For `store_fulfill`, `quantity` is 1 for a developer-managed consumable and
the units used for a Store-managed one.

`store_products` and `store_unfulfilled` return the 12-character product
Store ID (`9NBLGGH4R315`), the ID `store_purchase` and `store_fulfill` take;
`store_ownership` returns the license's SKU Store ID, which adds the SKU
suffix.

A failed command rejects with `{ code, message, hresult? }`: `code` is the
Client Protocol error code, `message` is plain text without the code or the
HRESULT, and `hresult` is the Store's HRESULT as a signed 32-bit number when
there is one.

The window loads `SERVER_URL` (default `http://localhost:8787`) with
`?account=APP_ACCOUNT`. Only `http://localhost:<port>` and
`http://127.0.0.1:<port>` are accepted; anything else exits with a message (a
message box in a release build). A packaged build started without
`SERVER_URL`, as a Store-distributed one is, loads the page embedded at build time
instead (the run and register scripts export it to the gitignored
`Example/dist`, and `build.rs` rebuilds the app when it changes), since the
Microsoft Store path needs no sample server. A release build whose window cannot open,
for example without the WebView2 Runtime, shows a message box instead of
exiting silently.

The bridge is open to the loaded page only:

- Tauri denies a command unless `build.rs` declares it and a capability
  grants it. [`capabilities/default.json`](Example/capabilities/default.json)
  grants the commands to the embedded page; at startup the app grants the
  same list to the exact `SERVER_URL` origin, so another localhost page gets
  nothing.
- The window cannot navigate away from that origin (or from the embedded
  page); checkout and account pages open in the system browser instead.
- The embedded page has a Content Security Policy (`tauri.conf.json`): its own
  scripts, and connections to itself, Tauri's IPC, loopback (a local IAPKit),
  and `https://kit.openiap.dev`. The sample server's page gets no CSP from
  the app.
- `open_external` opens https pages on `checkout.stripe.com`,
  `billing.stripe.com`, `customer-portal.paddle.com`,
  `sandbox-customer-portal.paddle.com`, `account.microsoft.com`, and
  `www.microsoft.com`, and any page on the `SERVER_URL` origin, in either
  loopback spelling (`localhost` or `127.0.0.1`), or, when the app is started
  with it, the sample server's `PUBLIC_URL` origin (where the Paddle checkout
  page is served); it refuses anything else with `developer-error`.
  `OPENIAP_OPEN=print` prints the URL instead of opening it.
- `checkout_return_url` returns
  `http://127.0.0.1:<port>/return/<token>`, where `<token>` is 128 random bits
  (hex) drawn for that checkout, so an earlier checkout's URL cannot end a
  later one; the listener answers any other path with 404 and keeps waiting
  for up to 30 minutes, also when the purchase settles before the browser
  returns. `close_checkout_return` takes that URL and closes its
  listener when checkout fails to start or its status cannot be read.
- `iapkit_config` returns `OPENIAP_IAPKIT_API_KEY` (a publishable
  `openiap-kit_pk_` key) and `OPENIAP_IAPKIT_BASE_URL` (a local IAPKit origin)
  from the app's environment, and refuses a secret `openiap-kit_sk_` key. When
  the key is unset, the page asks the sample server's `/iapkit.json`; a Store
  build has no server, so verification is off there.

## Run it

Needs Rust (MSVC Build Tools, or MinGW-w64 binutils on PATH for the
`x86_64-pc-windows-gnu` toolchain), Node 22.18+, the
[Stripe CLI](https://docs.stripe.com/stripe-cli), and
`packages/web/.env.local` (see [`packages/web`](../web/README.md#1-stripe-sandbox)).

Run `bun install` at the repository root once: the scripts export the web
page with `packages/web/scripts/export-page.ts`, which needs `typescript`.

```powershell
bun run example                 # or VS Code "🪟 Windows: Example"; close the window to stop
bun run store:register -Example # the example app under the Store identity, alias openiap-win-example.exe
```

`bun run example` runs `stripe listen` for the project `STRIPE_PROJECT_NAME`
(default `openiap-poc`) and uses the `PORT` in `packages/web/.env.local`
(default 8787); it stops with an error when that port is in use or when
`stripe listen` is not ready within 30 seconds. While it runs, the
`stripe listen` log in `Example/target/logs` (gitignored) holds the CLI's
sandbox webhook signing secret; the script masks it when it stops. Both scripts
load `OPENIAP_MS_STORE_IDS`, `OPENIAP_IAPKIT_API_KEY`, and
`OPENIAP_IAPKIT_BASE_URL` from `packages/win/.env.local` without printing
them, but only `bun run example` starts the app with them. The registration
runs its own copy from `target/appx`, so re-run `store:register -Example` after
every change; `bun run example` warns when that copy is older than its build.
The alias keeps the caller's environment, so set the variables in the shell
that runs it. A Start-menu launch has none of them, so IAPKit verification is
off there.

## Microsoft Store

The Store code is Rust on the `windows` crate (0.62).

```powershell
cargo test
cargo run --example store_sample   # add -- --auto to run read-only flows and exit
```

Set `OPENIAP_MS_STORE_IDS` to the add-ons' Store IDs from Partner Center, or
leave it unset to list every add-on of the app
(`GetAssociatedStoreProductsAsync`). An ID in SKU form (`9NBLGGH4R315/0010`)
is cut to its 12-character product Store ID. Requested IDs the Store does not
return (unpublished, another app's, or mistyped) are logged as a warning to
stderr and the rest of the catalog is still returned. `GetStoreProductsAsync`
takes Store IDs, and the adapter reports each add-on's product ID from
`InAppOfferToken`. The adapter:

- fetches `Durable`, `Consumable`, and `UnmanagedConsumable` add-ons and maps
  them to `non-consumable`, `consumable` (with who manages it: `store` or
  `developer`), or, when a SKU `IsSubscription`, `subscription` with its
  billing period;
- finishes a consumable with `ReportConsumableFulfillmentAsync` and the
  caller's tracking GUID, so a retried report counts once and the Store sells
  it again, and maps `StoreConsumableStatus` to the shared errors;
- lists unfulfilled consumables from `GetUserCollectionAsync`: an owned
  developer-managed one counts 1, and a Store-managed one its
  `GetConsumableBalanceRemainingAsync` balance, one call per owned add-on;
- shows a subscription's recurring price rather than its purchase price, which
  can be a free trial's (not yet run against the Store);
- maps WinINet and WinHTTP HRESULTs (`0x80072Exx`, `0x80072Fxx`),
  `0x800704CF`, and the Store's offline codes to `NetworkError`, and the Store
  codes for a missing product, too little balance, an unsupported operation, a
  trial app, an incomplete app license, and nobody signed in to the shared
  error each one means;
- reports each add-on license's expiry (`ExpirationDate`) for subscriptions;
- leaves plan changes and cancelling to the Microsoft account page
  (`account.microsoft.com/services`), since an app has no API for them;
- initializes `StoreContext` with the app's top-level window
  (`IInitializeWithWindow`), refusing a console or child window;
- refuses to run elevated, since the Store does not support purchases there
  (and refuses when it cannot read the token);
- checks the Partner Center association before every Store call but the app
  license: an unassociated app otherwise gets an empty catalog and a clean
  `NotPurchased` that looks like a user cancel;
- maps `StorePurchaseStatus` to the shared result: `Succeeded` succeeds,
  `AlreadyPurchased` is `AlreadyOwned`, a clean `NotPurchased` is
  `UserCancelled`, `NetworkError` and `ServerError` keep their meaning, and
  `0x803F6107` is a `DeveloperError` that names the missing Partner Center
  association and the two things to check, the identity values and the
  license;
- refuses a blank Store ID before a purchase or a fulfillment, and cuts a SKU
  Store ID to its product Store ID;
- waits for each Store call without a timeout, so a purchase sheet that never
  closes holds its thread, and the example's `store_purchase` then answers
  `purchase-in-progress` until the app restarts;
- reports app ownership as `Unknown` without package identity, because an
  unpackaged process gets an active license back.

To run with package identity, put the Partner Center "Product identity" values
in `packages/win/.env.local` (`OPENIAP_MS_IDENTITY_NAME`,
`OPENIAP_MS_IDENTITY_PUBLISHER`, `OPENIAP_MS_PUBLISHER_DISPLAY_NAME`; see
[`.env.example`](.env.example), never commit them) and run
`bun run store:register` with Developer Mode on. It registers a loose MSIX
layout from the gitignored `target/appx` and adds the
`openiap-store-sample.exe` alias, which keeps the caller's environment.
Windows refuses a dev registration that is not higher than a Store-installed
version of the same identity; the script says so and asks for a higher
`-Version` (default `0.1.0.0`) or an uninstall.

A real purchase needs the app associated in Partner Center, published (hidden
is enough), and the Store build installed once to get a license.
`0x803F6107` means the package has no Partner Center association (its
identity values do not match the reserved app); an associated app that is not
published yet gets an empty catalog and no add-on licenses instead.

Store ownership is not an app-account entitlement. To turn one into the other,
a server verifies the purchase with the Microsoft Store collection API (an
Entra ID app registration: tenant id, client id, and secret, plus a
`GetCustomerCollectionsIdAsync` key from the client) and links the Store
account to the app account.

IAPKit can be that server. `MicrosoftStore::store_id_keys` turns
IAPKit's service tickets into the signed-in account's collections key and, for a
subscription, its purchase key (`GetCustomerCollectionsIdAsync`,
`GetCustomerPurchaseIdAsync`); an empty key means no Microsoft account is signed in. Microsoft documents each key as
valid for 30 days. Blank tickets are refused as `developer-error`, and so is an
empty `publisher_user_id` (the Store answers `E_INVALIDARG`). The example
binds every key to one fixed demo user (`PUBLISHER_USER_ID` in
[`Example/src/store.rs`](Example/src/store.rs)), so a key made on one device
would verify under any app account. A real app must pass
`MicrosoftStore::store_id_keys` its own anonymous id for the signed-in user,
different per user, as `publisher_user_id`, and its server must check that id
when it reads the key. The example app exposes the call as
`store_id_keys`, and its page sends the keys with the add-on's product id and
Store ID to IAPKit when **Receipt verification** is Local (IAPKit) or IAPKit
(`OPENIAP_IAPKIT_API_KEY`, `OPENIAP_IAPKIT_BASE_URL`; see
[`packages/web`](../web/README.md#verifying-from-the-app)). Linking
the Store account to an app account is still the app's own server's job.

## Store submission

```powershell
bun run store:register -Pack -Example -Version 1.2.0.0   # or without -Example for the native sample
```

With `-Pack` the script:

1. requires `-Version` in the form `a.b.c.0`; the Store needs the fourth part
   to be 0, and existing installs update only to a higher version;
2. for `-Example`, exports the web page to `Example/dist`, then always runs
   `cargo build --release`; `build.rs` rebuilds the app when `dist` changed,
   because `generate_context!` embeds it without tracking it. It prints the
   exe and page timestamps so a stale build is visible;
3. writes the layout to `target/appx-pack`: the exe, its DLLs, placeholder
   logos, and `AppxManifest.xml` with the identity from `.env.local` and the
   architecture of the Rust host target (`x86_64` is `x64`). Set
   `OPENIAP_MS_DISPLAY_NAME` in `.env.local` to the reserved app name: it
   becomes the package `DisplayName`, and without it the script writes a
   placeholder name, which the Store rejects;
4. runs `makeappx pack` from `MAKEAPPX`, or `makeappx.exe` on `PATH` (Windows
   SDK, `C:\Program Files (x86)\Windows Kits\10\bin\<version>\x64`);
5. writes
   `target/<IdentityName>-<Version>-<example|sample>-<shortsha>[-dirty].msix`,
   where `-dirty` marks uncommitted changes in the repository.

The package is unsigned; upload it in Partner Center, which signs it.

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
