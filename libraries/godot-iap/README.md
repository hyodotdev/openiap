# godot-iap

<div align="center">
  <img src="https://github.com/user-attachments/assets/cc7f363a-43a9-470c-bde7-2f63985a9f46" width="200" alt="godot-iap logo" />

[![CI](https://img.shields.io/github/actions/workflow/status/hyodotdev/openiap/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/hyodotdev/openiap/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/hyodotdev/openiap?style=flat-square)](https://github.com/hyodotdev/openiap/releases)
[![Godot 4.3+](https://img.shields.io/badge/Godot-4.3+-blue?style=flat-square&logo=godot-engine)](https://godotengine.org)
[![OpenIAP](https://img.shields.io/badge/OpenIAP-Compliant-green?style=flat-square)](https://openiap.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](https://opensource.org/licenses/MIT)

A comprehensive in-app purchase plugin for Godot 4.x that conforms to the <a href="https://openiap.dev">OpenIAP Client Protocol</a>

Requires Godot 4.3+, iOS 17+ for the Swift GDExtension, or Android API 24+.

<a href="https://openiap.dev"><img src="https://raw.githubusercontent.com/hyodotdev/openiap/main/logo.webp" alt="OpenIAP" height="40" /></a>

</div>

## About

This is an In-App Purchase plugin for Godot Engine, built following the [OpenIAP Client Protocol](https://openiap.dev). This project has been inspired by [expo-iap](https://github.com/hyodotdev/openiap/tree/main/libraries/expo-iap), [flutter_inapp_purchase](https://github.com/hyodotdev/openiap/tree/main/libraries/flutter_inapp_purchase), [kmp-iap](https://github.com/hyodotdev/openiap/tree/main/libraries/kmp-iap), and [react-native-iap](https://github.com/hyodotdev/openiap/tree/main/libraries/react-native-iap).

We are trying to share the same experience of in-app purchase in Godot Engine as in other cross-platform frameworks. Native code is powered by [openiap-apple](https://github.com/hyodotdev/openiap/tree/main/packages/apple) and [openiap-google](https://github.com/hyodotdev/openiap/tree/main/packages/google) modules.

We will keep working on it as time goes by just like we did in other IAP libraries.

## Documentation

Visit the [documentation site](https://openiap.dev/docs/setup/framework/godot) for [installation guides](https://openiap.dev/docs/setup/framework/godot), [API reference](https://openiap.dev/docs/apis), and [examples](https://openiap.dev/docs/example).

## Installation

1. Download `godot-iap-{version}.zip` from [GitHub Releases](https://github.com/hyodotdev/openiap/releases)
2. Extract and copy `addons/godot-iap/` to your project's `addons/` folder
3. Enable the plugin in **Project → Project Settings → Plugins**

Enabling the plugin adds the `GodotIapPlugin` autoload. Connect purchase
signals on one wrapper only, either that autoload or your own
`GodotIapWrapper` node: every wrapper re-emits each store event, so listening
on two would finish a purchase twice.

Android exports require **AGP 8.6.0+**, **Gradle 8.7+**, **Android SDK 35+**, and **JDK 17**.
The stock templates of Godot 4.5 and later already meet this. godot-iap 4.7.2
and earlier need AGP 8.9.1+, Gradle 8.11.1+ and Android SDK 36+.
Enable **Use Gradle Build** and install the Android build template; Godot 4.8
and later install it during the export.
Update any older Gradle wrapper before exporting; Godot 4.3's
stock template needs this step. With a compatible wrapper, the addon raises
AGP and compile SDK to these minimums during export, preserving newer versions
and your target SDK. Newer AGP versions require their corresponding Gradle
version; the export error names the required wrapper version. Do not force
older AndroidX libraries to bypass this requirement.

On iOS, `restore_purchases()` can show an App Store sign-in sheet. Cancelling
returns a `RestoreResult` extending `Types.VoidResult`, with `success = false`,
`code = "user-cancelled"`, and `error`. It also emits one `purchase_error`
with the same code and message. Use the result or signal to distinguish
cancellation from a store failure.

> [!IMPORTANT]
> For iOS exports, set `application/min_ios_version` to `17.0` or later. The
> bundled `GodotIap.framework` and `SwiftGodotRuntime.framework` inherit the
> SwiftGodot iOS 17 minimum; a lower export preset does not back-deploy them and
> can terminate the app before startup.

Native Apple API availability is fixed when `GodotIap.framework` is compiled.
Release artifacts use Xcode 27, which Apple now accepts for
[App Store submissions](https://developer.apple.com/news/?id=k1mtkt1k).
CI verifies the exact SDK and stable linker versions and rejects coverage
instrumentation. Build custom device frameworks with `make ios` so both
frameworks use the same toolchain and record its actual SDK.

Release zips are intended for iOS export and Android. If you use a release or
custom build that includes `addons/godot-iap/bin/macos`, and Godot says
`GodotIap.framework` is damaged on macOS, clear quarantine and repair the local
ad-hoc signature from your Godot project root:

```bash
xattr -dr com.apple.quarantine addons/godot-iap
codesign --force --deep --sign - --timestamp=none addons/godot-iap/bin/macos/SwiftGodotRuntime.framework
codesign --force --deep --sign - --timestamp=none addons/godot-iap/bin/macos/GodotIap.framework
```

The checked-in macOS runtime frameworks are Apple Silicon (`arm64`) only. Custom
source builds can override `MACOS_ARCHS`; `make macos` requests
`arm64 x86_64` by default, and generated metadata should only include
architectures that the framework binaries actually contain. The default release
zip does not include macOS runtime frameworks.

See the [Installation Guide](https://openiap.dev/docs/setup/framework/godot) for more details.

## Using with AI Assistants

godot-iap provides AI-friendly documentation for Cursor, GitHub Copilot, Claude, and ChatGPT.

**[AI Assistants Guide](https://openiap.dev/docs/guides/ai-assistants)**

Quick links:

- [llms.txt](https://openiap.dev/llms.txt) - Quick reference
- [llms-full.txt](https://openiap.dev/llms-full.txt) - Full API reference

## Quick Start

See the [Quick Start Guide](https://openiap.dev/docs/setup/framework/godot) for complete code examples and setup instructions.

### Example purchase verification

Copy `Example/iapkit.cfg.example` to `Example/iapkit.cfg` (untracked) and fill in:

| Key                  | Purpose                                                |
| -------------------- | ------------------------------------------------------ |
| `api_key`            | `openiap-kit_pk_` publishable key, never an `sk_` key. |
| `base_url`           | Origin of a local IAPKit server; empty uses the host.  |
| `amazon_rvs_sandbox` | `true` for Amazon App Tester receipts.                 |

Every export carries `iapkit.cfg`, release exports included: keep an `sk_` key
out of it, and clear `base_url` before exporting a build that should use the
hosted IAPKit.

`base_url` is an origin, not the verify path. For **Local (IAPKit)** the key and
the local server must target the same Convex deployment. An Android device on
USB reaches the host through
`adb -s "$ANDROID_SERIAL" reverse --no-rebind tcp:3100 tcp:3100` and
`http://127.0.0.1:3100`; a physical iPhone needs the Mac's LAN address, which
the iOS export permits in every configuration. Android debug exports permit
cleartext to `127.0.0.1`, `localhost`, and `10.0.2.2`. Release exports keep the
platform default. The published addon includes both AAR variants and selects
one for the export mode.

An export preset carrying a store value the addon does not recognise logs an
error and falls back to Play, rather than failing the export as the Gradle and
MAUI builds do; the export UI only offers valid values, so this is reachable by
hand-editing the preset.

The example runs every purchase through one purchase flow
(`GodotIapPlugin.create_purchase_flow`), whose confirm callback uses the method
chosen from the store panel's picker:

1. **None (Skip)** — skip verification.
2. **Local (Device)** — `confirm_on_device_ios`: accept an App Store purchase StoreKit verified, unfinished or, for a restore, in its history.
3. **Local (IAPKit)** — IAPKit routed to `base_url`.
4. **IAPKit (Server)** — hosted IAPKit; the local URL is deliberately omitted.

With both values configured, the example defaults to **Local (IAPKit)**. With
only the key, it defaults to **IAPKit (Server)**; without a key, it defaults to
**None (Skip)**. A purchase that fails verification is left unfinished, so the
store redelivers it instead of the app granting an unverified entitlement.
Select the same method again, or use Restore Purchases, to retry unfinished
receipts. Opening or dismissing the picker leaves the selected method unchanged.
The status keeps the verification result visible while subscription ownership refreshes.

## Powered by OpenIAP

<a href="https://openiap.dev"><img src="https://raw.githubusercontent.com/hyodotdev/openiap/main/logo.webp" alt="OpenIAP" height="50" /></a>

godot-iap conforms to the **[OpenIAP Client Protocol](https://openiap.dev)** — an open, vendor-neutral interoperability standard for in-app purchases. OpenIAP provides:

- **Shared specification** — Common types, error codes, and purchase flows across all platforms
- **Generated type-safe bindings** — Swift, Kotlin, Dart, and GDScript from a single GraphQL schema
- **Platform implementations** — [openiap-apple](https://github.com/hyodotdev/openiap/tree/main/packages/apple) (StoreKit 2) and [openiap-google](https://github.com/hyodotdev/openiap/tree/main/packages/google) (Play Billing 9.1.0)
- **Verification profiles** — Standardized receipt validation and purchase verification patterns

Other libraries built on OpenIAP: [react-native-iap](https://github.com/hyodotdev/openiap/tree/main/libraries/react-native-iap) · [expo-iap](https://github.com/hyodotdev/openiap/tree/main/libraries/expo-iap) · [flutter_inapp_purchase](https://github.com/hyodotdev/openiap/tree/main/libraries/flutter_inapp_purchase) · [kmp-iap](https://github.com/hyodotdev/openiap/tree/main/libraries/kmp-iap)

**[Learn more about the OpenIAP standard →](https://openiap.dev/docs/foundation/about)**

## Community

For bug reports, please [open an issue](https://github.com/hyodotdev/openiap/issues).

<!-- community:start -->
<!-- Generated by scripts/sync-sponsors.mjs from packages/docs/community-touchpoints.json. -->

## Built something with godot-iap?

List your app on the [OpenIAP showcase](https://openiap.dev/showcase).

Questions and feedback go to [Discussions](https://github.com/hyodotdev/openiap/discussions).

If godot-iap saves you time, a ⭐ on [hyodotdev/openiap](https://github.com/hyodotdev/openiap) helps.

<!-- community:end -->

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

## License

MIT License - see the repository [LICENSE](../../LICENSE) file for details.
