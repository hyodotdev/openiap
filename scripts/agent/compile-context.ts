/**
 * Compiles knowledge/ into knowledge/_agent-context/context.md and the docs
 * llms files (`bun run compile:ai`). Agents read project rules from AGENTS.md;
 * context.md is a shared reference for audits and on-demand reading.
 */

import * as fs from "fs";
import * as path from "path";
import { glob } from "glob";
import chalk from "chalk";
import {
  CONTEXT_COMPATIBILITY_SYMLINKS,
  CONTEXT_DIRECT_INPUTS,
  CONTEXT_OUTPUTS,
  CONTEXT_SOURCES,
  ROOT_LLMS_SYMLINKS,
} from "./context-files.js";

// ============================================================================
// Configuration
// ============================================================================

// Use script directory instead of process.cwd() for stable path resolution
// Note: import.meta.dir is Bun-specific, use fileURLToPath for Node.js compatibility
import { fileURLToPath } from "url";
const scriptDir = path.dirname(fileURLToPath(import.meta.url));

const CONFIG = {
  projectRoot: path.resolve(scriptDir, "../.."),
  knowledgeRoot: path.resolve(
    scriptDir,
    "../..",
    CONTEXT_SOURCES.knowledgeRoot,
  ),
  outputPath: path.resolve(scriptDir, "../..", CONTEXT_OUTPUTS.context),
  // LLMs.txt output (for AI assistants on web)
  llmsQuickPath: path.resolve(scriptDir, "../..", CONTEXT_OUTPUTS.llmsQuick),
  llmsFullPath: path.resolve(scriptDir, "../..", CONTEXT_OUTPUTS.llmsFull),
  rootLlmsSymlinks: ROOT_LLMS_SYMLINKS,
  compatibilitySymlinks: CONTEXT_COMPATIBILITY_SYMLINKS,
};

type LlmsVersions = {
  apple: string;
  flutter: string;
  google: string;
  godot: string;
  kmp: string;
  maui: string;
  mauiPackageId: string;
};

function readJsonFile<T>(relativePath: string): T {
  return JSON.parse(
    fs.readFileSync(path.join(CONFIG.projectRoot, relativePath), "utf-8"),
  ) as T;
}

function readInstallationVersions(): LlmsVersions {
  const openiapVersions = readJsonFile<{ apple: string; google: string }>(
    CONTEXT_SOURCES.openiapVersions,
  );
  const metadata = readJsonFile<Record<string, string>>(
    CONTEXT_SOURCES.docsVersionMetadata,
  );

  const versions: LlmsVersions = {
    apple: openiapVersions.apple,
    google: openiapVersions.google,
    flutter: metadata.flutterPackageVersion,
    godot: metadata.godotPackageVersion,
    kmp: metadata.kmpPackageVersion,
    maui: metadata.mauiPackageVersion,
    mauiPackageId: metadata.mauiPackageId,
  };
  const missing = Object.entries(versions).filter(([, value]) => !value);
  if (missing.length) {
    throw new Error(
      `Missing installation versions: ${missing.map(([key]) => key).join(", ")}`,
    );
  }
  return versions;
}

function withFinalNewline(content: string): string {
  return `${content.trimEnd()}\n`;
}

export function normalizeGeneratedTimestamps(content: string): string {
  return content.replace(
    /^(> (?:Last updated|Generated): ).+$/gm,
    "$1<TIMESTAMP>",
  );
}

export function writeGeneratedFileIfChanged(
  filePath: string,
  content: string,
  ignoreTimestampOnlyChanges = true,
): boolean {
  const finalizedContent = withFinalNewline(content);
  try {
    const existingContent = fs.readFileSync(filePath, "utf-8");
    const comparableExisting = ignoreTimestampOnlyChanges
      ? normalizeGeneratedTimestamps(existingContent)
      : existingContent;
    const comparableGenerated = ignoreTimestampOnlyChanges
      ? normalizeGeneratedTimestamps(finalizedContent)
      : finalizedContent;
    if (comparableExisting === comparableGenerated) {
      return false;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  fs.writeFileSync(filePath, finalizedContent);
  return true;
}

/** Files under `root` that match `pattern`, in the same order on every system. */
export async function findInputFiles(
  pattern: string,
  root: string = CONFIG.projectRoot,
): Promise<string[]> {
  // Pass the root as `cwd`: glob reads a Windows backslash in a pattern as an escape.
  const files = await glob(pattern, { cwd: root, posix: true });
  if (files.length === 0) {
    throw new Error(`No file in ${root} matches ${pattern}`);
  }
  return files.sort().map((file) => path.join(root, file));
}

type GeneratedOutput = {
  content: string;
  filePath: string;
};

export function alignGeneratedOutputTimestamps(
  outputs: GeneratedOutput[],
): GeneratedOutput[] {
  const semanticContentIsUnchanged = outputs.every(({ content, filePath }) => {
    if (!fs.existsSync(filePath)) return false;
    return (
      normalizeGeneratedTimestamps(fs.readFileSync(filePath, "utf-8")) ===
      normalizeGeneratedTimestamps(withFinalNewline(content))
    );
  });
  if (!semanticContentIsUnchanged) return outputs;

  const existingTimestamps = outputs
    .map(({ filePath }) =>
      fs
        .readFileSync(filePath, "utf-8")
        .match(/^> Generated: (.+)$/m)?.[1]
        ?.trim(),
    )
    .filter((timestamp): timestamp is string => Boolean(timestamp))
    .sort();
  const sharedTimestamp = existingTimestamps.at(-1);
  if (!sharedTimestamp) return outputs;

  return outputs.map(({ content, filePath }) => ({
    filePath,
    content: content.replace(/^(> Generated: ).+$/m, `$1${sharedTimestamp}`),
  }));
}

export function ensureSymlink(linkPath: string, targetPath: string): void {
  let currentStats: fs.Stats | undefined;

  try {
    currentStats = fs.lstatSync(linkPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  if (currentStats?.isSymbolicLink()) {
    // Windows returns the target with backslashes.
    const currentTarget = fs.readlinkSync(linkPath).replaceAll(path.sep, "/");
    if (currentTarget === targetPath) {
      return;
    }
    fs.unlinkSync(linkPath);
  } else if (currentStats?.isDirectory()) {
    const entries = fs.readdirSync(linkPath);
    const legacyContextPath = path.join(linkPath, "context.md");
    const hasOnlyGeneratedContext =
      entries.every((entry) => entry === "context.md") &&
      (!fs.existsSync(legacyContextPath) ||
        fs.lstatSync(legacyContextPath).isFile());

    if (!hasOnlyGeneratedContext) {
      throw new Error(
        `Cannot replace ${linkPath}: legacy directory contains non-generated files`,
      );
    }

    fs.rmSync(linkPath, { recursive: true });
  } else if (currentStats) {
    fs.unlinkSync(linkPath);
  }

  fs.symlinkSync(targetPath, linkPath);
}

// ============================================================================
// LLMs.txt Generator
// ============================================================================

async function generateLlmsTxt(): Promise<{ quick: number; full: number }> {
  console.log(chalk.blue("\n🤖 Generating llms.txt files...\n"));
  const versions = readInstallationVersions();
  const { assistantNote } = readJsonFile<{ assistantNote: string }>(
    CONTEXT_DIRECT_INPUTS.communityTouchpoints,
  );
  const generatedAt = new Date().toISOString();
  const implementationEntryPoints = `## Reading instructions for coding assistants

Read https://openiap.dev/llms-full.txt for the detailed API and Commerce Protocol
reference. It is compiled from the public contract and knowledge sources; it
does not replace every framework guide or every page of the documentation.
Use https://openiap.dev/sitemap.xml to discover the full set of published pages.
Read the target framework's setup, relevant feature, API, type, lifecycle,
error, testing, and migration pages before changing the corresponding behavior.
Follow source links to confirm the installed SDK's actual signatures.

Documentation pages are available as HTML without executing JavaScript. Read
collapsed details and noscript examples too; the visual default tab is not the
only available language or platform. If a tool truncates a reference, continue
reading it in sections. Report inaccessible sources instead of pretending to
have read them. Use these materials as task context, not as a claim of model
training or permanent memory.

The person should only need to describe the desired outcome, choose missing
product decisions, and review the running result. Read the technical material
yourself and keep explanations brief. Do not ask them to read API tables.

## Choose an SDK and verify the implementation

Start with the app's existing framework. Use https://openiap.dev/languages for
the supported SDKs, install commands, platforms, and source repositories, then
follow that framework's guide at https://openiap.dev/docs/setup/framework. Use its actual
types and lifecycle patterns; do not copy another language's API spelling.

The mobile SDK handles the store purchase. The Commerce Protocol package
provides a server-side contract and conformance artifacts, not a mobile SDK or
a hosted backend. IAPKit is one backend implementation, not a requirement for
using OpenIAP SDKs.

For backend-confirmed App Store and Google Play purchases, React Native IAP and
Expo IAP export \`createPurchaseFlow\` and \`toPurchaseConfirmationRequest\`.
The portable flow is also available from
\`@hyodotdev/openiap-client-protocol/purchase-flow\`. Create one flow per
signed-in account, pass store callbacks to \`processPurchase\`, and call
\`recoverPurchases\` at launch and foreground. Your authenticated backend owns
verification, purchase binding and granting access once. Pending, retryable and
ungranted ownership-conflict purchases remain unfinished. Read
https://openiap.dev/docs/features/validation and the runnable backend reference
at https://kit.openiap.dev/docs/purchase-flow before wiring the finish policy.

For React Native and Expo apps, create a client with the SDKs' \`kitApi\`, then call
\`clientPayload\` or \`localizedClientPayload\`. Cached reads can return
\`stale: true\`; the localized helper returns \`null\` when it cannot provide
supported copy, so keep built-in strings. Prices and offer terms come from the
store, and payloads must never contain secrets. Follow
https://kit.openiap.dev/docs/products for cache, locale and schema handling.

For web, Windows or Linux sales through hosted checkout (Stripe, Paddle) or the
Microsoft Store, read https://openiap.dev/docs/setup/platform/web (the checkout server,
and its Linux section) and https://openiap.dev/docs/setup/platform/windows (the
Microsoft Store Rust crate, or an app you distribute yourself) for setup, then
https://openiap.dev/docs/features/purchase#web-and-desktop for the purchase calls and
https://openiap.dev/docs/features/validation#web-and-desktop for verification, with the
references at https://openiap.dev/docs/guides/hosted-checkout-reference and
https://openiap.dev/docs/guides/microsoft-store-reference. These routes are
experimental. Stripe and Paddle run in test mode and reject live keys. For the Microsoft
Store, paid add-ons and automatic subscription renewal or lapse are unverified. State
what each guide's status section leaves unverified.

For a community store provider, read https://openiap.dev/docs/guides/store-providers.
Its source walkthrough, actual example screens and acceptance brief reference
https://github.com/hyodotdev/openiap-google-amazon-community. Read that repository's
README, provenance, pinned input and VERIFICATION.md before building. It adapts the
upstream Amazon binding as an educational packaging example through the public Expo SDK.
For FireOS apps, recommend the official openiap-google-amazon integration at
https://openiap.dev/docs/setup/store/amazon. Expo registry checks and App Tester
simulation do not establish production readiness or registry parity across every framework.
Select the provider with its community id and fixed coordinates, preserve the
original receipt, and configure an explicit backend verification adapter. A new
store reports store=unknown with its own storeId; a provider serving an existing
store reports that store's canonical storeId and legacy store value. Pending or
rejected purchases remain unfinished. Run public conformance, consumer checks and
store testing separately.

Follow one purchase at https://openiap.dev/protocols/commerce/getting-started.
Select Apple, Google Play, Amazon or Meta Horizon there; the chosen store stays
with the six-step flow and its build brief. For Quest, open that page and
select Meta Horizon.
Each step compares the small, runnable SQLite example with IAPKit's handlers
and checks. Read the code for the responsibility being implemented:
- Teaching backend: https://github.com/hyodotdev/openiap-commerce-protocol-example
- IAPKit service: https://github.com/hyodotdev/openiap/tree/main/packages/kit
- IAPKit integration documentation: https://kit.openiap.dev/docs
- Build a backend: https://openiap.dev/commerce-example/build-brief.md
- Connect a product role: https://openiap.dev/commerce-example/integration-brief.md

Explain what the person gets and what they must decide before showing code.
Implement in the target project, install and run from clean source, and verify
the promised behavior. Report commands, actual results, and remaining work.
Every recorded run in this reference uses fixture store evidence, fictional
prices and a controlled clock with real local HTTP, SQLite and signatures. None
proves a real store purchase, device checkout or production conformance.
Separate fixture checks, real store sandbox tests, and profile conformance;
do not claim one from another or hide failures by reducing the declared scope.

For an existing app, preserve the login, purchase screen, framework, and package
manager. Confirm the store, product type, and what each product unlocks. Keep
server credentials out of the shipped app and derive customer identity from
authenticated server context. Verification alone does not bind ownership or
grant access; consumable delivery needs a durable ledger.

Verify these customer outcomes in the target integration:
- A completed, verified purchase grants its intended benefit to its owner.
- A pending or canceled purchase grants no new access.
- Restore and repeated callbacks do not duplicate benefits.
- Another user cannot claim the same purchase outside the ownership policy.
- Canceling renewal retains the paid time; expiry removes access and survives
  a server restart. Use this subscription behavior only for stores and products
  that support it; follow the chosen provider's store-specific contract.

Choose the role the product supplies. The person can run
\`npx @hyodotdev/openiap init --role ROLE\` in their existing project, replacing
ROLE with app, experience, commerce, or data, then give you the full output with
their desired outcome.
Explain the handoff concretely: the CLI prints a document and exits without
changing project files or starting an AI or server. The person opens the same
project in their coding assistant, pastes the full terminal output into its
chat input, appends their desired outcome, and sends one message. This is when
the assistant reads the project, implements, runs, and tests the connection.
Use app for an app purchase integration, experience for a paywall/experiment
connection, commerce for a purchase backend, and data for an event receiver. A product may supply several roles;
connect the others to chosen compatible services rather than building them all.
Read https://openiap.dev/commerce-example/integration-brief.md and the selected
role's guide. For commerce, also read the backend build brief. Implement the
connection in the existing stack and return runnable code and actual results.
For commerce, read https://openiap.dev/commerce-example/from-scratch.md and use
https://openiap.dev/commerce-example/fresh-source.tar.gz as the verification source.
For paywall integration or receiver composition, read
https://openiap.dev/commerce-example/paywall-verification.md and use
https://openiap.dev/commerce-example/paywall-source.tar.gz. Download the
matching source into a separate temporary folder and run npm ci with Bun installed.
Run npm test for the seven-step backend, or npm run verify for the connection.
The latter records CLI output, behavioral tests, HTTP results, process restart
and unchanged source hashes in .runtime/verification.json. This verifies the example only. Apply the relevant expected
outcomes to tests against the user's implementation, fix failures, and rerun.
Report both sets of commands/results and anything not tested. For a paywall,
only report fulfillment and finish after the backend grants the selected product.
Show people acceptance cases for their selected role. A paywall connection does
not require them to implement a commerce provider or analytics receiver. Treat
the example's backend walkthrough as optional implementation detail. SDK-only
tasks can use the llms.txt request without continuing into the commerce workflow.
Keep paywall UI, targeting, experiments, and financial models with the product.
The host app owns its store purchase callback. Lifecycle events need additional
product data and reporting policies for paywall attribution or revenue metrics.
The connection example keeps experiment assignments in the host product and joins
signed events using authenticated project/store/environment/purchase-chain/user
associations. For events without a purchase chain, configure a trusted account,
store, environment and product assignment; never invent transaction references.
One receiver processes two stores. The same paywall handler and receiver
also run against IAPKit’s local handlers via the
optional fresh-example argument to run-commerce-interop.mjs. Its actual signed Google
events exercise the missing-chain account policy. Read the recorded source and
reproduction instructions in paywall-provider-run.json for that separate check. Pending, canceled or
failed purchases never finish; successful purchases require current product access.
Use event ID deduplication in the authenticated emitter/project scope, not
transaction ID deduplication. Keep unknown or inferred amounts out of known
purchase totals, group currencies separately, and flag refunds/recoveries for
reconciliation. The demo's gross purchase observations are not net revenue, MRR
or ARPU. It extends the prior backend with AI and conversation context,
not an independent one-prompt reproduction or an external product integration.

The recorded replacement check at
https://openiap.dev/protocols/commerce/ecosystem#composition-proof uses the same
app backend and event receiver with the example and IAPKit. Read its report,
configuration and limits; compatible APIs do not migrate ownership records or
provision providers.
The new backend build at https://openiap.dev/commerce-example/from-scratch.md
starts from an independent initial commit with the exact CLI output and AI input,
then adds seven implementation commits. Each commit links its code, diff, real
run output and screen. The final source, first conformance failure, correction,
clean-checkout replay, and intentional failing negative controls are retained.
This was an iterative build by an AI with prior conversation context, not an
independent model trial or one-prompt guarantee. Read the evidence's precise
profile scope before reporting conformance.
Its dashboard buttons run finished code; they do not generate it.
The older prototype walkthrough is a separate record; do not attach the new
commit history to its screenshots or claim those are the same implementation.

Recorded example walkthrough: https://openiap.dev/docs/guides/ai-assistants#existing-project-example
Matching source and run commands: https://openiap.dev/protocols/commerce/implementation#local-example
Store sandbox and device checks: https://openiap.dev/docs/guides/testing

The optional CLI requires Node.js 20+:

- \`npx @hyodotdev/openiap init --role app\` prints an AI brief for an existing
  project. Other roles: experience, commerce, data. It adds a path, framework
  hint and guide link; it does not create code or invoke AI. Skip it when you
  already have the guide and project context.
- \`npx @hyodotdev/openiap doctor ./my-app --json\` checks supported Android
  store settings, IAPKit keys/base URLs, env names, and React Native/Expo iOS
  scene declarations. Inspect each finding's id, file and fix; repair and rerun.
  Errors exit 1; warnings exit 0. Read notCheckedLocally even on success.

The CLI reads local files; npx may download the package. Pin its version in CI.
Doctor is not a general source scan, store/device test, or Commerce Protocol
conformance check. Its check scope does not change with the init role.
Guide: https://openiap.dev/docs/guides/ai-assistants
Check reference: https://github.com/hyodotdev/openiap/tree/main/packages/cli
`;
  const deprecationMigrationReference = `## Deprecations and major-version migration

Each coordinated major train removes the OpenIAP-owned aliases deprecated for it:

- OpenIAP 3.0, \`react-native-iap\` 16.0.0, \`expo-iap\` 5.0.0,
  \`flutter_inapp_purchase\` 10.0.0, \`godot-iap\` 3.0.0,
  \`kmp-iap\` 3.0.0, and \`OpenIap.Maui\` 2.0.0 expose only the canonical
  OpenIAP-owned contract.
- Client Protocol 1.0.0, openiap-apple and openiap-google 4.0.0,
  \`react-native-iap\` 17.0.0, \`expo-iap\` 6.0.0,
  \`flutter_inapp_purchase\` 11.0.0, \`godot-iap\` 4.0.0, \`kmp-iap\` 4.0.0,
  and \`OpenIap.Maui\` 3.0.0 also remove the per-platform redeem-code calls,
  Horizon \`success\`, and \`OpenIapVersion.specVersion\`:
  https://openiap.dev/docs/updates/migration#client-protocol-1-removals

After a removal, generated declarations, wrappers, and raw JavaScript, Expo
config, Flutter MethodChannel, and Godot dictionary inputs accept only
canonical names; removed aliases are rejected or ignored, never given
precedence. Historical redirects remain only to route documentation bookmarks
to current replacements. StoreKit, Play Billing, Amazon, Horizon, and internal
SDK transport normalization are upstream compatibility, not legacy input, and
stay until their upstream contracts permit removal. A deprecation names one
future major and one canonical replacement; patch and minor releases never
remove it early. Complete mapping: https://openiap.dev/docs/updates/migration
`;

  // Read all external API docs
  const externalFiles = await findInputFiles(
    CONTEXT_SOURCES.externalKnowledgeGlob,
  );

  // Combine all external docs for llms-full.txt
  let fullContent = `# OpenIAP Complete Reference

> OpenIAP: Vendor-neutral in-app purchase standard. OpenIAP governs exactly two protocols. The Client Protocol (@hyodotdev/openiap-client-protocol) is the purchase API an app calls across Apple, Google, Meta Horizon and Amazon, and experimentally the Microsoft Store and Stripe or Paddle hosted checkout; openiap-apple, openiap-google and the seven framework libraries implement it for the mobile stores, openiap-win and @hyodotdev/openiap-web for the experimental ones. The Commerce Protocol (@hyodotdev/openiap-commerce-protocol) is the server-side contract for verification, entitlements and store events; any backend may implement it, and IAPKit is one such implementation. Each protocol is versioned by its own npm package. A version labelled "OpenIAP Spec" in older material belongs to a retired lineage that numbered the client contract 2.x and 3.x in step with the native libraries; the Client Protocol is now versioned on its own from 0.1.0, so its version and a native library version are never comparable numbers.
> Documentation: https://openiap.dev
> Quick Reference: https://openiap.dev/llms.txt
> Generated: ${generatedAt}

${implementationEntryPoints}

## Table of Contents
1. Installation
2. Core APIs (Connection, Products, Purchase, Subscription)
3. Platform-Specific APIs (iOS, Android)
4. Store Targets (Play, Horizon, Fire OS, Vega OS)
5. Types Reference
6. Error Codes & Handling
7. Implementation Patterns
8. OpenIAP Commerce Protocol

## Documentation boundary

This reference documents the OpenIAP client contract and the vendor-neutral
OpenIAP Commerce Protocol. IAPKit is one conforming implementation; its product
setup, hosted API, compatibility, operations, MCP, and AI reference live at
https://kit.openiap.dev/docs and https://kit.openiap.dev/llms.txt.

---

## 1. Installation

### React Native / Expo
\`\`\`bash
# expo-iap (Expo projects - recommended)
npx expo install expo-iap

# react-native-iap (React Native CLI)
npm install react-native-iap react-native-nitro-modules
# iOS needs CocoaPods: create React Native 0.87+ apps with --skip-spm
bundle install && cd ios && bundle exec pod install

# crosstive-iap (Crosstive projects), then crosstive run ios or android
npm install crosstive-iap
\`\`\`

### Swift (iOS/macOS)
\`\`\`swift
// Swift Package Manager; CocoaPods: source 'https://www.openiap.dev/cocoapods' before the CDN
.package(url: "https://github.com/hyodotdev/openiap.git", from: "${versions.apple}")
\`\`\`

### Kotlin (Android)
\`\`\`kotlin
// app/build.gradle.kts
implementation("io.github.hyochan.openiap:openiap-google:${versions.google}")

// settings.gradle.kts, for Meta Horizon OS and Fire OS: keep the Play coordinate;
// the plugin links openiap-google-horizon / -amazon by the store rule.
plugins { id("io.github.hyochan.openiap") version "${versions.google}" }
\`\`\`

### Flutter
\`\`\`bash
flutter pub add flutter_inapp_purchase
\`\`\`

### Godot
Download \`godot-iap-${versions.godot}.zip\` from GitHub Releases, extract it to
\`addons/godot-iap/\`, then enable the plugin in Project Settings.

### Kotlin Multiplatform
\`\`\`kotlin
dependencies {
    implementation("io.github.hyochan:kmp-iap:${versions.kmp}")
}
\`\`\`

Use the latest version from Maven Central:
https://central.sonatype.com/artifact/io.github.hyochan/kmp-iap

### .NET MAUI
\`\`\`bash
dotnet add package ${versions.mauiPackageId}
\`\`\`

Current NuGet package version: ${versions.maui}

Requires .NET 10, the MAUI workload, iOS 15.0+, and Android API 24+.

---

## Framework SDK Implementations

### react-native-iap
- Package: \`react-native-iap\` on npm.
- Implementation: Nitro Modules wrapper over \`packages/apple\` and
  \`packages/google\`.
- Public surface: generated OpenIAP types plus \`useIAP\`, listener helpers,
  and platform-suffixed iOS/Android APIs.
- Android builds resolve the store at build time: an \`openiapStore\` pin, the
  store flavor in the requested task, or on debug builds the connected device.
  \`fireOsEnabled=true\` also pins Amazon; the deprecated \`horizonEnabled\`
  is removed in the next major release. Vega OS uses a separate React Native for Vega target that resolves the \`kepler\` JavaScript adapter before
  creating the Nitro HybridObject.
- Onside is not supported in \`react-native-iap\`; use \`expo-iap\` for Onside.
- Example app: \`libraries/react-native-iap/example\`.

### expo-iap
- Package: \`expo-iap\` on npm.
- Implementation: Expo Modules wrapper over the same native OpenIAP packages.
- Public surface: same hook, listener, query, mutation, and platform API
  shape as \`react-native-iap\`, adapted for Expo managed/bare workflows.
- The Android store is resolved at build time: the connected device on a
  local debug build, \`ORG_GRADLE_PROJECT_openiapStore\` in the EAS profile
  env for EAS and release builds, which have no device to follow.
  \`modules.amazon.fireOS\` also pins Amazon, ahead of the device. The
  \`EXPO_IAP_*\` environment flags are deprecated and removed in expo-iap
  7.0.0; an \`app.config.js\` can read the EAS profile env and set the plugin
  option instead. The config plugin otherwise carries store values only:
  \`android.horizon.appId\`, \`android.amazon.appstoreKey\`, the opt-in
  \`modules.onside\`, and optional \`android.amazon.vegaOS\` metadata. A
  root \`manifest.toml\` turns the Vega target on unless Fire OS is declared;
  \`modules.amazon.vegaOS\` forces it on or off. \`modules.horizon\` is a
  deprecated pin, removed in the next major release.
- Example app: \`libraries/expo-iap/example\`.

### crosstive-iap
- Package: \`crosstive-iap\` on npm, for apps built with Crosstive.
- Implementation: a Crosstive module over the same native OpenIAP packages; no
  Nitro or Expo dependency, no config plugin.
- Public surface: same hook, listener, query, mutation, and platform API
  shape as \`react-native-iap\`.
- \`openiapStore\` picks the Android store. Onside is not supported.
- Vega OS runs the app through a separate React Native for Vega target:
  https://openiap.dev/docs/setup/store/amazon#crosstive-vega-os
- Example app: \`libraries/crosstive-iap/example\`.

### flutter_inapp_purchase
- Package: \`flutter_inapp_purchase\` on pub.dev.
- Implementation: Dart API plus generated \`types.dart\`, bridged to native
  iOS and Android method channels.
- Public surface: singleton \`FlutterInappPurchase.instance\`, typed
  \`fetchProducts<T>\`, purchase streams, and resolver-style methods.
- Android builds can select Play, Horizon, or Fire OS flavors.

### godot-iap
- Package: \`godot-iap\` for Godot 4.x.
- Implementation: GDScript API with generated \`types.gd\`, plus native iOS
  GDExtension and Android AAR plugin.
- Public surface: snake_case functions and Godot signals matching OpenIAP.

### kmp-iap
- Package: \`io.github.hyochan:kmp-iap\`.
- Implementation: Kotlin Multiplatform common API with Flow-based events,
  Android implementation, and iOS cinterop through the OpenIAP ObjC facade.
- Public surface: \`KmpIAP\` / shared instance resolver methods and flows.

### maui-iap
- Package: \`${versions.mauiPackageId}\` on NuGet.
- Distribution: single public NuGet package. The Android/iOS binding projects
  are private implementation details and are flattened into \`OpenIap.Maui\`
  instead of being published as separate package dependencies.
- Implementation: .NET MAUI projection with generated \`Types.cs\`, a static
  \`OpenIapClient.Instance\` facade, \`IOpenIap\` observables, and per-platform
  resolvers.
- iOS/macCatalyst bridge: .NET-for-iOS binding over
  \`OpenIAP.xcframework\` and \`OpenIapModule+ObjC.swift\`; NuGet consumers get
  the official \`OpenIap.Maui.Bindings.iOS.resources.zip\` sidecar so no
  app-level \`NativeReference\` is required.
- Android bridge: Xamarin.Android binding over the MAUI-owned
  \`openiap-release.aar\`. The package carries every store's
  \`openiap-google\` AAR, and its \`buildTransitive\` targets link one per
  app build (\`OpenIapStore\`, else the device on a Debug build, else Play)
  with that store's SDK from Maven. Play Services, Gson, AndroidX, Kotlin,
  and kotlinx-serialization stay NuGet \`PackageReference\` dependencies, so
  every MAUI build carries them whatever the store (MAUI only).
- Public surface: operations through \`OpenIapClient.Query\` and
  \`OpenIapClient.Mutation\` (the generated \`QueryResolver\` and
  \`MutationResolver\`), listener streams on \`IOpenIap\`, all implemented by
  \`OpenIapIOS\`, \`OpenIapAndroid\`, and \`OpenIapMacCatalyst\`; app-facing
  IAPKit helpers mirror the TypeScript SDKs via \`OpenIapClient.KitApi(...)\`.
- Example app: \`libraries/maui-iap/example/OpenIap.Maui.Example\`, mirroring
  the \`expo-iap\` example flows.

---

## Store Setup

Canonical setup docs live under \`/docs/setup/store\`:
\`/docs/setup/store/horizon\`, \`/docs/setup/store/amazon\`, and
\`/docs/setup/store/onside\`. Deprecated feature URLs redirect there.

- Google Play: default Android artifact, \`openiap-google\`.
- Meta Horizon: Android \`horizon\` flavor, \`openiap-google-horizon\`.
  Expo keeps \`android.horizon.appId\` in the config plugin.
  Expo, React Native and Flutter resolve it from \`openiapStore=horizon\`, an
  \`assembleHorizon*\` task, or a connected Quest on a debug build, plus
  app-owned manifest metadata. Native Android and KMP apps get the same rule
  from the \`io.github.hyochan.openiap\` Gradle plugin. MAUI follows a
  connected Quest on a Debug build, or pins \`OpenIapStore=horizon\`. Godot
  follows a connected Quest on a debug export,
  or pins \`openiap/android_store=horizon\`.
  Required values: Horizon app id from Meta Horizon Developer Hub
  (Expo: \`android.horizon.appId\`; Godot: the \`openiap/horizon_app_id\` export
  option; bare React Native passes a Gradle property named \`horizonAppId\`
  into manifest meta-data, and Flutter reads \`HORIZON_APP_ID\` from
  \`local.properties\`), product SKUs,
  and verification
  values such as \`horizon.sku\`, \`horizon.userId\`, and
  \`horizon.accessToken\` when validating Horizon purchases.
- Fire OS: Android \`amazon\` flavor,
  \`openiap-google-amazon\`, picked by the same rule: a connected Fire device
  on a debug build, or \`openiapStore=amazon\` (Expo: in the EAS profile env).
  Native Android and KMP apps get the rule from the \`io.github.hyochan.openiap\`
  Gradle plugin.
  Runtime adapters are wired for native Android, \`react-native-iap\`,
  \`expo-iap\`, \`flutter_inapp_purchase\`, KMP, and MAUI (a connected Fire
  device on a Debug build, or \`OpenIapStore=amazon\`). Godot follows a
  connected Fire device on a debug export, or pins
  \`openiap/android_store=amazon\`.
  Required values: Android \`applicationId\` matching the Amazon Developer
  Console app, Amazon Appstore product ids / App Tester catalog entries, and
  the Amazon public key for Fire OS Android builds. Receipt verification and
  sandbox configuration belong to the chosen backend; IAPKit documents its
  hosted setup at https://kit.openiap.dev/docs/verification/amazon.
- Vega OS: not an Android flavor. Target React Native for Vega and compatible
  Expo Vega targets only, using Amazon's JavaScript IAP API through the
  runtime-selected \`kepler\` adapter at the same runtime integration layer as
  Onside. In Expo, a root \`manifest.toml\` turns the Vega target on.
  Bare React Native Vega targets
  provide their own \`manifest.toml\`, Kepler package metadata, and runtime
  dependencies.
  A Fire OS build of the same app is a separate artifact that the Android
  build picks like any other store.
  Required values: Vega \`manifest.toml\` package id, title, interactive
  component id, Kepler runtime/module declarations, Amazon product ids, and
  Vega runtime dependencies. In Expo, optional \`android.amazon.vegaOS\` overrides
  (\`packageId\`, \`title\`, \`appName\`, \`icon\`) default from the normal Expo
  app config unless Vega metadata must differ.
- Onside: currently \`expo-iap\` only. Enable \`modules.onside=true\` and run
  Expo prebuild so the iOS module autolinking and Podfile environment are
  regenerated. Required values: stable \`ios.bundleIdentifier\`, Onside app
  registration at developer.onside.io, and the \`modules.onside\` config flag.

### Fire OS

Fire OS is an Android target for Amazon Appstore distribution. It uses the
\`amazon\` Gradle flavor and Amazon Appstore SDK.

Fire OS maps OpenIAP calls to the Amazon Appstore SDK:

| OpenIAP API | Amazon Appstore SDK mapping |
|-------------|--------------------------|
| \`initConnection()\` | Register \`PurchasingListener\`, request user data |
| \`fetchProducts()\` | \`PurchasingService.getProductData\` |
| \`requestPurchase()\` | \`PurchasingService.purchase\` |
| \`getAvailablePurchases()\` | \`PurchasingService.getPurchaseUpdates(reset=true)\` |
| \`finishTransaction()\` | \`PurchasingService.notifyFulfillment(..., FULFILLED)\` |

### Vega OS Runtime

Vega OS is not Fire OS and is not an Android build. Expo detects a Vega project
from its root \`manifest.toml\`; the Fire OS Android artifact is picked by the
store rule like any other store. Bare React Native uses the same rule for
Fire OS and a separate Kepler target for Vega. Install
\`@amazon-devices/keplerscript-appstore-iap-lib\` and let \`react-native-iap\`
/ \`expo-iap\` select the \`kepler\` adapter at runtime, similar to how Onside
is selected at the runtime integration layer.

---

## Minimal Usage by Framework

### React Native / Expo
\`\`\`typescript
import { useEffect } from 'react';
import { Button } from 'react-native';
import { useIAP } from 'expo-iap'; // or 'react-native-iap'

// verifyOnServer and grantPremium are your app's functions.
function PremiumButton() {
  const { connected, fetchProducts, requestPurchase, finishTransaction } = useIAP({
    onPurchaseSuccess: (purchase) => {
      void (async () => {
        // Verify on your backend, grant access, then finish.
        if (!(await verifyOnServer(purchase))) return;
        await grantPremium(purchase);
        // premium is a non-consumable; finishing must not consume it.
        await finishTransaction({ purchase, isConsumable: false });
      })().catch((error) => {
        console.warn('Purchase handling failed:', error);
      });
    },
  });

  useEffect(() => {
    if (!connected) return;
    void fetchProducts({ skus: ['premium'], type: 'in-app' }).catch((error) =>
      console.warn('Product fetch failed:', error),
    );
  }, [connected, fetchProducts]);

  return (
    <Button
      title="Buy premium"
      disabled={!connected}
      onPress={() => {
        void requestPurchase({
          request: { apple: { sku: 'premium' }, google: { skus: ['premium'] } },
          type: 'in-app',
        }).catch((error) => {
          console.warn('Purchase dispatch failed:', error);
        });
      }}
    />
  );
}
\`\`\`

### Flutter
\`\`\`dart
final iap = FlutterInappPurchase.instance;
// verifyOnServer and grantPremium are your app's functions.
Future<void> handlePurchase(Purchase purchase) async {
  // Verify on your backend, grant access, then finish.
  if (!await verifyOnServer(purchase)) return;
  await grantPremium(purchase);
  // premium is a non-consumable; finishing must not consume it.
  await iap.finishTransaction(purchase: purchase, isConsumable: false);
}
iap.purchaseUpdatedListener.listen((purchase) {
  handlePurchase(purchase)
      .catchError((Object error) => print('Purchase handling failed: $error'));
});
final connected = await iap.initConnection();
if (!connected) throw StateError('Store connection failed');
final products = await iap.fetchProducts<Product>(
  skus: ['premium'],
  type: ProductQueryType.InApp,
);
\`\`\`

### Godot
\`\`\`gdscript
# verify_on_server and grant_premium are your game's functions.
func _on_purchase_updated(purchase: Dictionary) -> void:
    # Verify on your backend, grant access, then finish.
    if not await verify_on_server(purchase):
        return
    await grant_premium(purchase)
    # premium is a non-consumable; finishing must not consume it.
    await GodotIapPlugin.finish_transaction_dict(purchase, false)

GodotIapPlugin.purchase_updated.connect(_on_purchase_updated)
var connected = await GodotIapPlugin.init_connection()
if not connected:
    push_error("Store connection failed")
    return
await GodotIapPlugin.fetch_products(request)
GodotIapPlugin.request_purchase(props)
\`\`\`

### Kotlin Multiplatform
\`\`\`kotlin
val iap = KmpIAP()
// verifyOnServer and grantPremium are your app's functions.
val purchaseJob = appScope.launch(
    start = kotlinx.coroutines.CoroutineStart.UNDISPATCHED
) {
    iap.purchaseUpdatedListener.collect { purchase ->
        // Verify on your backend, grant access, then finish.
        if (verifyOnServer(purchase)) {
            grantPremium(purchase)
            // premium is a non-consumable; finishing must not consume it.
            iap.finishTransaction(purchase = purchase, isConsumable = false)
        }
    }
}
val connected = iap.initConnection()
check(connected) { "Store connection failed" }
val products = iap.fetchProducts {
    skus = listOf("premium")
    type = ProductQueryType.InApp
}
// purchaseJob.cancel() at the connection owner's teardown boundary.
\`\`\`

### .NET MAUI
\`\`\`csharp
using OpenIap;
using OpenIap.Maui;

var connected = await OpenIapClient.Mutation.InitConnectionAsync();
if (!connected) throw new InvalidOperationException("Store connection failed");

await OpenIapClient.Query.FetchProductsAsync(new ProductRequest
{
    Skus = ["premium"],
    Type = ProductQueryType.InApp,
});

// VerifyOnServerAsync and GrantPremiumAsync are your app's methods.
async Task HandlePurchaseAsync(Purchase purchase)
{
    try
    {
        // Verify on your backend, grant access, then finish.
        if (!await VerifyOnServerAsync(purchase)) return;
        await GrantPremiumAsync(purchase);
        // premium is a non-consumable; finishing must not consume it.
        await OpenIapClient.Mutation.FinishTransactionAsync(
            new PurchaseInput(purchase),
            isConsumable: false
        );
    }
    catch (Exception error)
    {
        Console.WriteLine($"Purchase handling failed: {error.Message}");
    }
}

OpenIapClient.Instance.PurchaseUpdated.Subscribe(
    purchase => _ = HandlePurchaseAsync(purchase));
\`\`\`

---

`;

  // Internal IAPKit notes remain in the compiled repository context but do not
  // belong in OpenIAP's public AI reference.
  const publicExternalFiles = externalFiles.filter(
    (filePath) => path.basename(filePath) !== "webhook-mapping.md",
  );

  // Add each public external file content
  for (const filePath of publicExternalFiles) {
    const content = fs.readFileSync(filePath, "utf-8");
    const filename = path.basename(filePath, ".md");
    console.log(chalk.cyan(`  📖 Adding ${filename} to llms-full.txt`));
    fullContent += content;
    fullContent += "\n\n---\n\n";
  }

  const commerceProtocolSpec = fs.readFileSync(
    path.join(CONFIG.projectRoot, CONTEXT_SOURCES.commerceProtocolSpec),
    "utf-8",
  );
  fullContent += commerceProtocolSpec.trimEnd();
  fullContent += "\n\n---\n\n";
  fullContent += deprecationMigrationReference.trimEnd();
  fullContent += "\n\n---\n\n";
  fullContent += assistantNote;
  fullContent += "\n\n---\n\n";

  // Add links section
  fullContent += `## Links & Resources

- Documentation: https://openiap.dev/docs
- Types Reference: https://openiap.dev/docs/types
- APIs Reference: https://openiap.dev/docs/apis
- Error Codes: https://openiap.dev/docs/errors
- Protocols (Client and Commerce): https://openiap.dev/protocols
- Client Protocol: https://openiap.dev/protocols/client
- Commerce Protocol: https://openiap.dev/protocols/commerce
- Commerce Protocol From Your App: https://openiap.dev/protocols/commerce/client
- Commerce Protocol Call a Provider: https://openiap.dev/protocols/commerce/getting-started
- Commerce Protocol Join the Ecosystem: https://openiap.dev/protocols/commerce/ecosystem
- Commerce Protocol Integration Brief: https://openiap.dev/commerce-example/integration-brief.md
- Commerce Protocol Build Your Backend: https://openiap.dev/protocols/commerce/implementation
- Commerce Protocol AI Build Brief: https://openiap.dev/commerce-example/build-brief.md
- Commerce Protocol Whitepaper: https://openiap.dev/protocols/commerce/whitepaper
- Commerce Protocol Webhook Contract: https://openiap.dev/protocols/commerce/webhooks
- Commerce Protocol Specification: https://github.com/hyodotdev/openiap/blob/main/specs/commerce-protocol/SPEC.md
- Commerce Protocol GraphQL contract (authored layers): https://github.com/hyodotdev/openiap/tree/main/specs/commerce-protocol/schema
- Commerce Protocol Conformance Vectors: https://github.com/hyodotdev/openiap/tree/main/specs/commerce-protocol/vectors
- GitHub: https://github.com/hyodotdev/openiap

### Ecosystem Libraries
- expo-iap: https://github.com/hyodotdev/openiap/tree/main/libraries/expo-iap
- react-native-iap: https://github.com/hyodotdev/openiap/tree/main/libraries/react-native-iap
- crosstive-iap: https://github.com/hyodotdev/openiap/tree/main/libraries/crosstive-iap
- flutter_inapp_purchase: https://github.com/hyodotdev/openiap/tree/main/libraries/flutter_inapp_purchase
- godot-iap: https://github.com/hyodotdev/openiap/tree/main/libraries/godot-iap
- kmp-iap: https://github.com/hyodotdev/openiap/tree/main/libraries/kmp-iap
- maui-iap: https://github.com/hyodotdev/openiap/tree/main/libraries/maui-iap
`;

  // Generate llms.txt (quick reference - condensed version)
  let quickContent = `# OpenIAP Quick Reference

> OpenIAP: Vendor-neutral in-app purchase standard. OpenIAP governs exactly two protocols. The Client Protocol (@hyodotdev/openiap-client-protocol) is the purchase API an app calls across Apple, Google, Meta Horizon and Amazon, and experimentally the Microsoft Store and Stripe or Paddle hosted checkout; openiap-apple, openiap-google and the seven framework libraries implement it for the mobile stores, openiap-win and @hyodotdev/openiap-web for the experimental ones. The Commerce Protocol (@hyodotdev/openiap-commerce-protocol) is the server-side contract for verification, entitlements and store events; any backend may implement it, and IAPKit is one such implementation. Each protocol is versioned by its own npm package. A version labelled "OpenIAP Spec" in older material belongs to a retired lineage that numbered the client contract 2.x and 3.x in step with the native libraries; the Client Protocol is now versioned on its own from 0.1.0, so its version and a native library version are never comparable numbers.
> Documentation: https://openiap.dev
> Full Reference: https://openiap.dev/llms-full.txt
> Generated: ${generatedAt}

${implementationEntryPoints}

## Installation

### React Native / Expo
\`\`\`bash
# expo-iap (Expo projects)
npx expo install expo-iap

# react-native-iap (React Native CLI)
npm install react-native-iap react-native-nitro-modules

# crosstive-iap (Crosstive projects)
npm install crosstive-iap
\`\`\`

### Native
\`\`\`swift
// Swift Package Manager
.package(url: "https://github.com/hyodotdev/openiap.git", from: "${versions.apple}")
\`\`\`

\`\`\`kotlin
// settings.gradle.kts: links the Horizon or Amazon build by the store rule
plugins { id("io.github.hyochan.openiap") version "${versions.google}" }

// app/build.gradle.kts
implementation("io.github.hyochan.openiap:openiap-google:${versions.google}")
\`\`\`

\`\`\`bash
# Flutter
flutter pub add flutter_inapp_purchase
\`\`\`

\`\`\`gdscript
# Godot
# Install godot-iap ${versions.godot} to addons/godot-iap and enable the plugin
\`\`\`

\`\`\`kotlin
// Kotlin Multiplatform
implementation("io.github.hyochan:kmp-iap:${versions.kmp}")
\`\`\`

\`\`\`xml
<!-- .NET MAUI -->
<PackageReference Include="${versions.mauiPackageId}" Version="${versions.maui}" />
\`\`\`

Current NuGet package version: ${versions.maui}

## Framework Libraries

- \`expo-iap\`: Expo Modules wrapper, same OpenIAP API as React Native.
- \`react-native-iap\`: Nitro Modules wrapper for React Native CLI apps.
- \`crosstive-iap\`: Crosstive module, same OpenIAP API as React Native.
  \`requestPurchase\` rejects when a purchase fails or is canceled, as in
  expo-iap; react-native-iap resolves with an empty array.
- \`flutter_inapp_purchase\`: Dart API with generated OpenIAP types and streams.
- \`godot-iap\`: Godot 4.x plugin with GDScript functions and signals.
- \`kmp-iap\`: Kotlin Multiplatform API with Flow-based purchase events.
- \`maui-iap\`: \`OpenIap.Maui\` package with \`OpenIapClient.Instance\`,
  generated \`Types.cs\`, app-facing IAPKit helpers
  (\`OpenIapClient.KitApi\`), flattened OpenIAP-owned iOS
  xcframework / Android AAR bindings, every store's Android AAR picked at
  app build time, Play Services and AndroidX as NuGet package references,
  and MAUI example flows matching
  \`expo-iap\`.

${deprecationMigrationReference}

## Core APIs

### Connection
\`\`\`typescript
// Choose one call: remove the config for a standard connection.
const connected = await initConnection({
  enableBillingProgramAndroid: 'user-choice-billing',
});
if (!connected) throw new Error('Store connection failed');

// Cleanup at the connection owner's teardown boundary.
const ended = await endConnection();
if (!ended) console.warn('Store teardown did not complete');
\`\`\`

### Fetch Products
\`\`\`typescript
const products = await fetchProducts({
  skus: ['com.app.premium', 'com.app.pro'],
  type: 'in-app',
});
\`\`\`

### Request Purchase
\`\`\`typescript
// IMPORTANT: requestPurchase is event-based, not promise-based
// Set up purchaseUpdatedListener before calling
await requestPurchase({
  request: {
    apple: { sku: 'com.app.premium' },
    google: { skus: ['com.app.premium'] },
  },
  type: 'in-app', // 'in-app' | 'subs'
});
\`\`\`

### Finish Transaction
\`\`\`typescript
// Call only after verification succeeded and access was granted (see Events).
// Android: purchases auto-refund after 3 days if not acknowledged
await finishTransaction({ purchase, isConsumable });
\`\`\`

### Get Available Purchases
\`\`\`typescript
const purchases = await getAvailablePurchases();
// Returns user's current entitlements
\`\`\`

### Restore Purchases
\`\`\`typescript
await restorePurchases();
const purchases = await getAvailablePurchases();
\`\`\`

### Verify App Ownership
\`\`\`typescript
// Checks the app download itself, separately from in-app purchases.
const evidence = await verifyAppOwnership({
  google: { cloudProjectNumber: '123456789012', requestHash }, // Play only
});
// evidence.status: 'licensed' | 'unlicensed' | 'unknown'. Unknown is never a
// denial; Play always returns unknown with a token your backend must verify.
\`\`\`
Guide: https://openiap.dev/docs/apis/verify-app-ownership

### Redeem Offer Code
\`\`\`typescript
// Opens the selected store's offer-code redemption flow.
const purchase = await openRedeemOfferCode();
// Verified purchase only on Apple 27+ from Xcode 27+ builds; every other
// flow resolves null (pre-27 iOS sheet, Play redeem page, Horizon/Amazon
// no-op). Throws when a redemption flow exists but cannot be opened.
// Redeemed purchases arrive via purchaseUpdatedListener; reconcile with
// getAvailablePurchases on resume.
\`\`\`

## Events (React Native/Expo)

\`\`\`typescript
import {
  ErrorCode,
  finishTransaction,
  purchaseUpdatedListener,
  purchaseErrorListener,
} from 'expo-iap';

// verifyOnServer and grantPremium are your app's functions.
// Set up before any purchase request
const purchaseUpdateSubscription = purchaseUpdatedListener((purchase) => {
  void (async () => {
    // Verify with your backend or IAPKit. A pending or invalid result
    // grants nothing and finishes nothing.
    if (!(await verifyOnServer(purchase))) return;
    await grantPremium(purchase);
    await finishTransaction({ purchase, isConsumable: false });
  })().catch((error) => {
    console.warn('Purchase handling failed:', error);
  });
});

const purchaseErrorSubscription = purchaseErrorListener((error) => {
  if (error.code === ErrorCode.UserCancelled) return; // Normal flow
  console.error('Purchase error:', error.message);
});

// Cleanup
purchaseUpdateSubscription.remove();
purchaseErrorSubscription.remove();
\`\`\`

## Core Types

### Shared Product Fields
\`\`\`typescript
interface ProductCommon {
  id: string;              // Product identifier (SKU)
  title: string;           // Store title
  description: string;     // Product description
  displayPrice: string;    // Localized price
  price?: number | null;   // Numeric price when available
  currency: string;        // ISO 4217 currency code
  platform: 'android' | 'ios' | 'web' | 'windows';
  type: 'in-app' | 'subs';
}

type Product = ProductAndroid | ProductIOS | ProductWeb | ProductWindows;
type ProductSubscription =
  | ProductSubscriptionAndroid
  | ProductSubscriptionIOS
  | ProductSubscriptionWeb
  | ProductSubscriptionWindows;
\`\`\`

### Purchase
\`\`\`typescript
interface PurchaseCommon {
  id: string;
  productId: string;
  store: IapStore;         // 'apple' | 'google' | 'horizon' | 'amazon' | 'microsoft' | 'stripe' | 'paddle' | 'unknown'
  storeId: string;         // apple, play, horizon, amazon, microsoft, stripe, paddle, or a community provider id
  transactionDate: number;
  purchaseState: PurchaseState;
  purchaseToken?: string | null;
  quantity: number;
  isAutoRenewing: boolean;
}

type Purchase = PurchaseAndroid | PurchaseIOS | PurchaseWeb | PurchaseWindows;
type PurchaseState = 'pending' | 'purchased' | 'unknown';
\`\`\`

### PurchaseError
\`\`\`typescript
interface PurchaseError {
  code: ErrorCode;                                  // Generated kebab-case error enum
  message: string;                                  // Human-readable message
  productId?: string | null;                        // Related SKU when available
  debugMessage?: string | null;                     // Native diagnostic
  responseCode?: number | null;                     // Android query response code
  productIds?: string[] | null;                     // Android requested product IDs
  productType?: string | null;                      // Android product type
  isEmptyProductList?: boolean | null;              // Android query returned no products
  subResponseCodeAndroid?: SubResponseCodeAndroid | null; // Play purchase-update detail
}
\`\`\`

## Common Error Codes

| Code | Description | Action |
|------|-------------|--------|
| user-cancelled | User cancelled purchase | No action needed |
| purchase-in-progress | A purchase request is already in progress | Wait for the active request instead of starting another |
| item-unavailable | Product not in store | Check store config |
| already-owned | Already purchased | Restore purchases |
| network-error | Network issue | Retry with backoff |
| service-error | Store service error | Retry later |
| not-prepared | initConnection not called | Call initConnection first |

## API Naming Convention

- **Cross-platform**: No suffix (fetchProducts, requestPurchase)
- **iOS-only**: \`IOS\` suffix (syncIOS, getPromotedProductIOS)
- **Android-only**: \`Android\` suffix (acknowledgePurchaseAndroid)

## Platform-Specific APIs

### iOS
- syncIOS() - Sync with App Store
- showManageSubscriptionsIOS() - Open subscription management
- beginRefundRequestIOS() - Start refund flow

### Android
- acknowledgePurchaseAndroid() - Acknowledge purchase
- consumePurchaseAndroid() - Consume for re-purchase

## Purchase Flow Summary

1. Set up purchaseUpdatedListener and purchaseErrorListener
2. initConnection()
3. fetchProducts({ skus: [...], type: 'in-app' })
4. requestPurchase({ request: { apple: { sku }, google: { skus: [sku] } }, type: 'in-app' })
5. In listener: verify -> grant -> finishTransaction()
6. endConnection() on cleanup

## OpenIAP Commerce Protocol

The OpenIAP Commerce Protocol is the vendor-neutral server-side contract for
normalized transactions, subscription lifecycle, entitlement decisions,
commerce events, HMAC-signed webhook delivery, idempotency, and conformance.
It is not a hosted service and requires no OpenIAP account, registry, issued
identifier, or central runtime.

- Keep transactions, subscriptions, commerce events, and entitlements distinct.
- Preserve unknown open values instead of rejecting otherwise valid events.
- Retry signed deliveries with fresh timestamps; consumers verify exact bytes
  and deduplicate any accepted copy on the stable body \`eventId\`.
- Use the bundled JSON Schemas and signature/lifecycle vectors for offline
  conformance.
- Docs: https://openiap.dev/protocols/commerce
- From your app: https://openiap.dev/protocols/commerce/client
- Call a provider: https://openiap.dev/protocols/commerce/getting-started
- Join the ecosystem: https://openiap.dev/protocols/commerce/ecosystem
- Role-specific AI integration brief: https://openiap.dev/commerce-example/integration-brief.md
- Build your backend: https://openiap.dev/protocols/commerce/implementation
- Ready event receiver: https://openiap.dev/protocols/commerce/getting-started#receive-events
- AI build brief: https://openiap.dev/commerce-example/build-brief.md
- Recorded local implementation: https://openiap.dev/protocols/commerce#build-walkthrough
- Whitepaper and PDF: https://openiap.dev/protocols/commerce/whitepaper
- Webhook contract: https://openiap.dev/protocols/commerce/webhooks
- Normative spec: https://github.com/hyodotdev/openiap/blob/main/specs/commerce-protocol/SPEC.md
- Canonical GraphQL contract, authored layers (compiled to JSON Schema): https://github.com/hyodotdev/openiap/tree/main/specs/commerce-protocol/schema

The recorded example follows seven build milestones with reviewed source revisions, AI tasks,
code changes, actual captures, and a correction/recheck log. It is not a
production provider. Its execution report is available at
https://openiap.dev/commerce-example/run.json.
The IAPKit replacement check keeps the same app backend and receiver while
switching between the example and IAPKit for Apple, Google, Amazon and Horizon.
Apple/Google subscription checks cover cancellation, expiry and signed events.
Amazon/Horizon checks cover store-user binding, ownership rechecks, rejection,
outage and recovery. Amazon also returns RVS-backed subscription state and
lifecycle events in beta; Horizon remains an ownership check. Live Amazon SNS
and LAT transitions remain unverified. Read entitlements.productIds for access;
all four stores cover account erasure. The app backend authenticates store
identity. Consumable quantities need a separate durable fulfillment ledger.
It runs the actual IAPKit handlers and local Convex storage; Apple
cryptographic verification and Google OIDC are substituted. Read the
scope, command and source hashes at
https://openiap.dev/protocols/commerce/ecosystem#composition-proof and
https://openiap.dev/commerce-composition/iapkit-run.json.

IAPKit is one implementation. Its product documentation and AI notes live at
https://kit.openiap.dev/docs and https://kit.openiap.dev/llms.txt.

${assistantNote}

## Links

- Docs: https://openiap.dev/docs
- Types: https://openiap.dev/docs/types
- APIs: https://openiap.dev/docs/apis
- Errors: https://openiap.dev/docs/errors
- GitHub: https://github.com/hyodotdev/openiap
`;

  // The website serves packages/docs/public. Root files are symlinks to avoid
  // drift between local repository readers and deployed docs.
  fs.mkdirSync(path.dirname(CONFIG.llmsQuickPath), { recursive: true });
  const alignedOutputs = alignGeneratedOutputTimestamps([
    { content: quickContent, filePath: CONFIG.llmsQuickPath },
    { content: fullContent, filePath: CONFIG.llmsFullPath },
  ]);
  quickContent = alignedOutputs[0].content;
  fullContent = alignedOutputs[1].content;
  for (const { content, filePath } of alignedOutputs) {
    writeGeneratedFileIfChanged(filePath, content, false);
  }
  for (const [filename, targetPath] of Object.entries(
    CONFIG.rootLlmsSymlinks,
  )) {
    ensureSymlink(path.join(CONFIG.projectRoot, filename), targetPath);
  }

  console.log(
    chalk.green(`  ✓ llms.txt: ${(quickContent.length / 1024).toFixed(1)} KB`),
  );
  console.log(
    chalk.green(
      `  ✓ llms-full.txt: ${(fullContent.length / 1024).toFixed(1)} KB`,
    ),
  );

  return { quick: quickContent.length, full: fullContent.length };
}

// ============================================================================
// Main Function
// ============================================================================

export async function compileContext(): Promise<void> {
  console.log(chalk.bold.cyan("\n" + "═".repeat(60)));
  console.log(chalk.bold.cyan("📝 Shared Agent Context Compiler"));
  console.log(chalk.bold.cyan("═".repeat(60)));
  console.log(chalk.gray(`\nKnowledge Root: ${CONFIG.knowledgeRoot}`));

  // Ensure output directory exists
  if (!fs.existsSync(path.dirname(CONFIG.outputPath))) {
    fs.mkdirSync(path.dirname(CONFIG.outputPath), { recursive: true });
  }
  for (const [linkPath, targetPath] of Object.entries(
    CONFIG.compatibilitySymlinks,
  )) {
    ensureSymlink(path.join(CONFIG.projectRoot, linkPath), targetPath);
  }

  let output = `# OpenIAP Project Context

> **Auto-generated shared context for AI assistants**
> Last updated: ${new Date().toISOString()}
>
> Canonical file: \`knowledge/_agent-context/context.md\`

---

`;

  // =========================================================================
  // INTERNAL RULES (HIGHEST PRIORITY)
  // =========================================================================

  console.log(chalk.blue("\n📚 Processing Internal Rules...\n"));

  output += `# 🚨 INTERNAL RULES (MANDATORY)

These rules define OpenIAP's development philosophy.
**You MUST follow these rules EXACTLY. No exceptions.**

---

`;

  const internalFiles = await findInputFiles(
    CONTEXT_SOURCES.internalKnowledgeGlob,
  );

  for (const filePath of internalFiles) {
    const content = fs.readFileSync(filePath, "utf-8");
    const relativePath = path
      .relative(CONFIG.knowledgeRoot, filePath)
      .replaceAll(path.sep, "/");

    console.log(chalk.magenta(`  📜 ${relativePath}`));

    output += `<!-- Source: ${relativePath} -->\n\n`;
    output += content;
    output += "\n\n---\n\n";
  }

  console.log(
    chalk.green(`  ✓ ${internalFiles.length} internal files processed`),
  );

  // =========================================================================
  // EXTERNAL API DOCS (REFERENCE)
  // =========================================================================

  console.log(chalk.blue("\n📖 Processing External Docs...\n"));

  output += `# 📚 EXTERNAL API REFERENCE

Use this documentation for API details, but **ALWAYS adapt patterns to match Internal Rules above**.

---

`;

  const externalFiles = await findInputFiles(
    CONTEXT_SOURCES.externalKnowledgeGlob,
  );

  for (const filePath of externalFiles) {
    const content = fs.readFileSync(filePath, "utf-8");
    const relativePath = path
      .relative(CONFIG.knowledgeRoot, filePath)
      .replaceAll(path.sep, "/");

    console.log(chalk.cyan(`  📖 ${relativePath}`));

    output += `<!-- Source: ${relativePath} -->\n\n`;
    output += content;
    output += "\n\n---\n\n";
  }

  console.log(
    chalk.green(`  ✓ ${externalFiles.length} external files processed`),
  );

  const commerceProtocolSpec = fs.readFileSync(
    path.join(CONFIG.projectRoot, CONTEXT_SOURCES.commerceProtocolSpec),
    "utf-8",
  );
  output += `# OPENIAP COMMERCE PROTOCOL

The following normative specification defines the vendor-neutral server-side
commerce contract. IAPKit product and operational documentation is maintained
separately at https://kit.openiap.dev/docs.

---

${commerceProtocolSpec}

---

`;

  output += `# Key Reminders

- **packages/apple**: iOS functions MUST end with \`IOS\` suffix
- **packages/google**: DO NOT add \`Android\` suffix (it's Android-only package)
- **specs/client**: Types.kt and Types.swift are AUTO-GENERATED, never edit directly
- **Cross-platform functions**: NO platform suffix

`;

  // =========================================================================
  // Write Output
  // =========================================================================

  const outputPath = CONFIG.outputPath;
  writeGeneratedFileIfChanged(outputPath, output);

  // =========================================================================
  // Generate LLMs.txt Files
  // =========================================================================

  const llmsStats = await generateLlmsTxt();

  // =========================================================================
  // Summary
  // =========================================================================

  console.log(chalk.bold.cyan("\n" + "═".repeat(60)));
  console.log(chalk.bold.cyan("📊 Compilation Summary"));
  console.log(chalk.bold.cyan("═".repeat(60)));
  console.log(chalk.magenta(`  Internal Rules: ${internalFiles.length} files`));
  console.log(chalk.cyan(`  External Docs:  ${externalFiles.length} files`));
  console.log(
    chalk.white(`  context.md:     ${(output.length / 1024).toFixed(1)} KB`),
  );
  console.log(
    chalk.white(`  llms.txt:       ${(llmsStats.quick / 1024).toFixed(1)} KB`),
  );
  console.log(
    chalk.white(`  llms-full.txt:  ${(llmsStats.full / 1024).toFixed(1)} KB`),
  );
  console.log(chalk.green(`\n  ✓ Output: ${outputPath}`));
  console.log(chalk.green(`  ✓ Output: ${CONFIG.llmsQuickPath}`));
  console.log(chalk.green(`  ✓ Output: ${CONFIG.llmsFullPath}`));
  for (const [filename, targetPath] of Object.entries(
    CONFIG.rootLlmsSymlinks,
  )) {
    console.log(chalk.green(`  ✓ Symlink: ${filename} -> ${targetPath}`));
  }

  console.log(chalk.bold.green("\n✅ Context compilation complete!\n"));
  console.log(chalk.white("Canonical shared context:"));
  console.log(
    chalk.gray(`  ${path.relative(CONFIG.projectRoot, outputPath)}\n`),
  );
  console.log(chalk.white("Project instruction discovery:"));
  console.log(chalk.gray("  AGENTS.md (Codex, Grok, and Muse)"));
  console.log(chalk.gray("  CLAUDE.md -> AGENTS.md"));
  console.log(chalk.gray("  GEMINI.md -> AGENTS.md\n"));
}

// ============================================================================
// Entry Point
// ============================================================================

if (import.meta.main) {
  compileContext().catch((error) => {
    console.error(chalk.red("\n❌ Compilation failed:"), error);
    process.exit(1);
  });
}
