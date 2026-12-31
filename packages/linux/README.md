# Linux example app (experimental)

This private, unpublished package holds a Linux example app. It wraps the web
sample from [`packages/web`](../web) in a Tauri window, the way an app like
Martie ships its web build to Linux, and sells through hosted checkout in the
default browser. The page is the same one the browser gets; it is wrapped in a
WebView only so the example can reuse that page and its server. OpenIAP has
no Linux store adapter, so you distribute every build yourself, and it sells
through hosted checkout (Stripe or Paddle). To sell in your own app, read the
[Web and Linux Setup guide](https://openiap.dev/docs/setup/platform/web#linux).

Three separate things are named here:

- **Store**, who charges the buyer: `stripe` or `paddle`, behind hosted
  checkout.
- **Platform**, which purchase API the app calls: `web`, hosted checkout.
  It names the API, not the operating system, so a Linux app reports `web`.
- **Distribution**, how the build reaches the user: directly (a download or a
  package), since there is no store adapter.

| Path                                | What it is                                                                          |
| ----------------------------------- | ----------------------------------------------------------------------------------- |
| [`Example/`](Example)               | Tauri example app with the `channel`, `checkout_return_url`, `open_external` bridge |
| [`scripts/run-example.sh`](scripts) | Builds the example app, starts `stripe listen` and the web sample server, opens it  |

## What was verified, and how

Experimental. Ran on 2026-12-23 for this version:

| App and distribution                 | Status                            | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Example app, direct (Stripe, Paddle) | Ran (Stripe and Paddle sandboxes) | Ubuntu 24.04 under WSLg (WebKitGTK 2.52): `tauri-driver` pressed Purchase on the non-consumable, the app opened Stripe checkout with `xdg-open`, the 4242 payment returned to the app's loopback and the page showed it verified and finished, and a restarted app re-read it; a consumable was bought, finished, and stayed for sale; then the app subscribed to the monthly plan, upgraded to the yearly one, scheduled a downgrade, and renewed onto it in the window. Against Paddle the same steps passed up to the scheduled downgrade, then a second subscription was cancelled and reactivated; closing the checkout cancelled the attempt, and Manage Subscriptions opened the customer portal. Run by hand, not in CI |

## The example app

`channel` always returns `desktop-direct`. `open_external` opens hosted
checkout with `xdg-open`; `checkout_return_url` starts a one-shot loopback
whose hit emits `checkout-return` with `{ returnUrl, result }`, the URL it gave
out and how checkout ended; the page then re-queries the server, or asks it to
close the attempt the buyer left. That part, in
[`Example/src/hosted_checkout.rs`](Example/src/hosted_checkout.rs), is shared
with the [Windows example app](../win/Example).

The window loads `SERVER_URL` (default `http://localhost:8787`) with
`?account=APP_ACCOUNT`. Only `http://localhost:<port>` and
`http://127.0.0.1:<port>` are accepted; anything else exits with a message on
stderr. The app has no page of its own.

The bridge is open to the loaded page only:

- Tauri denies a command unless `build.rs` declares it and a capability
  grants it. At startup the app grants the permissions listed in
  [`capabilities/default.json`](Example/capabilities/default.json) (which
  itself grants nothing) to the exact `SERVER_URL` origin, so another
  localhost page gets nothing.
- The window cannot navigate away from that origin; checkout pages open in
  the default browser instead.
- `open_external` opens https pages on `checkout.stripe.com`,
  `billing.stripe.com`, `customer-portal.paddle.com`, and
  `sandbox-customer-portal.paddle.com`, and any page on the `SERVER_URL`
  origin, in either loopback spelling (`localhost` or `127.0.0.1`), or, when
  the app is started with it, the sample server's `PUBLIC_URL` origin (where
  the Paddle checkout page is served); it refuses anything else with
  `developer-error`. `OPENIAP_OPEN=print` prints the URL instead of opening
  it.
- `checkout_return_url` returns
  `http://127.0.0.1:<port>/return/<token>`, where `<token>` is 128 random bits
  (hex) drawn for that checkout, so an earlier checkout's URL cannot end a
  later one; the listener answers any other path with 404 and keeps waiting
  for up to 30 minutes, also when the purchase settles before the browser
  returns. `close_checkout_return` takes that URL and closes its
  listener when checkout fails to start or its status cannot be read.
- `iapkit_config` returns `OPENIAP_IAPKIT_API_KEY` and
  `OPENIAP_IAPKIT_BASE_URL` from the app's environment, as on Windows. When
  the key is unset, the page reads its IAPKit settings (Receipt verification)
  from the sample server's `/iapkit.json`, which serves `IAPKIT_API_KEY` (a
  publishable `openiap-kit_pk_` key) and `IAPKIT_BASE_URL` (a local IAPKit
  origin, for Local (IAPKit)) from `packages/web/.env.local`. The page refuses
  a secret `openiap-kit_sk_` key from either source and says so.

## Run it

Needs WebKitGTK 4.1 (`libwebkit2gtk-4.1-dev` and the other
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)), Rust,
Node 22.18+, `curl`, the [Stripe CLI](https://docs.stripe.com/stripe-cli), and
`packages/web/.env.local` (see [`packages/web`](../web/README.md#1-stripe-sandbox)).
The script uses the `PORT` in that file (default 8787) and stops with an error
when the port is in use. It runs `stripe listen` for the project
`STRIPE_PROJECT_NAME` (default `openiap-poc`) and stops when that is not ready
within 30 seconds. While it runs, the `stripe listen` log in
`Example/target/logs` (gitignored) holds the CLI's sandbox webhook signing
secret; the script masks it when it stops.

Run `bun install` at the repository root once: the sample server it starts
imports `typescript`.

```sh
bun run example   # or VS Code "🐧 Linux: Example"; close the window to stop
```

Under WSLg the script sets `WEBKIT_DISABLE_DMABUF_RENDERER=1`, without which
the window stays blank. WebKitGTK has no CDP port, so the app is driven over
WebDriver with [`tauri-driver`](https://v2.tauri.app/develop/tests/webdriver/)
and `WebKitWebDriver` (`webkit2gtk-driver`); synthetic X input does not reach
the page under WSLg.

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
