# Web and desktop purchases: structure and release plan

Status: built in this branch as an experimental (alpha) feature. Nothing here
is released. The Client Protocol and Commerce Protocol changes below are made
in this branch; the parts still marked proposed are named as such.

## Goal

An app calls the same purchase API on every platform. What differs is who
takes the payment, and the app can read that from the adapter.

## Billing routes

| Route               | When                                                                            | Who takes the payment              | Examples                                         |
| ------------------- | ------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------ |
| Store               | The platform has a store and the app ships through it                           | The store                          | App Store, Google Play, Microsoft Store          |
| Alternative billing | A store allows an approved outside payment under its own rules                  | The app, reporting to the store    | Apple external purchase, Google user choice      |
| Direct              | The platform or channel has no store billing, so outside payment is the default | The app, through a hosted checkout | Web, Linux, a Windows app downloaded from a site |

Alternative billing is a mode of a store route: the store sets the notice
sheet, the reporting, and the commission. Direct has none of those rules,
because there is no app store to answer to; the store on the purchase is then
the payment provider. The adapter descriptor carries
`billingRoute: "store" | "direct"`, and `alternativeBilling` stays a capability
that only a store route can support.

Linux is direct: Flathub has no payment facility and the Snap Store has no
confirmed paid snaps or purchase API (checked December 2026).

## Target structure

| Path                             | Holds                                                                                                  | Published as                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| `specs/client`                   | The `Web` platform and its product, purchase, and subscription types                                   | `@hyodotdev/openiap-client-protocol`   |
| `specs/commerce-protocol`        | Experimental Stripe, Paddle, and Microsoft Store verification evidence                                 | `@hyodotdev/openiap-commerce-protocol` |
| `packages/web`                   | The hosted-checkout client and server; the example page                                                | `@hyodotdev/openiap-web`               |
| `packages/win`                   | The Microsoft Store adapter (Rust); the Windows example app                                            | `openiap-win` crate, held              |
| `packages/linux`                 | The Linux example app                                                                                  | not published                          |
| `libraries/tauri-plugin-openiap` | Proposed: one desktop SDK that picks the store or direct route                                         | proposed; nothing exists yet           |
| `packages/kit`                   | IAPKit verifies Stripe, Paddle, and Microsoft Store purchases, and grants a checkout with no app store | deployed service                       |

Today the Tauri commands and the unified shop interface live only in the
examples ([`packages/win/Example/src/store.rs`](../win/Example/src/store.rs),
[`src/clients/web/shops.ts`](src/clients/web/shops.ts)). The plugin is where
they would move, so an app does not copy example code.

## Client Protocol change

Made in this branch ([`type-web.graphql`](../../specs/client/src/type-web.graphql),
[`type-windows.graphql`](../../specs/client/src/type-windows.graphql)), not
released:

- `IapPlatform` gains `Web` and `Windows`.
- `ProductWeb`, `ProductSubscriptionWeb`, and `PurchaseWeb` join the `Product`,
  `ProductSubscription`, and `Purchase` unions, and so do `ProductWindows`,
  `ProductSubscriptionWindows`, and `PurchaseWindows`.
- `ActiveSubscription` gains `expirationDateWeb`, `willRenewWeb`,
  `pendingProductIdWeb`, `environmentWeb`, and `expirationDateWindows`.
- The store registry gains `microsoft`, `stripe`, and `paddle`, so every SDK's
  `StoreIds` has them.

Decisions behind it:

- **A new union member carries every field the existing members share.** Code
  written against the iOS and Android members reads those fields without
  narrowing, and must keep compiling. This is why `PurchaseWeb` has
  `transactionId` (the same value as `id`) and both web products have
  `subscriptionOffers`.
- **`Web` covers the direct route on every channel.** A Windows or Linux app
  that sells through hosted checkout receives the same web types; the adapter
  descriptor's `channel` says how the app was distributed.
- **`Windows` is the Microsoft Store only.** Its types hold what the Store's
  client API reports: no transaction id and no receipt, a Store ID next to the
  product ID, and a license expiry. They are shaped from the adapter in
  `packages/win`, whose example app has bought free add-ons from the Store.
- **`IapStore` gains `Microsoft`, `Stripe`, and `Paddle`.** A store this
  repository ships has a case, so `store` tags `PurchaseWindows` and
  `PurchaseWeb`; any other payment provider is `unknown` with its own
  `storeId`. A new case is a new enum value, which the native packages
  release as a major.
- **The three new registry entries are `experimental`.** The Microsoft Store
  and hosted-checkout (Stripe, Paddle) bindings have no conformance profile,
  which `official` requires, and the capability matrix lists the three stores
  as unprofiled. An entry names an id and its monorepo package and nothing
  else.
- **The billing route and the purchase request stay out of the schema.** The
  client's `requestPurchase(productId)` needs no platform props, and the route
  is on the adapter descriptor.
- **The checkout server's routes stay out of the Commerce Protocol.** Its
  callers are backends holding a secret key; this client is an end user. The
  contract is [`CONTRACT.md`](CONTRACT.md). The Commerce Protocol gains only
  the experimental verification evidence for the three stores.

Compatibility against 1.7.0 (`scripts/check-protocol-compatibility.mjs`): no
breaking change, eleven dangerous ones (five enum values, six union members). An
exhaustive `switch` or `when` over these types in Swift or Kotlin stops
compiling until it handles the web and Windows cases. Every such site in this repository is
updated. `knowledge/internal/04-platform-packages.md` counts a new enum case as
a major change for the Swift and Kotlin libraries, so openiap-apple and
openiap-google take a major. The maintainer releases the Client Protocol as
2.0.0 through CI, starting on the alpha prerelease channel.

React Native's Nitro bridge carries store platforms only, so its
`NitroActiveSubscription` does not gain the `*Web` or `*Windows` fields
(`scripts/audit-purchase-payload-parity.mjs` skips them).

## Phases

| Phase | Work                                                           | Gate                                             | State                 |
| ----- | -------------------------------------------------------------- | ------------------------------------------------ | --------------------- |
| 0     | Client Protocol change: the `Web` and `Windows` platform types | Public Contract Design Gate, draft PR            | done in this branch   |
| 1     | Publish the hosted-checkout client and server as an alpha      | Phase 0 released; the release switches below     | builds and packs      |
| 2     | Framework SDKs, starting with the Tauri plugin                 | Phase 1                                          | not started           |
| 3     | Publish the Microsoft Store crate                              | A Store install and purchase verified on Windows | free add-ons verified |
| 4     | IAPKit verifies and grants a checkout with no app store        | IAPKit `/v1` review (`integrationId`)            | done in this branch   |

## Release stage

Start with an alpha: `@hyodotdev/openiap-web@0.0.1` on the npm `latest` tag,
so `npm install` needs no tag and the `0.0.x` version marks it as early. The
existing "A1. Release: Protocols and CLI" workflow publishes it through its
`exact` version input.

Since the first draft of this plan, these alpha blockers are closed in this
branch: the types come from the Client Protocol, the client contract is
written down, the server handles refunds and disputes behind an `authenticate`
hook and a ledger store interface, and a second provider (Paddle) sits behind
the same provider interface as Stripe.

It is still an alpha, not a beta, because:

- the Client Protocol change is not reviewed or released;
- no live payment has been taken: Stripe and Paddle ran in their sandboxes, and
  the Microsoft Store only with free add-ons;
- no framework SDK uses the package yet.

Beta needs all of these:

1. A Client Protocol release that contains the web types.
2. One framework integration (phase 2).
3. No change to [`CONTRACT.md`](CONTRACT.md) for one alpha release.

The Microsoft Store crate stays unpublished: the repository has no crates.io
release lane yet, so that needs its own design.

## Release switches

The package builds and packs today (`bun run build:package`; the tarball holds
`dist/`, `README.md`, and `package.json`). These steps publish it, and each
needs maintainer approval:

1. Release the Client Protocol with the web types first. Then replace the
   `workspace:*` dependency with that released range (`^2.0.0`): the release
   workflow publishes with npm, which does not rewrite `workspace:*`, and no
   published package in this repository has a workspace runtime dependency
   yet.
2. Remove `"private": true` from [`package.json`](package.json).
3. Add a `web` entry to `openiapNpmPackages` in
   [`scripts/release-branch-policy.mjs`](../../scripts/release-branch-policy.mjs)
   and to the package options of
   [`release-openiap.yml`](../../.github/workflows/release-openiap.yml).
4. Register the package's trusted publisher on npm.
5. Add the package's docs page. The release card for the Client Protocol
   change is written (`web-platform-types-2026-12-07`); the package gets its
   own when it is published.

## Open decisions

- The npm name: `@hyodotdev/openiap-web` covers web and direct desktop.
  Package names follow their folder
  ([naming conventions](../../knowledge/internal/01-naming-conventions.md)).
- Whether `microsoft`, `stripe`, and `paddle` should become `official`
  registry entries; that needs Commerce store facts and a capability column
  for each.
- Whether the desktop SDK is one Tauri plugin or per-framework packages.
