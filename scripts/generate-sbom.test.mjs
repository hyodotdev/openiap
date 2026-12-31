import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

import {
  PUBLISHED_METADATA_UNAVAILABLE_EXIT_CODE,
  SBOM_COVERAGE_FLOOR,
  __testing as generatorTesting,
  buildSbom,
  componentFromTag,
  findMissingCoverageTags,
  findMissingLatestSbomTags,
  generateSbom,
  listComponentIds,
  normalizeLicense,
  prepareSbomForExactVulnerabilityScan,
  publishedSbomAssets,
  readComponentVersion,
  readVexStatements,
  releaseTagFor,
  sbomFileName,
  verifyPublishedSbom,
  verifySbomGeneratorAttestation,
} from "./generate-sbom.mjs";
import { PACKAGE_CONFIG } from "./assert-release-tag.mjs";
import {
  PublishedMetadataUnavailableError,
  __testing as dependencyTesting,
  extractDirectDependencies,
  mergeResolved,
} from "./sbom-dependencies.mjs";
import { versionSources } from "./release-branch-policy.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const historicalGoogleRoot = resolve(
  repoRoot,
  "scripts/fixtures/historical-releases/google-v1.3.0",
);
const {
  COMPONENTS,
  fetchPublishedText,
  GRADLE_COORDINATE_PATTERN,
  GRADLE_PROJECT_PATTERN,
} = generatorTesting;
const {
  extractGradle,
  extractCargo,
  extractPub,
  isRuntimeGradleConfiguration,
  parseMavenCoordinate,
  parseMavenPom,
  parseNugetNuspec,
} = dependencyTesting;

function mavenPom(dependencies) {
  return `<project><dependencies>${dependencies
    .map(
      ([group, artifact, version, scope = "runtime"]) =>
        `<dependency><groupId>${group}</groupId><artifactId>${artifact}</artifactId>` +
        `<version>${version}</version><scope>${scope}</scope></dependency>`,
    )
    .join("")}</dependencies></project>`;
}

const googleDependencies = [
  ["com.android.billingclient", "billing", "9.1.0", "compile"],
  ["org.jetbrains.kotlin", "kotlin-stdlib", "2.2.0", "compile"],
  ["androidx.lifecycle", "lifecycle-runtime", "2.10.0"],
  ["org.jetbrains.kotlinx", "kotlinx-coroutines-core", "1.11.0"],
  ["org.jetbrains.kotlinx", "kotlinx-coroutines-android", "1.11.0"],
  ["androidx.lifecycle", "lifecycle-viewmodel", "2.10.0"],
  ["com.google.code.gson", "gson", "2.14.0"],
  ["androidx.compose.runtime", "runtime", "1.11.4"],
  ["androidx.compose.ui", "ui", "1.11.4"],
];

const horizonDependencies = [
  [
    "com.meta.horizon.billingclient.api",
    "horizon-billing-compatibility",
    "2.0.0",
    "compile",
  ],
  ["com.meta.horizon.platform.sdk", "core-kotlin", "0.2.2", "compile"],
  [
    "com.meta.horizon.platform.sdk",
    "user-age-category-kotlin",
    "0.2.2",
    "compile",
  ],
  ["com.meta.horizon.platform.sdk", "iap-kotlin", "0.2.2", "compile"],
  ["org.jetbrains.kotlinx", "kotlinx-serialization-json", "1.9.0", "compile"],
  ...googleDependencies.slice(1),
];

const amazonDependencies = [
  ["com.amazon.device", "amazon-appstore-sdk", "3.0.9", "compile"],
  ...googleDependencies.slice(1),
];

const historicalGoogleDependencies = [
  ["com.android.billingclient", "billing-ktx", "8.0.0", "compile"],
  [
    "com.meta.horizon.billingclient.api",
    "horizon-billing-compatibility",
    "1.1.1",
    "compile",
  ],
  ["org.jetbrains.kotlin", "kotlin-stdlib", "2.0.21", "compile"],
  ["androidx.core", "core-ktx", "1.12.0"],
  ["androidx.lifecycle", "lifecycle-runtime-ktx", "2.7.0"],
  ["org.jetbrains.kotlinx", "kotlinx-coroutines-core", "1.9.0"],
  ["org.jetbrains.kotlinx", "kotlinx-coroutines-android", "1.9.0"],
  ["androidx.lifecycle", "lifecycle-viewmodel-ktx", "2.7.0"],
  ["com.google.code.gson", "gson", "2.10.1"],
  ["androidx.compose.runtime", "runtime", "1.6.8"],
  ["androidx.compose.ui", "ui", "1.6.8"],
];

const kmpDependencies = [
  ["org.jetbrains.kotlinx", "kotlinx-coroutines-core", "1.11.0"],
  ["org.jetbrains.kotlin", "kotlin-stdlib", "2.4.10"],
  ["org.jetbrains.kotlinx", "kotlinx-datetime", "0.8.0"],
  ["org.jetbrains.kotlinx", "kotlinx-serialization-json", "1.11.0"],
];

const mauiDependencies = [
  ["GoogleGson", "2.14.0.1"],
  ["Xamarin.Android.Google.BillingClient", "9.1.0.1"],
  ["Xamarin.AndroidX.Activity", "1.13.0.1"],
  ["Xamarin.AndroidX.Activity.Ktx", "1.13.0.1"],
  ["Xamarin.AndroidX.Collection.Ktx", "1.6.0.1"],
  ["Xamarin.AndroidX.Fragment", "1.8.9.3"],
  ["Xamarin.AndroidX.Fragment.Ktx", "1.8.9.4"],
  ["Xamarin.AndroidX.Lifecycle.LiveData", "2.11.0.1"],
  ["Xamarin.AndroidX.Lifecycle.LiveData.Core", "2.11.0.1"],
  ["Xamarin.AndroidX.Lifecycle.LiveData.Core.Ktx", "2.11.0.1"],
  ["Xamarin.AndroidX.Lifecycle.Process", "2.11.0.1"],
  ["Xamarin.AndroidX.Lifecycle.Runtime", "2.11.0.1"],
  ["Xamarin.AndroidX.Lifecycle.Runtime.Ktx", "2.11.0.1"],
  ["Xamarin.AndroidX.Lifecycle.Runtime.Ktx.Android", "2.11.0.1"],
  ["Xamarin.AndroidX.Lifecycle.ViewModel", "2.11.0.1"],
  ["Xamarin.AndroidX.Lifecycle.ViewModel.Ktx", "2.11.0.1"],
  ["Xamarin.AndroidX.SavedState", "1.5.0.1"],
  ["Xamarin.AndroidX.SavedState.SavedState.Ktx", "1.5.0.1"],
  ["Xamarin.Kotlin.StdLib", "2.4.0.1"],
  ["Xamarin.KotlinX.Coroutines.Android", "1.11.0.1"],
  ["Xamarin.KotlinX.Coroutines.Core", "1.11.0.1"],
  ["Xamarin.KotlinX.Coroutines.Core.Jvm", "1.11.0.1"],
];

const mauiNuspec = `<package><metadata><dependencies><group targetFramework="net10.0-android36.0">${mauiDependencies
  .map(([name, version]) => `<dependency id="${name}" version="${version}" />`)
  .join(
    "",
  )}</group><group targetFramework="net10.0-ios26.0" /><group targetFramework="net10.0-maccatalyst26.0" /></dependencies></metadata></package>`;

globalThis.fetch = async (input) => {
  const url = String(input);
  if (url.includes("openiap-google/1.3.0/")) {
    return new Response(mavenPom(historicalGoogleDependencies));
  }
  if (
    url.includes("openiap-google-horizon/1.3.0/") ||
    url.includes("openiap-google-amazon/1.3.0/")
  ) {
    return new Response("", { status: 404 });
  }
  if (url.includes("openiap-google-horizon/")) {
    return new Response(mavenPom(horizonDependencies));
  }
  if (url.includes("openiap-google-amazon/")) {
    return new Response(mavenPom(amazonDependencies));
  }
  if (url.includes("openiap-google/")) {
    return new Response(mavenPom(googleDependencies));
  }
  if (url.includes("/kmp-iap/")) {
    return new Response(mavenPom(kmpDependencies));
  }
  if (url.includes("openiap.maui.nuspec")) {
    return new Response(mauiNuspec);
  }
  return new Response("", { status: 404 });
};

const stubCommit = "0".repeat(40);
const stubGit = (args) =>
  args[0] === "rev-parse" ? stubCommit : "2026-01-02T03:04:05+00:00";

test("every releasable component has SBOM metadata", () => {
  // The release SSOT decides what ships. A component that can be released but
  // has no SBOM definition would ship without an inventory.
  assert.deepEqual(listComponentIds(), Object.keys(versionSources).sort());
});

test("component versions come from the release SSOT", () => {
  for (const componentId of listComponentIds()) {
    const fromSbom = readComponentVersion(componentId, repoRoot);
    const fromPolicy = versionSources[componentId].read(repoRoot);
    assert.equal(fromSbom, fromPolicy, componentId);
  }
});

test("Commerce Protocol SBOMs support the historical manifest path", async () => {
  const root = mkdtempSync(resolve(tmpdir(), "openiap-commerce-sbom-"));
  const manifest = resolve(root, "specs/openiap-kit/package.json");
  mkdirSync(dirname(manifest), { recursive: true });
  writeFileSync(
    manifest,
    JSON.stringify({
      name: "openiap-commerce-protocol",
      version: "0.1.0",
      license: "MIT",
    }),
  );

  try {
    assert.equal(readComponentVersion("commerce-protocol", root), "0.1.0");
    const { document } = await generateSbom("commerce-protocol", {
      root,
      runGit: stubGit,
    });
    assert.equal(document.metadata.component.version, "0.1.0");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("SBOM file name matches the documented convention", () => {
  assert.equal(
    sbomFileName("react-native", "16.3.0"),
    "react-native-iap-16.3.0.cdx.json",
  );
  assert.equal(
    sbomFileName("conformance", "1.0.0"),
    "openiap-conformance-1.0.0.cdx.json",
  );
  assert.equal(sbomFileName("apple", "3.2.0"), "openiap-3.2.0.cdx.json");
});

test("the Apple SBOM names CocoaPods only up to its last pod", () => {
  const { purl, distribution } = COMPONENTS.apple;
  assert.equal(purl("4.4.0"), "pkg:cocoapods/openiap@4.4.0");
  assert.equal(distribution("4.4.0"), "https://cocoapods.org/pods/openiap");
  assert.equal(purl("4.4.1"), "pkg:swift/github.com/hyodotdev/openiap@4.4.1");
  assert.equal(
    distribution("4.4.1"),
    "https://github.com/hyodotdev/openiap/releases/tag/4.4.1",
  );
});

test("release tags match the release-tag SSOT", () => {
  assert.equal(
    releaseTagFor("react-native", "16.3.0"),
    "react-native-iap-16.3.0",
  );
  assert.equal(releaseTagFor("google", "3.3.0"), "google-3.3.0");
  assert.equal(
    releaseTagFor("client-protocol", "0.2.0"),
    "openiap-client-protocol-0.2.0",
  );
});

test("every release tag pattern resolves back to its own component", () => {
  // `sbom.yml` identifies the component from the published tag alone. If a tag
  // pattern is added to the release SSOT and TAG_PREFIXES does not learn it,
  // that release is silently skipped and ships with no SBOM. This iterates the
  // SSOT so the divergence fails here rather than at release time.
  for (const [componentId, config] of Object.entries(PACKAGE_CONFIG)) {
    for (const tag of config.tags("9.9.9")) {
      assert.deepEqual(
        componentFromTag(tag),
        { componentId, version: "9.9.9" },
        `${componentId} tag ${tag}`,
      );
    }
  }

  // A prefix must not swallow a longer one, and a tag we do not own is skipped
  // rather than misattributed.
  assert.equal(componentFromTag("google-v1.2.3").componentId, "google");
  assert.equal(componentFromTag("apple-v1.2.3").componentId, "apple");
  assert.equal(componentFromTag("1.2.3").componentId, "apple");
  assert.equal(componentFromTag("some-unrelated-tag"), null);
  assert.equal(componentFromTag("google-1.2.3-not-a-version!"), null);
  assert.equal(componentFromTag(""), null);
});

test("backfill selects only the newest missing SBOM per component", () => {
  const releases = [
    {
      tag_name: "google-3.3.0",
      published_at: "2026-08-11T00:00:00Z",
      assets: [{ name: "openiap-google-3.3.0.cdx.json" }],
    },
    {
      tag_name: "kmp-iap-3.3.0",
      published_at: "2026-08-11T00:00:00Z",
      assets: [{ name: "release-artifacts.zip" }],
    },
    {
      tag_name: "kmp-iap-3.2.2",
      published_at: "2026-08-10T00:00:00Z",
      assets: [],
    },
    {
      tag_name: "draft-1.0.0",
      published_at: null,
      draft: true,
      assets: [],
    },
  ];
  assert.deepEqual(findMissingLatestSbomTags(releases), ["kmp-iap-3.3.0"]);
});

test("published release inventory fails closed when a digest is missing", () => {
  const published_at = "2026-08-11T00:00:00Z";
  const digest = `sha256:${"1".repeat(64)}`;
  const name = "openiap-google-3.3.0.cdx.json";
  assert.deepEqual(
    publishedSbomAssets([
      { tag_name: "google-3.3.0", published_at, assets: [{ name, digest }] },
    ]),
    [
      {
        componentId: "google",
        version: "3.3.0",
        tag: "google-3.3.0",
        fileName: name,
        digest,
      },
    ],
  );
  assert.throws(
    () =>
      publishedSbomAssets([
        { tag_name: "google-3.3.0", published_at, assets: [{ name }] },
      ]),
    /Missing published SBOM digest/u,
  );
  assert.throws(() => publishedSbomAssets([]), /No published release SBOMs/u);
});

test("scheduled release inventory ignores unsupported prereleases", () => {
  const stableDigest = `sha256:${"1".repeat(64)}`;
  const prereleaseDigest = `sha256:${"2".repeat(64)}`;
  const releases = [
    {
      tag_name: "google-3.4.0-rc.1",
      published_at: "2026-08-12T00:00:00Z",
      prerelease: true,
      assets: [
        {
          name: "openiap-google-3.4.0-rc.1.cdx.json",
          digest: prereleaseDigest,
        },
      ],
    },
    {
      tag_name: "google-3.3.0",
      published_at: "2026-08-11T00:00:00Z",
      prerelease: false,
      assets: [{ name: "openiap-google-3.3.0.cdx.json", digest: stableDigest }],
    },
  ];

  assert.deepEqual(publishedSbomAssets(releases), [
    {
      componentId: "google",
      version: "3.3.0",
      tag: "google-3.3.0",
      fileName: "openiap-google-3.3.0.cdx.json",
      digest: stableDigest,
    },
  ]);
  assert.deepEqual(
    findMissingLatestSbomTags(
      releases.map((release) => ({ ...release, assets: [] })),
    ),
    ["google-3.3.0"],
  );
});

test("historical release inventory retains every stable SBOM", () => {
  const digest = `sha256:${"3".repeat(64)}`;
  const releases = ["3.3.1", "3.3.0"].map((version, index) => ({
    tag_name: `google-${version}`,
    published_at: `2026-08-${12 - index}T00:00:00Z`,
    assets: [{ name: `openiap-google-${version}.cdx.json`, digest }],
  }));
  assert.deepEqual(
    publishedSbomAssets(releases).map(({ tag }) => tag),
    ["google-3.3.1", "google-3.3.0"],
  );
});

test("exact vulnerability scan copy omits version constraints", () => {
  const rootRef = "pkg:pub/example@1.0.0";
  const exactRef = "pkg:pub/exact@2.0.0";
  const constraintRef = "pkg:pub/ranged@%5E1.2.0";
  const dynamicRef = "pkg:maven/com.facebook.react/react-native@%2B";
  const prepared = prepareSbomForExactVulnerabilityScan({
    bomFormat: "CycloneDX",
    specVersion: "1.6",
    components: [
      { "bom-ref": exactRef, name: "exact", version: "2.0.0" },
      {
        "bom-ref": constraintRef,
        name: "ranged",
        version: "^1.2.0",
        properties: [
          {
            name: "openiap:sbom:version-constraint",
            value: "^1.2.0",
          },
        ],
      },
      {
        "bom-ref": dynamicRef,
        name: "react-native",
        version: "+",
        properties: [
          {
            name: "openiap:sbom:version-constraint",
            value: "+",
          },
        ],
      },
    ],
    dependencies: [
      { ref: rootRef, dependsOn: [exactRef, constraintRef, dynamicRef] },
      { ref: exactRef, dependsOn: [] },
      { ref: constraintRef, dependsOn: [] },
      { ref: dynamicRef, dependsOn: [] },
    ],
    compositions: [
      {
        aggregate: "unknown",
        dependencies: [exactRef, constraintRef, dynamicRef],
      },
    ],
    vulnerabilities: [
      { id: "OSV-1", affects: [{ ref: exactRef }, { ref: constraintRef }] },
      { id: "OSV-2", affects: [{ ref: constraintRef }] },
    ],
  });
  assert.equal(prepared.skippedConstraints, 2);
  assert.deepEqual(
    prepared.document.components.map((component) => component["bom-ref"]),
    [exactRef],
  );
  assert.deepEqual(prepared.document.dependencies, [
    { ref: rootRef, dependsOn: [exactRef] },
    { ref: exactRef, dependsOn: [] },
  ]);
  assert.deepEqual(prepared.document.compositions, [
    { aggregate: "unknown", dependencies: [exactRef] },
  ]);
  assert.deepEqual(
    prepareSbomForExactVulnerabilityScan({
      bomFormat: "CycloneDX",
      components: [
        {
          "bom-ref": constraintRef,
          version: "^1.2.0",
          properties: [
            { name: "openiap:sbom:version-constraint", value: "^1.2.0" },
          ],
        },
      ],
      compositions: [{ aggregate: "unknown", dependencies: [constraintRef] }],
    }).document.compositions,
    [],
  );
  assert.deepEqual(prepared.document.vulnerabilities, [
    { id: "OSV-1", affects: [{ ref: exactRef }] },
  ]);
});

test("every GitHub release workflow dispatches the SBOM workflow", () => {
  const workflowDir = resolve(repoRoot, ".github/workflows");
  const workflows = readdirSync(workflowDir)
    .filter((name) => name.endsWith(".yml"))
    .map((name) => [name, readFileSync(resolve(workflowDir, name), "utf8")])
    .filter(([, source]) =>
      /softprops\/action-gh-release|gh release create/u.test(source),
    );

  assert.ok(
    workflows.length > 0,
    "release workflow discovery must not be empty",
  );
  for (const [name, source] of workflows) {
    const releaseIndex = Math.max(
      source.lastIndexOf("softprops/action-gh-release"),
      source.lastIndexOf("gh release create"),
    );
    const dispatchIndex = source.indexOf("gh workflow run sbom.yml");
    assert.ok(dispatchIndex > releaseIndex, `${name} dispatch order`);
    const dispatchCommand = source
      .slice(dispatchIndex)
      .match(/^gh workflow run sbom\.yml[^\n]*(?:\\\n\s+[^\n]*)*/u)?.[0];
    assert.match(dispatchCommand, /--ref main/u, `${name} workflow ref`);
    assert.match(dispatchCommand, /-f tag="\$RELEASE_TAG"/u, `${name} tag`);
    assert.match(source, /actions: write/u, name);
  }
});

test("SBOM publication waits for registry propagation and repairs daily", () => {
  const source = readFileSync(
    resolve(repoRoot, ".github/workflows/sbom.yml"),
    "utf8",
  );
  assert.doesNotMatch(source, /^  release:$/mu);
  assert.match(
    source,
    /github\.ref == format\('refs\/heads\/\{0\}', github\.event\.repository\.default_branch\)/u,
  );
  assert.match(source, /cron: "23 3 \* \* \*"/u);
  assert.match(source, /node-version: 24/u);
  assert.match(source, /name: Dispatch stable SBOM repairs/u);
  const backfillJob = source.slice(
    source.indexOf("  backfill:"),
    source.indexOf("  sbom:"),
  );
  assert.match(backfillJob, /actions\/setup-node@[0-9a-f]{40} # v7/u);
  assert.match(backfillJob, /node-version: 24/u);
  assert.match(source, /for attempt in \{1\.\.16\}/u);
  assert.match(source, /\[ "\$STATUS" -ne 75 \]/u);
  assert.doesNotMatch(source, /grep.+Published/u);
  // An SBOM already on a release is verified and kept; nothing replaces it.
  assert.doesNotMatch(source, /--clobber|delete-asset|DELETE|PATCH/u);
  assert.match(source, /gh release upload "\$RELEASE_TAG" "\$SBOM_FILE"/u);
  assert.match(source, /verify-file "\$EXISTING_FILE"/u);
  assert.match(source, /--digest "\$ASSET_DIGEST"/u);
  assert.match(source, /verify-file "\$SBOM_FILE"/u);
  assert.match(source, /install-security-tool\.sh cyclonedx/u);
  assert.match(source, /cyclonedx" validate/u);
  assert.match(source, /gh attestation verify "\$EXISTING_FILE"/u);
  assert.match(source, /gh attestation verify "\$PUBLISHED_FILE"/u);
  assert.match(source, /--cert-identity "\$CERT_IDENTITY"/u);
  assert.match(source, /refs\/heads\/\$DEFAULT_BRANCH/u);
  assert.doesNotMatch(source, /--signer-workflow/u);
  assert.match(source, /--deny-self-hosted-runners/u);
  assert.match(source, /GENERATOR_COMMIT: \$\{\{ github\.sha \}\}/u);
  assert.doesNotMatch(
    source,
    /GENERATOR_COMMIT=\$\(git rev-parse FETCH_HEAD\)/u,
  );
  const releaseCheckout = source.slice(
    source.indexOf("- name: Checkout the released commit"),
    source.indexOf("- name: Take the generator from the default branch"),
  );
  assert.match(releaseCheckout, /^[ \t]+fetch-depth: 0$/mu);
  const generatorCheckout = source.slice(
    source.indexOf("- name: Take the generator from the default branch"),
    source.indexOf("- name: Setup Node", source.indexOf("  sbom:")),
  );
  assert.match(
    generatorCheckout,
    /^[ \t]+git fetch --no-tags origin "\$GENERATOR_COMMIT"$/mu,
  );
  assert.doesNotMatch(
    generatorCheckout,
    /--(?:depth|deepen|shallow-since|shallow-exclude)(?:=|\s|$)/mu,
    "fetching the generator must not make the release checkout shallow",
  );
  assert.equal((source.match(/verify-attested-generator/gu) ?? []).length, 2);
  const attachIndex = source.indexOf("- name: Attach SBOM to the release");
  const publishedVerifyIndex = source.indexOf(
    "- name: Verify the published SBOM",
  );
  assert.ok(
    publishedVerifyIndex > attachIndex,
    "the uploaded release asset must be verified after publication",
  );
  const publishedVerifyBlock = source.slice(publishedVerifyIndex);
  assert.match(publishedVerifyBlock, /ASSET_COUNT.*-ne 1/u);
  assert.match(publishedVerifyBlock, /--digest "\$ASSET_DIGEST"/u);
  assert.match(
    publishedVerifyBlock,
    /--generator-commit "\$EXPECTED_GENERATOR_COMMIT"/u,
  );
  assert.match(publishedVerifyBlock, /for attempt in \{1\.\.12\}/u);
  assert.match(source, /persist-credentials: false/u);
  assert.match(source, /sleep 120/u);
  const provenanceIndex = source.indexOf(
    "- name: Verify release tag provenance",
  );
  const generateIndex = source.indexOf("- name: Generate CycloneDX SBOM");
  const attestIndex = source.indexOf("- name: Attest SBOM provenance");
  assert.match(source, /assert-release-tag\.mjs/u);
  assert.ok(
    provenanceIndex >= 0 &&
      provenanceIndex < generateIndex &&
      provenanceIndex < attestIndex,
    "release tag provenance must be verified before generation and attestation",
  );
});

test("published release SBOMs and the Kit image are rescanned read-only", () => {
  const source = readFileSync(
    resolve(repoRoot, ".github/workflows/security-rescan.yml"),
    "utf8",
  );
  const deploy = readFileSync(
    resolve(repoRoot, ".github/workflows/deploy-kit.yml"),
    "utf8",
  );
  const trivyExceptions = readFileSync(
    resolve(repoRoot, "packages/kit/.trivyignore.yaml"),
    "utf8",
  );
  const releaseJob = source.slice(
    source.indexOf("  release-sboms:"),
    source.indexOf("  kit-container:"),
  );

  assert.match(source, /cron: "41 5 \* \* 1"/u);
  assert.match(source, /node-version: 24/u);
  assert.match(source, /permissions:\n  contents: read/u);
  assert.doesNotMatch(source, /contents: write/u);
  assert.match(releaseJob, /fetch-depth: 0/u);
  assert.match(source, /missing-release-tags/u);
  assert.match(source, /Newest stable releases are missing an SBOM/u);
  assert.match(source, /published-release-assets/u);
  assert.match(source, /assert-release-tag\.mjs/u);
  assert.match(
    source,
    /"\$COMPONENT" "\$DEFAULT_BRANCH" "\$RELEASE_TAG" "\$VERSION"/u,
  );
  assert.match(source, /verify-file "\$SBOM_FILE"/u);
  assert.match(source, /gh attestation verify "\$SBOM_FILE"/u);
  assert.match(source, /verify-attested-generator/u);
  assert.match(source, /scan-copy "\$SBOM_FILE" "\$SCAN_FILE"/u);
  assert.match(source, /REPORT_RELEASE_DIR="\$REPORT_DIR\/\$RELEASE_TAG"/u);
  assert.match(source, /--dir "\$RELEASE_DIR"/u);
  assert.match(source, /-L="\$SCAN_FILE"/u);
  assert.match(source, /\(\.components \/\/ \[\]\) \| length > 0/u);
  assert.match(source, /SBOM declares no exact third-party components/u);
  assert.match(source, /install-security-tool\.sh osv-scanner/u);
  assert.match(source, /install-security-tool\.sh trivy/u);
  assert.doesNotMatch(source, /--ignore-unfixed/u);
  assert.match(source, /--severity HIGH,CRITICAL/u);
  assert.match(source, /--exit-on-eol 1/u);
  assert.match(deploy, /tags: openiap-kit:security-scan/u);
  assert.match(deploy, /install-security-tool\.sh trivy/u);
  for (const workflow of [deploy, source]) {
    assert.match(workflow, /--ignorefile packages\/kit\/\.trivyignore\.yaml/u);
  }
  assert.match(trivyExceptions, /vulnerabilities:/u);
});

test("every Trivy exception is complete and still in date", () => {
  // Asserting the current CVE's text would pin a snapshot: removing a properly
  // expired exception would fail this test, and a new one could be added with
  // no expiry at all. These are the properties that actually matter.
  const exceptions =
    parseYaml(
      readFileSync(resolve(repoRoot, "packages/kit/.trivyignore.yaml"), "utf8"),
    )?.vulnerabilities ?? [];
  // No lower bound on the count. Every exception carries an expiry and says to
  // remove it by then, so requiring a non-empty list would make our own test
  // block the cleanup it asks for.

  const today = new Date().toISOString().slice(0, 10);
  for (const entry of exceptions) {
    // A prefix test accepts "CVE-invalid"; these are the real identifier
    // shapes, so a typo cannot masquerade as an advisory.
    assert.match(
      String(entry.id ?? ""),
      /^(?:CVE-\d{4}-\d{4,}|GHSA-[23456789cfghjmpqrvwx]{4}(?:-[23456789cfghjmpqrvwx]{4}){2})$/u,
      `exception ${JSON.stringify(entry)} has no well-formed advisory id`,
    );
    assert.ok(
      Array.isArray(entry.purls) && entry.purls.length > 0,
      `${entry.id} names no package, so it would suppress the advisory everywhere`,
    );
    const expiry = String(entry.expired_at ?? "");
    assert.match(
      expiry,
      /^\d{4}-\d{2}-\d{2}$/u,
      `${entry.id} has no expiry date, so it would never be rechecked`,
    );
    // The shape alone accepts 2026-99-99, which would also satisfy the lexical
    // comparison below and so never expire. Round-tripping proves it is a day
    // that exists.
    const parsed = new Date(`${expiry}T00:00:00Z`);
    assert.equal(
      Number.isNaN(parsed.getTime())
        ? "invalid"
        : parsed.toISOString().slice(0, 10),
      expiry,
      `${entry.id} has an expiry that is not a real date: ${expiry}`,
    );
    assert.ok(
      expiry >= today,
      `${entry.id} expired on ${expiry}: recheck the vendor classification or remove it`,
    );
    assert.ok(
      String(entry.statement ?? "").trim().length > 0,
      `${entry.id} carries no statement explaining why it is accepted`,
    );
  }
});

test("Google releases require complete credentials before version mutation", () => {
  const source = readFileSync(
    resolve(repoRoot, ".github/workflows/release-google.yml"),
    "utf8",
  );
  const preflightStart = source.indexOf(
    "- name: Preflight Maven Central publication",
  );
  const versionMutationStart = source.indexOf(
    "- name: Update version in openiap-versions.json",
  );
  const preflight = source.slice(preflightStart, versionMutationStart);

  assert.ok(preflightStart >= 0 && preflightStart < versionMutationStart);
  for (const flavor of ["HORIZON", "AMAZON", "PLAY"]) {
    assert.match(preflight, new RegExp(`\\$${flavor}_EXISTS" = "false"`, "u"));
  }
  for (const credential of [
    "MAVEN_CENTRAL_USERNAME",
    "MAVEN_CENTRAL_PASSWORD",
    "GPG_KEY_CONTENTS",
    "SIGNING_KEY_ID",
    "SIGNING_PASSWORD",
  ]) {
    assert.match(preflight, new RegExp(`\\$${credential}`, "u"));
  }
  assert.equal(
    source.match(
      /Complete Maven Central and signing credentials are required before creating the release tag/gu,
    )?.length,
    1,
  );
  assert.doesNotMatch(source, /Skipping publish/u);
});

test("generated SBOMs preserve accepted release tag aliases", () => {
  for (const [componentId, config] of Object.entries(PACKAGE_CONFIG)) {
    for (const tag of config.tags("9.9.9")) {
      const document = buildSbom({
        componentId,
        version: "9.9.9",
        commit: stubCommit,
        generatorCommit: stubCommit,
        releaseTag: tag,
        timestamp: "2026-01-01T00:00:00.000Z",
        dependencies: [],
      });
      const properties = Object.fromEntries(
        document.metadata.component.properties.map((property) => [
          property.name,
          property.value,
        ]),
      );
      assert.equal(properties["openiap:release:tag"], tag, tag);
    }
  }
});

test("current generator supports the google-v1.3.0 release tree", async () => {
  const releaseCommit = "768dc142634a3f34e6a97b9eda4cdd9574d9c2ed";
  const generatorCommit = "f".repeat(40);
  const { document, directCount } = await generateSbom("google", {
    root: historicalGoogleRoot,
    commit: releaseCommit,
    generatorCommit,
    releaseTag: "google-v1.3.0",
    runGit: stubGit,
  });

  assert.equal(document.metadata.component.version, "1.3.0");
  assert.equal(directCount, 11);
  assert.deepEqual(
    document.components.map((component) => component.name),
    [
      "androidx.compose.runtime:runtime",
      "androidx.compose.ui:ui",
      "androidx.core:core-ktx",
      "androidx.lifecycle:lifecycle-runtime-ktx",
      "androidx.lifecycle:lifecycle-viewmodel-ktx",
      "com.android.billingclient:billing-ktx",
      "com.google.code.gson:gson",
      "com.meta.horizon.billingclient.api:horizon-billing-compatibility",
      "org.jetbrains.kotlin:kotlin-stdlib",
      "org.jetbrains.kotlinx:kotlinx-coroutines-android",
      "org.jetbrains.kotlinx:kotlinx-coroutines-core",
    ],
  );

  const releaseProperties = Object.fromEntries(
    document.metadata.component.properties.map((property) => [
      property.name,
      property.value,
    ]),
  );
  assert.equal(releaseProperties["openiap:release:tag"], "google-v1.3.0");
  assert.equal(releaseProperties["openiap:release:commit"], releaseCommit);

  const toolProperties = Object.fromEntries(
    document.metadata.tools.components[0].properties.map((property) => [
      property.name,
      property.value,
    ]),
  );
  assert.equal(toolProperties["openiap:generator:commit"], generatorCommit);
});

test("serial number is derived from release identity, not randomness", () => {
  const identity = {
    componentId: "expo",
    version: "5.3.0",
    commit: stubCommit,
  };
  const first = buildSbom({
    ...identity,
    timestamp: "2026-01-01T00:00:00.000Z",
    dependencies: [],
  });
  const second = buildSbom({
    ...identity,
    timestamp: "2026-01-01T00:00:00.000Z",
    dependencies: [],
  });
  assert.equal(first.serialNumber, second.serialNumber);
  assert.match(first.serialNumber, /^urn:uuid:[0-9a-f-]{36}$/u);

  const otherCommit = buildSbom({
    ...identity,
    commit: "1".repeat(40),
    timestamp: "2026-01-01T00:00:00.000Z",
    dependencies: [],
  });
  assert.notEqual(first.serialNumber, otherCommit.serialNumber);
});

test("a regenerated SBOM keeps its raised BOM version", () => {
  const versionFor = (componentId, version) =>
    buildSbom({
      componentId,
      version,
      commit: "0".repeat(40),
      timestamp: "2026-01-01T00:00:00.000Z",
      dependencies: [],
    }).version;
  assert.equal(versionFor("google", "3.3.0"), 2);
  assert.equal(versionFor("react-native", "16.3.1"), 2);
  assert.equal(versionFor("google", "3.4.0"), 1);
});

test("SBOM carries the metadata a release must be traceable by", () => {
  const document = buildSbom({
    componentId: "react-native",
    version: "16.3.0",
    commit: stubCommit,
    timestamp: "2026-01-01T00:00:00.000Z",
    dependencies: [],
  });

  assert.equal(document.bomFormat, "CycloneDX");
  assert.equal(document.specVersion, "1.6");

  const component = document.metadata.component;
  assert.equal(component.name, "react-native-iap");
  assert.equal(component.version, "16.3.0");
  assert.equal(component.purl, "pkg:npm/react-native-iap@16.3.0");

  const referenceTypes = component.externalReferences.map((ref) => ref.type);
  assert.ok(referenceTypes.includes("vcs"));
  assert.ok(referenceTypes.includes("distribution"));

  const properties = Object.fromEntries(
    component.properties.map((property) => [property.name, property.value]),
  );
  assert.equal(properties["openiap:release:commit"], stubCommit);
  assert.equal(properties["openiap:release:tag"], "react-native-iap-16.3.0");
  const toolProperties = Object.fromEntries(
    document.metadata.tools.components[0].properties.map((property) => [
      property.name,
      property.value,
    ]),
  );
  assert.equal(toolProperties["openiap:generator:commit"], stubCommit);
});

test("SBOM states its own licence, declared licences and unknown transitives", () => {
  const dependencies = [
    {
      name: "a",
      version: "1.0.0",
      purl: "pkg:npm/a@1.0.0",
      licenses: [{ license: { id: "MIT" } }],
    },
    {
      name: "b",
      version: "2.0.0",
      purl: "pkg:npm/b@2.0.0",
      licenses: [{ expression: "MIT OR Apache-2.0" }],
    },
  ];
  const build = (list) =>
    buildSbom({
      componentId: "react-native",
      version: "16.3.0",
      commit: stubCommit,
      timestamp: "2026-01-01T00:00:00.000Z",
      dependencies: list,
    });
  const document = build(dependencies);

  assert.deepEqual(document.metadata.licenses, [
    { license: { id: "CC0-1.0" } },
  ]);
  assert.deepEqual(document.metadata.component.licenses, [
    { license: { id: "MIT", acknowledgement: "declared" } },
  ]);
  assert.deepEqual(
    document.components.map((component) => component.licenses),
    [
      [{ license: { id: "MIT", acknowledgement: "declared" } }],
      [{ expression: "MIT OR Apache-2.0", acknowledgement: "declared" }],
    ],
  );
  // The input entries are shared with the caller and must stay as they were.
  assert.deepEqual(dependencies[0].licenses, [{ license: { id: "MIT" } }]);

  // A dependency's own dependencies are not resolved. An empty row would say
  // it has none, so only the root has a row and the composition says unknown.
  const refs = ["pkg:npm/a@1.0.0", "pkg:npm/b@2.0.0"];
  assert.deepEqual(document.dependencies, [
    { ref: "pkg:npm/react-native-iap@16.3.0", dependsOn: refs },
  ]);
  assert.deepEqual(document.compositions, [
    { aggregate: "unknown", dependencies: refs },
  ]);
  assert.equal("compositions" in build([]), false);

  const verify = (candidate) =>
    verifyPublishedSbom(JSON.stringify(candidate), {
      releaseTag: "react-native-iap-16.3.0",
      releaseCommit: stubCommit,
    });
  assert.equal(verify(document).version, "16.3.0");
  // Generator 1.0.0 wrote one empty row per component; those stay valid.
  const legacy = structuredClone(document);
  legacy.dependencies.push(...refs.map((ref) => ({ ref, dependsOn: [] })));
  assert.equal(verify(legacy).version, "16.3.0");
  legacy.dependencies.push({ ref: refs[0], dependsOn: [] });
  assert.throws(
    () => verify(legacy),
    /Duplicate published SBOM dependency row/u,
  );
});

test("published SBOM verification requires reproducible release evidence", () => {
  const generatorCommit = "1".repeat(40);
  const document = buildSbom({
    componentId: "react-native",
    version: "16.3.0",
    commit: stubCommit,
    generatorCommit,
    timestamp: "2026-01-01T00:00:00.000Z",
    dependencies: [],
  });
  const serialized = `${JSON.stringify(document, null, 2)}\n`;
  const digest = `sha256:${createHash("sha256").update(serialized).digest("hex")}`;

  assert.deepEqual(
    verifyPublishedSbom(serialized, {
      fileName: "/tmp/react-native-iap-16.3.0.cdx.json",
      releaseTag: "react-native-iap-16.3.0",
      releaseCommit: stubCommit,
      generatorCommit,
      digest,
    }),
    { componentId: "react-native", version: "16.3.0", generatorCommit },
  );

  const legacy = structuredClone(document);
  delete legacy.metadata.tools.components[0].properties;
  assert.throws(
    () =>
      verifyPublishedSbom(JSON.stringify(legacy), {
        fileName: "react-native-iap-16.3.0.cdx.json",
        releaseTag: "react-native-iap-16.3.0",
        releaseCommit: stubCommit,
      }),
    /openiap:generator:commit/u,
  );
  assert.throws(
    () =>
      verifyPublishedSbom(serialized, {
        fileName: "react-native-iap-16.3.0.cdx.json",
        releaseTag: "react-native-iap-16.3.0",
        releaseCommit: "2".repeat(40),
      }),
    /properties do not match/u,
  );
  assert.throws(
    () =>
      verifyPublishedSbom(serialized, {
        fileName: "react-native-iap-16.3.0.cdx.json",
        releaseTag: "react-native-iap-16.3.0",
        releaseCommit: stubCommit,
        digest: `sha256:${"0".repeat(64)}`,
      }),
    /digest/u,
  );
  assert.throws(
    () =>
      verifyPublishedSbom(serialized, {
        fileName: "react-native-iap-16.3.0.cdx.json",
        releaseTag: "react-native-iap-16.3.0",
        releaseCommit: stubCommit,
        digest: "",
      }),
    /Invalid published SBOM digest/u,
  );

  const missingAuthorName = structuredClone(document);
  missingAuthorName.metadata.authors = [{}];
  assert.throws(
    () =>
      verifyPublishedSbom(JSON.stringify(missingAuthorName), {
        fileName: "react-native-iap-16.3.0.cdx.json",
        releaseTag: "react-native-iap-16.3.0",
        releaseCommit: stubCommit,
      }),
    /author name/u,
  );

  const missingRootSupplier = structuredClone(document);
  delete missingRootSupplier.metadata.component.supplier;
  assert.throws(
    () =>
      verifyPublishedSbom(JSON.stringify(missingRootSupplier), {
        fileName: "react-native-iap-16.3.0.cdx.json",
        releaseTag: "react-native-iap-16.3.0",
        releaseCommit: stubCommit,
      }),
    /supplier name/u,
  );

  const incomplete = structuredClone(document);
  delete incomplete.components;
  assert.throws(
    () =>
      verifyPublishedSbom(JSON.stringify(incomplete), {
        fileName: "react-native-iap-16.3.0.cdx.json",
        releaseTag: "react-native-iap-16.3.0",
        releaseCommit: stubCommit,
      }),
    /components array/u,
  );
});

test("SBOM generator commit matches the verified workflow attestation", () => {
  const generatorCommit = "a".repeat(40);
  const document = buildSbom({
    componentId: "client-protocol",
    version: "9.9.9",
    commit: stubCommit,
    generatorCommit,
    releaseTag: "openiap-client-protocol-9.9.9",
    timestamp: "2026-01-01T00:00:00.000Z",
    dependencies: [],
  });
  const result = (
    commit,
    uri = "git+https://github.com/hyodotdev/openiap@refs/heads/main",
  ) => [
    {
      verificationResult: {
        statement: {
          predicate: {
            buildDefinition: {
              resolvedDependencies: [{ uri, digest: { gitCommit: commit } }],
            },
          },
        },
      },
    },
  ];
  const options = { repository: "hyodotdev/openiap", branch: "main" };

  assert.equal(
    verifySbomGeneratorAttestation(
      JSON.stringify(document),
      JSON.stringify(result(generatorCommit)),
      options,
    ),
    generatorCommit,
  );
  assert.throws(
    () =>
      verifySbomGeneratorAttestation(
        JSON.stringify(document),
        JSON.stringify(result("b".repeat(40))),
        options,
      ),
    /does not match attested source/u,
  );
  assert.throws(
    () =>
      verifySbomGeneratorAttestation(
        JSON.stringify(document),
        JSON.stringify(
          result(generatorCommit, "git+https://example.invalid/repo"),
        ),
        options,
      ),
    /found 0/u,
  );
});

test("generated SBOM version always matches the shipped manifest", async () => {
  for (const componentId of listComponentIds()) {
    const result = await generateSbom(componentId, {
      root: repoRoot,
      runGit: stubGit,
    });
    assert.equal(
      result.document.metadata.component.version,
      readComponentVersion(componentId, repoRoot),
      componentId,
    );
    assert.ok(result.fileName.endsWith(".cdx.json"), componentId);
  }
});

test("generated SBOMs never embed local filesystem paths", async () => {
  for (const componentId of listComponentIds()) {
    const { document } = await generateSbom(componentId, {
      root: repoRoot,
      runGit: stubGit,
    });
    const serialized = JSON.stringify(document);
    assert.doesNotMatch(serialized, /\/Users\//u, componentId);
    assert.doesNotMatch(serialized, /\/home\/[a-z]/u, componentId);
    assert.doesNotMatch(serialized, /\/tmp\//u, componentId);
  }
});

test("Gradle declarations are classified or fail closed", () => {
  assert.equal(isRuntimeGradleConfiguration("implementation"), true);
  assert.equal(isRuntimeGradleConfiguration("api"), true);
  assert.equal(isRuntimeGradleConfiguration("testImplementation"), false);
  assert.equal(
    isRuntimeGradleConfiguration("androidTestImplementation"),
    false,
  );
  assert.equal(isRuntimeGradleConfiguration("compileOnly"), false);
  assert.equal(isRuntimeGradleConfiguration("playCompileOnly"), false);
  assert.equal(isRuntimeGradleConfiguration("kaptImplementation"), false);
  assert.throws(
    () => isRuntimeGradleConfiguration("playApi"),
    /Unclassified Gradle dependency configuration/u,
  );
});

test("declared Gradle inventories cover every runtime configuration", () => {
  for (const configuration of [
    "implementation",
    "api",
    "runtimeOnly",
    "compile",
  ]) {
    GRADLE_COORDINATE_PATTERN.lastIndex = 0;
    assert.equal(
      GRADLE_COORDINATE_PATTERN.exec(
        `${configuration} "example:runtime:1.0.0"`,
      )?.[1],
      "example:runtime:1.0.0",
    );
    GRADLE_PROJECT_PATTERN.lastIndex = 0;
    assert.equal(
      GRADLE_PROJECT_PATTERN.exec(`${configuration} project(":runtime")`)?.[1],
      ":runtime",
    );
  }
  GRADLE_COORDINATE_PATTERN.lastIndex = 0;
  const coordinateCall = GRADLE_COORDINATE_PATTERN.exec(
    'api("example:runtime:1.0.0")',
  );
  assert.equal(
    coordinateCall?.[1] ?? coordinateCall?.[2],
    "example:runtime:1.0.0",
  );
  GRADLE_PROJECT_PATTERN.lastIndex = 0;
  assert.equal(
    GRADLE_PROJECT_PATTERN.exec('api(project(":runtime"))')?.[1],
    ":runtime",
  );
  GRADLE_COORDINATE_PATTERN.lastIndex = 0;
  const singleQuoted = GRADLE_COORDINATE_PATTERN.exec(
    "api 'example:runtime:1.0.0'",
  );
  assert.equal(singleQuoted?.[1] ?? singleQuoted?.[2], "example:runtime:1.0.0");
  for (const configuration of ["compileOnly", "testImplementation"]) {
    GRADLE_COORDINATE_PATTERN.lastIndex = 0;
    assert.equal(
      GRADLE_COORDINATE_PATTERN.test(
        `${configuration} "example:build-only:1.0.0"`,
      ),
      false,
    );
  }
});

test("split Android core local builds inventory their published fallback", (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-gradle-core-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const manifest = "build.gradle.kts";
  writeFileSync(
    resolve(scratch, manifest),
    `
    val openiapGoogleVersion = "4.0.0-rc.1"
    dependencies {
      val localCoreProject = findProject(":openiap-core")
      if (localCoreProject != null) {
        implementation(project(":openiap-core"))
      } else {
        implementation("io.github.hyochan.openiap:openiap-core:$openiapGoogleVersion")
      }
      implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
    }
  `,
  );
  assert.deepEqual(
    extractGradle(scratch, { manifest }).map((entry) => entry.name),
    [
      "io.github.hyochan.openiap:openiap-core",
      "org.jetbrains.kotlinx:kotlinx-coroutines-android",
    ],
  );
  writeFileSync(
    resolve(scratch, manifest),
    'dependencies { implementation(project(":openiap-core")); implementation("io.github.hyochan.openiap:openiap-google:3.6.3") }',
  );
  assert.throws(
    () => extractGradle(scratch, { manifest }),
    /lacks its published fallback/u,
  );
});

test("an unmodelled Gradle coordinate fails instead of silently vanishing", (t) => {
  assert.throws(
    () => parseMavenCoordinate("com.example:lib:$unknownVersion"),
    /Unresolved Maven coordinate/u,
  );
  assert.throws(
    () => parseMavenCoordinate("com.example:lib:1.0.0:sources"),
    /Unsupported Maven coordinate/u,
  );

  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-gradle-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    'dependencies { implementation(group = "com.example", name = "lib", version = "1.0.0") }\n',
  );
  assert.throws(
    () => extractGradle(scratch, { manifest: "build.gradle.kts" }),
    /Unsupported Gradle dependency declaration/u,
  );
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    "dependencies { customRuntime(libs.example) }\n",
  );
  assert.throws(
    () => extractGradle(scratch, { manifest: "build.gradle.kts" }),
    /Unsupported version-catalog dependency/u,
  );
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    'dependencies { implementation(project(":unexpected")) }\n',
  );
  assert.throws(
    () => extractGradle(scratch, { manifest: "build.gradle.kts" }),
    /Unsupported Gradle dependency declaration/u,
  );
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    'dependencies { implementation(project(":openiap")) }\n',
  );
  assert.throws(
    () => extractGradle(scratch, { manifest: "build.gradle.kts" }),
    /lacks its published fallback/u,
  );
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    'dependencies { customRuntime(group = "com.example", name = "lib", version = "1.0.0") }\n',
  );
  assert.throws(
    () => extractGradle(scratch, { manifest: "build.gradle.kts" }),
    /Unclassified Gradle dependency configuration/u,
  );
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    'dependencies { if (enabled == true) customRuntime("com.example:lib:1.0.0") }\n',
  );
  assert.throws(
    () => extractGradle(scratch, { manifest: "build.gradle.kts" }),
    /Unclassified Gradle dependency configuration/u,
  );
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    'dependencies { while (enabled) { implementation("real:dependency:2.0.0") } }\n',
  );
  assert.deepEqual(
    extractGradle(scratch, { manifest: "build.gradle.kts" }).map(
      (entry) => entry.name,
    ),
    ["real:dependency"],
  );
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    "android { compileSdk(libs.versions.compileSdk.get()) }\n" +
      'dependencies { // implementation("fake:comment:1.0.0")\n' +
      '  implementation("real:dependency:2.0.0")\n}\n',
  );
  assert.deepEqual(extractGradle(scratch, { manifest: "build.gradle.kts" }), [
    {
      name: "real:dependency",
      purl: "pkg:maven/real/dependency@2.0.0",
      version: "2.0.0",
    },
  ]);
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    'buildscript { dependencies { classpath("build:plugin:1.0.0") } }\n' +
      'dependencies { implementation("real:dependency:2.0.0") }\n',
  );
  assert.deepEqual(
    extractGradle(scratch, { manifest: "build.gradle.kts" }).map(
      (entry) => entry.name,
    ),
    ["real:dependency"],
  );
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    'subprojects { dependencies { implementation("hidden:dependency:1.0.0") } }\n' +
      'dependencies { implementation("real:dependency:2.0.0") }\n',
  );
  assert.throws(
    () => extractGradle(scratch, { manifest: "build.gradle.kts" }),
    /Unsupported nested dependencies block/u,
  );
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    'dependencies { implementation("real:dependency:2.0.0") { exclude(group = "fake") } }\n',
  );
  assert.deepEqual(
    extractGradle(scratch, { manifest: "build.gradle.kts" }).map(
      (entry) => entry.name,
    ),
    ["real:dependency"],
  );
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    'dependencies { customContainer("value") { implementation("hidden:dependency:1.0.0") } }\n',
  );
  assert.throws(
    () => extractGradle(scratch, { manifest: "build.gradle.kts" }),
    /Unclassified Gradle dependency configuration/u,
  );
  writeFileSync(
    resolve(scratch, "build.gradle.kts"),
    'dependencies { constraints { implementation("constraint:only:3.0.0") }\n' +
      '  implementation("real:dependency:2.0.0")\n}\n',
  );
  assert.deepEqual(
    extractGradle(scratch, { manifest: "build.gradle.kts" }).map(
      (entry) => entry.name,
    ),
    ["real:dependency"],
  );
});

test("published metadata matches the consumer-visible artifacts", async () => {
  const google = await generateSbom("google", {
    root: repoRoot,
    runGit: stubGit,
  });
  const googleNames = google.document.components.map((entry) => entry.name);
  assert.equal(google.directCount, 17);
  assert.ok(googleNames.includes("org.jetbrains.kotlin:kotlin-stdlib"));
  assert.ok(
    googleNames.includes(
      "com.meta.horizon.billingclient.api:horizon-billing-compatibility",
    ),
  );
  assert.ok(googleNames.includes("com.amazon.device:amazon-appstore-sdk"));
  assert.ok(
    googleNames.includes("io.github.hyochan.openiap:openiap-google-horizon"),
  );
  assert.ok(
    googleNames.includes("io.github.hyochan.openiap:openiap-google-amazon"),
  );

  const kmp = await generateSbom("kmp", { root: repoRoot, runGit: stubGit });
  const kmpNames = kmp.document.components.map((entry) => entry.name);
  assert.equal(kmp.directCount, 9);
  assert.ok(kmpNames.includes("openiap"));
  assert.ok(kmpNames.includes("io.github.hyochan.openiap:openiap-google"));
  assert.ok(
    kmpNames.includes("io.github.hyochan.openiap:openiap-google-horizon"),
  );
  assert.ok(
    kmpNames.includes("io.github.hyochan.openiap:openiap-google-amazon"),
  );
  assert.ok(kmpNames.includes("org.jetbrains.kotlin:kotlin-stdlib"));
  assert.ok(kmpNames.includes("org.jetbrains.kotlinx:kotlinx-datetime"));
  assert.ok(!kmpNames.some((name) => name.endsWith("-jvm")));

  const maui = await generateSbom("maui", { root: repoRoot, runGit: stubGit });
  assert.equal(maui.directCount, 25);
  assert.ok(
    maui.document.components.some(
      (entry) => entry.name === "io.github.hyochan.openiap:openiap-core",
    ),
  );
  assert.ok(maui.document.components.some((entry) => entry.name === "openiap"));
  assert.ok(
    maui.document.components.some(
      (entry) => entry.name === "io.github.hyochan.openiap:openiap-google",
    ),
  );
  assert.ok(
    !maui.document.components.some((entry) =>
      entry.name.includes("Serialization"),
    ),
  );
  for (const [name] of mauiDependencies) {
    const dependency = maui.document.components.find(
      (entry) => entry.name === name,
    );
    assert.equal(dependency?.scope, "optional", name);
    assert.deepEqual(
      Object.fromEntries(
        dependency.properties.map((property) => [
          property.name,
          property.value,
        ]),
      ),
      {
        "openiap:platform": "android",
        "openiap:target-framework": "net10.0-android36.0",
      },
      name,
    );
  }
});

test("published metadata parsers reject unsupported dependencies", () => {
  assert.throws(
    () =>
      parseMavenPom(
        "<project><dependencies><dependency><groupId>g</groupId>" +
          "<artifactId>a</artifactId></dependency></dependencies></project>",
        { url: "fixture.pom", version: "1.0.0" },
      ),
    /Incomplete runtime dependency/u,
  );
  assert.throws(
    () =>
      parseNugetNuspec(
        '<package><metadata><dependencies><dependency id="A" /></dependencies></metadata></package>',
        { url: "fixture.nuspec" },
      ),
    /Incomplete published NuGet dependency/u,
  );
  assert.throws(
    () =>
      parseNugetNuspec(
        '<package><metadata><dependencies><group targetFramework="net10.0-android36.0">' +
          '<dependency id="A" version="1.0.0" /></group>' +
          '<dependency id="B" version="2.0.0" /></dependencies></metadata></package>',
        { url: "fixture.nuspec" },
      ),
    /Mixed grouped and ungrouped NuGet dependencies/u,
  );
  assert.deepEqual(
    parseNugetNuspec(
      '<package><metadata><dependencies><!-- <dependency id="Fake" version="1.0.0" /> -->' +
        '<group targetFramework="net10.0-ios26.0" /></dependencies></metadata></package>',
      { url: "fixture.nuspec" },
    ),
    [],
  );
  for (const malformed of [
    "<package><metadata><dependencies><!-- nested <!-- -->" +
      '<dependency id="Fake" version="1.0.0" /></dependencies></metadata></package>',
    "<package><metadata><dependencies><!-- unterminated</dependencies></metadata></package>",
    '<package><metadata><dependencies>]]><dependency id="Fake" version="1.0.0" />' +
      "</dependencies></metadata></package>",
  ]) {
    assert.throws(
      () =>
        parseNugetNuspec(malformed, {
          url: "fixture.nuspec",
        }),
      /is not well-formed XML/u,
    );
  }

  // A stray `-->` is not malformed: XML excludes only `]]>` from character
  // data. The document genuinely declares this dependency, so read it.
  assert.deepEqual(
    parseNugetNuspec(
      '<package><metadata><dependencies>--><dependency id="Real" version="1.0.0" />' +
        "</dependencies></metadata></package>",
      { url: "fixture.nuspec" },
    ).map((entry) => entry.name),
    ["Real"],
  );
  assert.throws(
    () =>
      parseMavenPom(mavenPom([["g", "a", "1.0.0", "unclassified"]]), {
        url: "fixture.pom",
        version: "1.0.0",
      }),
    /Unsupported Maven scope/u,
  );
  assert.throws(
    () =>
      parseMavenPom(
        "<project><profiles><profile><dependencies><dependency>" +
          "<groupId>g</groupId><artifactId>a</artifactId>" +
          "<version>1.0.0</version></dependency></dependencies>" +
          "</profile></profiles></project>",
        { url: "fixture.pom", version: "1.0.0" },
      ),
    /Unsupported profiled Maven dependency/u,
  );
});

test("published metadata fetches retry transport failures", async () => {
  let attempts = 0;
  const result = await fetchPublishedText("https://example.com/package.pom", {
    fetcher: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("temporary DNS failure");
      return "<project />";
    },
    retryDelays: [0],
    wait: async () => {},
  });

  assert.equal(result, "<project />");
  assert.equal(attempts, 2);
});

test("missing published metadata has a dedicated error type", async () => {
  assert.equal(PUBLISHED_METADATA_UNAVAILABLE_EXIT_CODE, 75);
  await assert.rejects(
    () =>
      extractDirectDependencies(
        repoRoot,
        {
          kind: "maven-pom",
          coordinate: "example:package",
          repositories: ["https://example.com/maven"],
        },
        { version: "1.0.0", fetchText: async () => null },
      ),
    (error) => error instanceof PublishedMetadataUnavailableError,
  );
});

test("pub dependencies exclude the Flutter SDK itself", () => {
  const pubSource = COMPONENTS.flutter.source.sources.find(
    (source) => source.kind === "pub",
  );
  const dependencies = extractPub(repoRoot, pubSource);
  assert.deepEqual(
    dependencies.map((entry) => entry.name),
    ["http", "meta", "platform"],
  );
  assert.deepEqual(
    dependencies.map((entry) => entry.version),
    ["^1.2.0", "^1.11.0", ">=3.1.4 <3.2.0"],
  );
  assert.ok(
    dependencies.every((entry) =>
      entry.purl.endsWith(`@${encodeURIComponent(entry.version)}`),
    ),
  );
});

test("framework SBOMs include every shipped native runtime contract", async () => {
  const conformance = await generateSbom("conformance", {
    root: repoRoot,
    runGit: stubGit,
  });
  assert.deepEqual(conformance.document.components, []);

  const openIapNativeNames = [
    "openiap",
    "io.github.hyochan.openiap:openiap-core",
    "io.github.hyochan.openiap:openiap-google",
    "io.github.hyochan.openiap:openiap-google-amazon",
    "io.github.hyochan.openiap:openiap-google-horizon",
  ];
  const expectedByComponent = {
    expo: [...openIapNativeNames, "ExpoModulesCore", "OnsideKit"],
    flutter: [
      ...openIapNativeNames,
      "androidx.annotation:annotation",
      "org.jetbrains.kotlinx:kotlinx-coroutines-android",
    ],
    "react-native": [
      ...openIapNativeNames,
      "React-Core",
      "React-jsi",
      "React-callinvoker",
      "com.facebook.react:react-native",
      "com.google.android.gms:play-services-base",
      "org.jetbrains.kotlinx:kotlinx-coroutines-android",
      "react-native-nitro-modules",
    ],
  };
  for (const [componentId, expectedNames] of Object.entries(
    expectedByComponent,
  )) {
    const { document } = await generateSbom(componentId, {
      root: repoRoot,
      runGit: stubGit,
    });
    const actualNames = new Set(
      document.components.map((component) => component.name),
    );
    for (const expectedName of expectedNames) {
      assert.ok(
        actualNames.has(expectedName),
        `${componentId}: ${expectedName}`,
      );
    }
    assert.ok(
      document.metadata.component.properties.some(
        (property) =>
          property.name === "openiap:sbom:aggregation" &&
          property.value === "release-variants",
      ),
      componentId,
    );
  }

  const expo = await generateSbom("expo", { root: repoRoot, runGit: stubGit });
  const onside = expo.document.components.find(
    (component) => component.name === "OnsideKit",
  );
  assert.equal(onside.scope, "optional");
  assert.ok(
    onside.properties.some(
      (property) =>
        property.name === "openiap:dependency:optional" &&
        property.value === "true",
    ),
  );

  const godot = await generateSbom("godot", {
    root: repoRoot,
    runGit: stubGit,
  });
  for (const name of ["SwiftGodotRuntime", "SwiftGodotRuntime-macOS"]) {
    const binary = godot.document.components.find(
      (component) => component.name === name,
    );
    assert.match(binary.version, /^[0-9a-f]{64}$/u);
    assert.deepEqual(binary.hashes, [
      { alg: "SHA-256", content: binary.version },
    ]);
    assert.equal(binary.supplier.name, "Miguel de Icaza");
    assert.equal(binary.licenses[0].license.id, "MIT");
  }
  // Its POM names two developers and no organization, so no one supplier.
  const coreSupplier = (document) =>
    document.components.find(
      (component) =>
        component.name === "io.github.hyochan.openiap:openiap-core",
    ).supplier.name;
  assert.equal(coreSupplier(godot.document), "OpenIAP");
  // The reviewed group only fills silence: a supplier the registry states wins.
  const enriched = await generateSbom("godot", {
    root: repoRoot,
    runGit: stubGit,
    withLicenses: true,
    lookupMetadata: async (entry) =>
      entry.name.endsWith(":openiap-core")
        ? { supplier: "From The POM" }
        : null,
  });
  assert.equal(coreSupplier(enriched.document), "From The POM");

  const kmp = await generateSbom("kmp", { root: repoRoot, runGit: stubGit });
  for (const component of kmp.document.components.filter(
    (entry) =>
      entry.name === "openiap" ||
      entry.name.startsWith("io.github.hyochan.openiap:openiap-google"),
  )) {
    assert.equal(component.supplier.name, "OpenIAP", component.name);
    assert.equal(component.licenses[0].license.id, "MIT", component.name);
  }

  for (const name of ["ExpoModulesCore", "OnsideKit"]) {
    const component = expo.document.components.find(
      (entry) => entry.name === name,
    );
    assert.equal(component.licenses[0].license.id, "MIT", name);
    assert.ok(component.supplier.name, name);
  }

  const reactNative = await generateSbom("react-native", {
    root: repoRoot,
    runGit: stubGit,
  });
  const playServicesBase = reactNative.document.components.find(
    (component) =>
      component.name === "com.google.android.gms:play-services-base",
  );
  assert.equal(playServicesBase.supplier.name, "Google LLC");
  assert.deepEqual(playServicesBase.licenses, [
    {
      license: {
        name: "Android Software Development Kit License",
        acknowledgement: "declared",
      },
    },
  ]);
});

test("declared native dependency inventory fails closed on manifest drift", async (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-declared-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  writeFileSync(resolve(scratch, "manifest.gradle"), "dependencies {}\n");

  await assert.rejects(
    () =>
      extractDirectDependencies(scratch, {
        kind: "declared",
        manifest: "manifest.gradle",
        dependencies: [
          {
            ecosystem: "maven",
            group: "example",
            artifact: "runtime",
            version: "1.0.0",
            marker: "example:runtime:",
          },
        ],
      }),
    /Missing dependency declaration/u,
  );

  const pattern = /^\s*implementation\s+"([^"]+)"/gmu;
  writeFileSync(
    resolve(scratch, "manifest.gradle"),
    '// implementation "example:runtime:1.0.0"\n',
  );
  await assert.rejects(
    () =>
      extractDirectDependencies(scratch, {
        kind: "declared",
        manifest: "manifest.gradle",
        inventories: [
          {
            file: "manifest.gradle",
            pattern,
            expected: ["example:runtime:1.0.0"],
          },
        ],
        dependencies: [],
      }),
    /Unmodelled dependency declaration/u,
  );

  writeFileSync(
    resolve(scratch, "manifest.gradle"),
    'implementation "example:runtime:1.0.0"\n' +
      'implementation "example:unmodelled:2.0.0"\n',
  );
  await assert.rejects(
    () =>
      extractDirectDependencies(scratch, {
        kind: "declared",
        manifest: "manifest.gradle",
        inventories: [
          {
            file: "manifest.gradle",
            pattern,
            expected: ["example:runtime:1.0.0"],
          },
        ],
        dependencies: [],
      }),
    /example:unmodelled:2\.0\.0/u,
  );
});

test("declared property versions and aggregate scopes are order independent", async (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-declared-merge-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  writeFileSync(resolve(scratch, "required.txt"), "dependency required\n");
  writeFileSync(resolve(scratch, "optional.txt"), "dependency optional\n");
  writeFileSync(
    resolve(scratch, "gradle.properties"),
    "  runtimeVersion : 1.0.0\n",
  );

  const dependency = (optional) => ({
    ecosystem: "maven",
    group: "example",
    artifact: "runtime",
    version: { file: "gradle.properties", property: "runtimeVersion" },
    marker: `dependency ${optional ? "optional" : "required"}`,
    optional,
  });
  const source = (optional) => ({
    kind: "declared",
    manifest: optional ? "optional.txt" : "required.txt",
    dependencies: [dependency(optional)],
  });
  for (const sources of [
    [source(true), source(false)],
    [source(false), source(true)],
  ]) {
    const [entry] = await extractDirectDependencies(scratch, {
      kind: "aggregate",
      sources,
    });
    assert.equal(entry.version, "1.0.0");
    assert.equal(entry.scope, "required");
    assert.equal(
      (entry.properties ?? []).some(
        (property) => property.name === "openiap:dependency:optional",
      ),
      false,
    );
  }
});

test("resolver output adds transitive entries without losing direct ones", () => {
  const direct = [{ name: "a", version: "1.0.0", purl: "pkg:maven/g/a@1.0.0" }];
  const merged = mergeResolved(direct, [
    { name: "a", version: "1.0.0", purl: "pkg:maven/g/a@1.0.0" },
    { name: "b", version: "2.0.0", purl: "pkg:maven/g/b@2.0.0" },
  ]);

  assert.equal(merged.length, 2);
  assert.equal(merged.find((e) => e.name === "a").transitive, undefined);
  assert.equal(merged.find((e) => e.name === "b").transitive, true);
  assert.throws(
    () => mergeResolved(direct, [{ name: "missing-version" }]),
    /Incomplete resolved dependency/u,
  );
});

test("a registry license only becomes an SPDX id when it really is one", () => {
  // Downstream tooling treats `license.id` as authoritative, so an unrecognised
  // string must degrade to a free-text name rather than be asserted as SPDX.
  assert.deepEqual(normalizeLicense("MIT"), { license: { id: "MIT" } });
  assert.deepEqual(
    normalizeLicense("The Apache Software License, Version 2.0"),
    {
      license: { id: "Apache-2.0" },
    },
  );
  assert.deepEqual(normalizeLicense("MIT AND Apache-2.0"), {
    expression: "MIT AND Apache-2.0",
  });
  assert.deepEqual(
    normalizeLicense("Android Software Development Kit License"),
    {
      license: { name: "Android Software Development Kit License" },
    },
  );
  // A compound expression with an unknown operand is not a valid SPDX
  // expression, so it stays free text.
  assert.deepEqual(normalizeLicense("MIT AND Some-Proprietary-Thing"), {
    license: { name: "MIT AND Some-Proprietary-Thing" },
  });
  assert.equal(normalizeLicense(""), null);
  assert.equal(normalizeLicense(undefined), null);
});

const pubFetcher = (tags, publisherId) => async (url) =>
  url.includes("/score")
    ? JSON.stringify({ tags })
    : publisherId === null
      ? null
      : JSON.stringify({ publisherId });

const lookupPub = (tags, publisherId = "dart.dev") =>
  generatorTesting.lookupComponentMetadata(
    { name: "http", version: "^1.2.0", purl: "pkg:pub/http@%5E1.2.0" },
    { fetcher: pubFetcher(tags, publisherId) },
  );

test("pub.dev licences come from score tags that resolve to an SPDX id", async () => {
  // pub.dev states the licence as a score tag rather than a metadata field,
  // alongside classification tags that are not licences.
  assert.deepEqual(
    await lookupPub([
      "license:bsd-3-clause",
      "license:fsf-libre",
      "license:osi-approved",
    ]),
    { license: { license: { id: "BSD-3-Clause" } }, supplier: "dart.dev" },
  );
});

test("a pub.dev tag that is not a licence never becomes one", async () => {
  // osi-approved and fsf-libre resolve to no known SPDX id, so they drop out
  // on their own rather than needing a list of tags to ignore.
  assert.deepEqual(
    await lookupPub(["license:osi-approved", "license:fsf-libre"]),
    {
      supplier: "dart.dev",
    },
  );
  assert.deepEqual(await lookupPub([]), {
    supplier: "dart.dev",
  });
});

test("two declared pub.dev licences yield none rather than a guess", async () => {
  assert.deepEqual(await lookupPub(["license:mit", "license:bsd-3-clause"]), {
    supplier: "dart.dev",
  });
  // The same licence stated twice is still one licence.
  assert.deepEqual(await lookupPub(["license:mit", "license:mit"]), {
    license: { license: { id: "MIT" } },
    supplier: "dart.dev",
  });
});

test("a pub.dev publisher lookup failure does not discard the licence", async () => {
  assert.deepEqual(await lookupPub(["license:mit"], null), {
    license: { license: { id: "MIT" } },
  });

  // A malformed publisher body used to throw into the outer catch, which
  // returned null and lost a licence the score document had already stated.
  assert.deepEqual(
    await generatorTesting.lookupComponentMetadata(
      { name: "http", version: "^1.2.0", purl: "pkg:pub/http@%5E1.2.0" },
      {
        fetcher: async (url) =>
          url.includes("/score")
            ? JSON.stringify({ tags: ["license:mit"] })
            : "not json at all",
      },
    ),
    { license: { license: { id: "MIT" } } },
  );
});

const lookupNuspec = (body) =>
  generatorTesting.lookupComponentMetadata(
    { name: "X", version: "1.0.0", purl: "pkg:nuget/X@1.0.0" },
    {
      fetcher: async () => `<package><metadata>${body}</metadata></package>`,
    },
  );

test("a nuspec copyright is recorded rather than discarded", async () => {
  const found = await lookupNuspec(
    '<license type="expression">MIT</license>' +
      "<copyright>Copyright \u00a9 Example 2026</copyright>",
  );
  assert.equal(found.copyright, "Copyright \u00a9 Example 2026");
  assert.deepEqual(found.license, { license: { id: "MIT" } });
});

test("a licence url with no SPDX id becomes an external reference", async () => {
  // CycloneDX requires a licence object to carry an id or a name, so a bare
  // url cannot travel as one without failing schema validation.
  const found = await lookupNuspec(
    "<licenseUrl>https://example.test/LICENSE</licenseUrl>",
  );
  assert.equal(found.license, undefined);
  assert.equal(found.licenseUrl, "https://example.test/LICENSE");
});

test("NuGet's deprecated licence-url placeholder states nothing", async () => {
  // Recording it would assert terms that the placeholder explicitly does not
  // carry. The copyright beside it is still real and is kept.
  const found = await lookupNuspec(
    '<license type="file">LICENSE.md</license>' +
      "<licenseUrl>https://aka.ms/deprecateLicenseUrl</licenseUrl>" +
      "<copyright>\u00a9 Microsoft Corporation.</copyright>",
  );
  assert.equal(found.license, undefined);
  assert.equal(found.copyright, "\u00a9 Microsoft Corporation.");
});

test("a nuspec licence file is referenced where nuget.org serves it", async () => {
  const found = await generatorTesting.lookupComponentMetadata(
    {
      name: "Xamarin.Example",
      version: "1.2.3",
      purl: "pkg:nuget/Xamarin.Example@1.2.3",
    },
    {
      fetcher: async () =>
        '<package><metadata><license type="file">LICENSE.md</license>' +
        "<licenseUrl>https://aka.ms/deprecateLicenseUrl</licenseUrl>" +
        "</metadata></package>",
    },
  );
  assert.deepEqual(found, {
    licenseUrl: "https://www.nuget.org/packages/Xamarin.Example/1.2.3/License",
  });

  // The placeholder alone still states nothing.
  assert.equal(
    await lookupNuspec(
      "<licenseUrl>https://aka.ms/deprecateLicenseUrl</licenseUrl>",
    ),
    null,
  );
});

test("a POM names its supplier under developers when it has no organization", async () => {
  const look = (body) =>
    generatorTesting.lookupComponentMetadata(
      { name: "g:a", version: "1.0", purl: "pkg:maven/g/a@1.0" },
      { fetcher: async () => `<project>${body}</project>` },
    );
  const developers = (...entries) =>
    `<developers>${entries.map((entry) => `<developer>${entry}</developer>`).join("")}</developers>`;

  assert.deepEqual(
    await look(
      developers(
        "<name>Kotlin Team</name><organization>JetBrains</organization>",
        "<name>Someone Else</name><organization>JetBrains</organization>",
      ),
    ),
    { supplier: "JetBrains" },
  );
  assert.deepEqual(await look(developers("<name>Amazon Appstore</name>")), {
    supplier: "Amazon Appstore",
  });
  assert.deepEqual(
    await look(
      developers(
        "<name>Jo</name><organization>Example Org</organization>",
        "<name>Sam</name>",
      ),
    ),
    { supplier: "Example Org" },
  );
  // <organization> is the publisher's own statement and wins.
  assert.deepEqual(
    await look(
      "<organization><name>Example Org</name></organization>" +
        developers("<name>Jo</name><organization>Other</organization>"),
    ),
    { supplier: "Example Org" },
  );
  // Several organizations, or several unaffiliated people, name no one
  // supplier; picking one would be a guess.
  assert.equal(
    await look(
      developers(
        "<organization>One</organization>",
        "<organization>Two</organization>",
      ),
    ),
    null,
  );
  assert.equal(
    await look(developers("<name>hyo.dev</name>", "<name>hyochan</name>")),
    null,
  );
});

test("an npm range is looked up at its lower bound", async () => {
  const requested = [];
  const look = (version) =>
    generatorTesting.lookupComponentMetadata(
      { name: "yaml", version, purl: `pkg:npm/yaml@${version}` },
      {
        fetcher: async (url) => {
          requested.push(url);
          return JSON.stringify({ license: "ISC", author: { name: "Eemeli" } });
        },
      },
    );
  const found = {
    license: { license: { id: "ISC" } },
    supplier: "Eemeli",
  };

  assert.deepEqual(await look("^2.9.0"), found);
  assert.deepEqual(await look(">=0.36.5"), found);
  assert.deepEqual(await look("~1.4.0"), found);
  assert.deepEqual(await look("1.2.3-rc.1"), found);
  assert.deepEqual(requested, [
    "https://registry.npmjs.org/yaml/2.9.0",
    "https://registry.npmjs.org/yaml/0.36.5",
    "https://registry.npmjs.org/yaml/1.4.0",
    "https://registry.npmjs.org/yaml/1.2.3-rc.1",
  ]);
  // A range with no single lower bound is not looked up at all.
  assert.equal(await look("*"), null);
  assert.equal(await look(">=1.0.0 <2.0.0"), null);
  assert.equal(requested.length, 4);
});

test("a reviewed Maven group names the supplier its POMs leave out", () => {
  const entry = (purl, supplier) => ({
    name: "x",
    version: "1.0",
    purl,
    ...(supplier ? { supplier } : {}),
  });
  const { withReviewedSupplier } = generatorTesting;

  assert.equal(
    withReviewedSupplier(entry("pkg:maven/com.android.billingclient/billing@9"))
      .supplier,
    "Google LLC",
  );
  assert.equal(
    withReviewedSupplier(
      entry("pkg:maven/io.github.hyochan.openiap/openiap-core@4.4.1"),
    ).supplier,
    "OpenIAP",
  );
  // A value already reviewed for this dependency is kept.
  assert.equal(
    withReviewedSupplier(
      entry("pkg:maven/com.google.android.play/integrity@1", "Reviewed"),
    ).supplier,
    "Reviewed",
  );
  // A longer group and another ecosystem are not this group.
  for (const purl of [
    "pkg:maven/com.android.billingclient.extra/billing@9",
    "pkg:npm/com.android.billingclient@9",
  ]) {
    assert.equal("supplier" in withReviewedSupplier(entry(purl)), false);
  }
});

test("registry metadata never guesses suppliers or replaces reviewed values", async () => {
  const lookedUp = await generatorTesting.lookupComponentMetadata(
    {
      name: "com.google.android.gms:play-services-base",
      version: "18.10.0",
      purl: "pkg:maven/com.google.android.gms/play-services-base@18.10.0",
    },
    {
      fetcher: async () =>
        "<project><licenses><license><name>Android Software Development Kit License</name></license></licenses></project>",
    },
  );
  assert.deepEqual(lookedUp, {
    license: {
      license: { name: "Android Software Development Kit License" },
    },
  });

  const reviewed = {
    name: "com.google.android.gms:play-services-base",
    version: "18.10.0",
    purl: "pkg:maven/com.google.android.gms/play-services-base@18.10.0",
    licenses: [
      { license: { name: "Android Software Development Kit License" } },
    ],
    supplier: "Google LLC",
  };
  const [enriched] = await generatorTesting.attachRegistryMetadata([reviewed], {
    lookup: async () => ({
      license: { license: { id: "MIT" } },
      supplier: "com.google.android.gms",
    }),
  });
  assert.deepEqual(enriched, reviewed);
});

test("a POM licence is recorded only when the declarations agree", async () => {
  const look = (body) =>
    generatorTesting.lookupComponentMetadata(
      {
        name: "g:a",
        version: "1.0",
        purl: "pkg:maven/g/a@1.0",
      },
      { fetcher: async () => body },
    );

  // Taking the first <name> after <licenses> silently chose one of two
  // declarations. Maven defines them as alternatives, so the pair is recorded
  // as an expression rather than narrowed — see the alternatives test below.
  assert.deepEqual(
    await look(
      "<project><licenses><license><name>MIT</name></license>" +
        "<license><name>Apache-2.0</name></license></licenses></project>",
    ),
    { license: { expression: "MIT OR Apache-2.0" } },
  );

  // An error page that merely contains the tags is not a declaration by this
  // artifact.
  assert.equal(
    await look("<html><licenses><name>MIT</name></licenses></html>"),
    null,
  );

  assert.deepEqual(
    await look(
      "<project><licenses><license><name>MIT</name></license></licenses></project>",
    ),
    { license: { license: { id: "MIT" } } },
  );
});

test("a long-form target framework moniker is valid", () => {
  const { parseNugetNuspec } = dependencyTesting;
  const context = {
    url: "https://api.nuget.org/v3-flatcontainer/x/1/x.nuspec",
  };
  const nuspec = (framework) =>
    `<package><metadata><id>X</id><dependencies>` +
    `<group targetFramework="${framework}">` +
    `<dependency id="Dep" version="1.0.0" /></group>` +
    `</dependencies></metadata></package>`;

  // `.NETStandard2.0` is the long spelling of `netstandard2.0`. Requiring the
  // first character to be alphanumeric threw the whole document away, and
  // microsoft.maui.controls — which this repository depends on — uses it.
  for (const framework of [
    ".NETStandard2.0",
    ".NETFramework4.7.2",
    "net9.0",
    "net9.0-windows10.0.19041",
  ]) {
    assert.equal(
      parseNugetNuspec(nuspec(framework), context).length,
      1,
      framework,
    );
  }

  // A `<group>` with no targetFramework is the fallback group, which NuGet's
  // own reference documents and its official example uses.
  assert.equal(
    parseNugetNuspec(
      `<package><metadata><id>X</id><dependencies>` +
        `<group><dependency id="A" version="1.0.0"/></group>` +
        `<group targetFramework="net9.0"><dependency id="B" version="1.0.0"/></group>` +
        `</dependencies></metadata></package>`,
      context,
    ).length,
    2,
  );

  // A dependency is optional only when every group carrying it is
  // framework-scoped, whichever order the document lists them in.
  const scoped = (first, second) =>
    parseNugetNuspec(
      `<package><metadata><id>X</id><dependencies>${first}${second}` +
        `</dependencies></metadata></package>`,
      context,
    )[0].scope;
  const tfm = `<group targetFramework="net9.0"><dependency id="A" version="1"/></group>`;
  const other = `<group targetFramework="net8.0"><dependency id="A" version="1"/></group>`;
  const fallback = `<group><dependency id="A" version="1"/></group>`;
  assert.equal(scoped(tfm, fallback), undefined);
  assert.equal(scoped(fallback, tfm), undefined);
  assert.equal(scoped(tfm, other), "optional");

  for (const framework of ["net 9.0", "-net9.0"]) {
    assert.throws(
      () => parseNugetNuspec(nuspec(framework), context),
      /target framework/u,
    );
  }
});

test("the XML reader refuses documents that are not well-formed", () => {
  const { parseNugetNuspec } = dependencyTesting;
  const context = {
    url: "https://api.nuget.org/v3-flatcontainer/x/1/x.nuspec",
  };

  // A repeated attribute silently overwrote the first, so `id="A" id="B"` was
  // read as B. The rest are ordinary well-formedness rules a regex cannot see.
  for (const body of [
    `<package><metadata><dependencies><dependency id="A" id="B" version="1"/></dependencies></metadata></package>`,
    `<package><metadata><id>A &bogus; B</id></metadata></package>`,
    `<package><metadata><id>A & B</id></metadata></package>`,
    `<package><metadata><dependencies><dependency id="x < y" version="1"/></dependencies></metadata></package>`,
    // `&#65A;` is not a decimal reference; truncating it to 65 substituted data
    // for a document the reader should have refused.
    `<package><metadata><id>&#65A;</id></metadata></package>`,
    `<package><!-- a -- b --><metadata><id>X</id></metadata></package>`,
  ]) {
    assert.throws(
      () => parseNugetNuspec(body, context),
      /is not well-formed XML/u,
      `accepted ${JSON.stringify(body.slice(0, 40))}`,
    );
  }

  // The predefined entities and numeric references still decode.
  assert.deepEqual(
    parseNugetNuspec(
      `<package><metadata><id>A &amp; B &#66;</id><dependencies><dependency id="A" version="1"/></dependencies></metadata></package>`,
      context,
    ).map((entry) => entry.name),
    ["A"],
  );
});

test("an unusable licence URL still counts as a declaration", async () => {
  // Dropping it outright turned "MIT and something else" into a bare MIT
  // claim — the guess security/SBOM.md forbids.
  const look = (body) =>
    generatorTesting.lookupComponentMetadata(
      { name: "g:a", version: "1", purl: "pkg:maven/g/a@1" },
      { fetcher: async () => body },
    );
  assert.equal(
    await look(
      `<project><licenses><license><name>MIT</name></license>` +
        `<license><url>https://x.test/My License</url></license></licenses></project>`,
    ),
    null,
  );
  assert.deepEqual(
    await look(
      `<project><licenses><license><name>MIT</name></license></licenses></project>`,
    ),
    { license: { license: { id: "MIT" } } },
  );
});

test("a licence URL that is not a valid IRI is dropped", async () => {
  // CycloneDX types externalReferences.url as an iri-reference, so a registry
  // value carrying whitespace fails whole-document schema validation at
  // release time. Emitting nothing is the safe answer: the licence was already
  // absent, and an invalid reference blocks the release.
  const look = (body, purl) =>
    generatorTesting.lookupComponentMetadata(
      { name: "X", version: "1", purl },
      { fetcher: async () => body },
    );

  assert.equal(
    await look(
      `<project><licenses><license><url>https://example.com/My License</url></license></licenses></project>`,
      "pkg:maven/g/a@1",
    ),
    null,
  );
  assert.equal(
    await look(
      `<package><metadata><id>X</id><licenseUrl>see LICENSE.md</licenseUrl></metadata></package>`,
      "pkg:nuget/X@1",
    ),
    null,
  );
  assert.equal(
    (
      await look(
        `<package><metadata><id>X</id><licenseUrl>https://x.test/L</licenseUrl></metadata></package>`,
        "pkg:nuget/X@1",
      )
    ).licenseUrl,
    "https://x.test/L",
  );
});

test("several declared licences are alternatives, not a discard", async () => {
  const look = (body) =>
    generatorTesting.lookupComponentMetadata(
      { name: "a", version: "1", purl: "pkg:maven/g/a@1" },
      { fetcher: async () => body },
    );
  const project = (...licenses) =>
    `<project><licenses>${licenses.join("")}</licenses></project>`;
  const license = (name, url) =>
    `<license>${name ? `<name>${name}</name>` : ""}${url ? `<url>${url}</url>` : ""}</license>`;

  // Maven's model descriptor: "If multiple licenses are listed, it is assumed
  // that the user can select any of them, not that they must accept all."
  assert.deepEqual(
    await look(
      project(
        license("MIT", "https://x.test/M"),
        license("Apache-2.0", "https://x.test/A"),
      ),
    ),
    { license: { expression: "MIT OR Apache-2.0" } },
  );

  // An operand this reader cannot name leaves the set unstatable. Narrowing to
  // the ones it could read would turn "MIT or something else" into bare MIT.
  assert.equal(
    await look(project(license("MIT"), license("Weird Corp EULA v3"))),
    null,
  );
  // A bare URL is a declaration with no id, so the set is unstatable too — and
  // a URL this reader cannot use is still that declaration.
  assert.equal(
    await look(project(license("MIT"), license(null, "https://x.test/A"))),
    null,
  );
  assert.equal(
    await look(project(license("MIT"), license(null, "https://x.test/A B"))),
    null,
  );
});

test("a licence known only by URL is an external reference", async () => {
  // CycloneDX requires a licence object to carry an id or a name, so
  // `{license: {url}}` fails schema validation and would block a release.
  const look = (body, purl) =>
    generatorTesting.lookupComponentMetadata(
      { name: "X", version: "1", purl },
      { fetcher: async () => body },
    );

  assert.equal(
    (
      await look(
        `<package><metadata><id>X</id><licenseUrl>https://x.test/L</licenseUrl></metadata></package>`,
        "pkg:nuget/X@1",
      )
    ).licenseUrl,
    "https://x.test/L",
  );
  assert.equal(
    (
      await look(
        `<project><licenses><license><url>https://x.test/L</url></license></licenses></project>`,
        "pkg:maven/g/a@1",
      )
    ).licenseUrl,
    "https://x.test/L",
  );

  // It reaches the component as an externalReferences entry, never a licence.
  const [component] = await generatorTesting.attachRegistryMetadata(
    [{ name: "X", version: "1", purl: "pkg:nuget/X@1" }],
    { lookup: async () => ({ licenseUrl: "https://x.test/L" }) },
  );
  assert.equal(component.licenses, undefined);
  assert.deepEqual(component.externalReferences, [
    { url: "https://x.test/L", type: "license" },
  ]);
});

test("a nuspec copyright is read from the metadata element", async () => {
  // Reading the raw text recorded a commented-out value as the artifact's
  // attribution, which would publish a false statement in the SBOM.
  const look = (body) =>
    generatorTesting.lookupComponentMetadata(
      { name: "X", version: "1", purl: "pkg:nuget/X@1" },
      { fetcher: async () => body },
    );
  assert.deepEqual(
    await look(
      `<package><metadata><id>X</id><!-- <copyright>Fake</copyright> --><copyright>Real</copyright></metadata></package>`,
    ),
    { copyright: "Real" },
  );
});

test("a declaration must be a DOCTYPE, before the root", () => {
  const { parseNugetNuspec, parseMavenPom } = dependencyTesting;
  const context = { url: "fixture" };

  // Skipping any `<!Name …>` accepted junk inside the root and a DOCTYPE after
  // it, and the callers read that success as structural validation.
  for (const body of [
    "<package><metadata><!garbage><id>X</id></metadata></package>",
    "<package><metadata><id>X</id></metadata></package><!DOCTYPE x>",
    // Before the root, but not a DOCTYPE — the only declaration this reads.
    "<!ENTITY x 'y'><package><metadata><id>X</id></metadata></package>",
  ]) {
    assert.throws(
      () => parseNugetNuspec(body, context),
      /is not well-formed XML/u,
      `accepted ${JSON.stringify(body.slice(0, 40))}`,
    );
  }

  // A DOCTYPE in its legal position is fine — Maven Central serves POMs with
  // one.
  assert.deepEqual(
    parseMavenPom(
      '<?xml version="1.0"?><!DOCTYPE project><project><modelVersion>4.0.0</modelVersion></project>',
      context,
    ),
    [],
  );
});

test("a dependencies container below a wrapper is refused", () => {
  const { parseNugetNuspec } = dependencyTesting;
  // `<files><dependencies>…</dependencies></files>` is well-formed XML that a
  // direct-child check does not see, so it read as "declares none".
  assert.throws(
    () =>
      parseNugetNuspec(
        "<package><metadata><id>X</id></metadata><files><dependencies>" +
          '<dependency id="Hidden" version="1"/></dependencies></files></package>',
        { url: "fixture" },
      ),
    /<dependencies> outside <metadata>/u,
  );
});

test("a duplicate container is refused, not silently half-read", () => {
  const { parseMavenPom, parseNugetNuspec } = dependencyTesting;
  const context = { url: "fixture" };

  // Reading only the first container dropped everything the second declared.
  assert.throws(
    () =>
      parseMavenPom(
        "<project><dependencies/><dependencies><dependency><groupId>g</groupId>" +
          "<artifactId>a</artifactId><version>1</version></dependency></dependencies></project>",
        context,
      ),
    /Multiple <dependencies> elements/u,
  );
  assert.throws(
    () =>
      parseNugetNuspec(
        "<package><metadata><id>X</id></metadata><metadata><dependencies>" +
          '<dependency id="Hidden" version="1"/></dependencies></metadata></package>',
        context,
      ),
    /Multiple <metadata> elements/u,
  );
});

test("a POM is read from its structure, not its text", () => {
  const { parseMavenPom } = dependencyTesting;
  const context = { url: "https://repo1.maven.org/maven2/g/a/1/a-1.pom" };

  // The published httpmime 4.5.6 POM carries a commented-out dependency with
  // no version. Reading the raw text threw `Incomplete runtime dependency` on
  // a document Maven Central actually serves.
  assert.deepEqual(
    parseMavenPom(
      `<project><dependencies>
        <!-- <dependency><groupId>g</groupId><artifactId>old</artifactId></dependency> -->
        <dependency><groupId>g</groupId><artifactId>a</artifactId><version>1.0</version></dependency>
      </dependencies></project>`,
      context,
    ).map((entry) => entry.name),
    ["g:a"],
  );

  // The opening tag is not literally `<dependency>` when it carries whitespace.
  assert.deepEqual(
    parseMavenPom(
      `<project><dependencies><dependency >
        <groupId>g</groupId><artifactId>a</artifactId><version>1.0</version>
      </dependency></dependencies></project>`,
      context,
    ).map((entry) => entry.name),
    ["g:a"],
  );
});

test("a published POM body that is not a POM fails closed", () => {
  const { parseMavenPom } = dependencyTesting;
  const context = { url: "https://repo1.maven.org/maven2/g/a/1/a-1.pom" };

  // fetchText accepts any 200 body. Without a structural check these parse as
  // "declares no dependencies" and publish an incomplete inventory.
  for (const body of [
    "<html><body>CDN warming</body></html>",
    "<project><modelVersion>4.0.0</modelVersion>",
    "",
  ]) {
    assert.throws(
      () => parseMavenPom(body, context),
      /is not (?:well-formed XML|a POM)/u,
      `accepted ${JSON.stringify(body.slice(0, 24))}`,
    );
  }

  assert.deepEqual(
    parseMavenPom(
      "<project><modelVersion>4.0.0</modelVersion></project>",
      context,
    ),
    [],
  );
});

test("registry license lookup is opt-in while reviewed metadata stays offline", async () => {
  const { document } = await generateSbom("google", {
    root: repoRoot,
    runGit: stubGit,
  });
  assert.ok(document.components.length > 0);
  assert.equal(
    document.components.find(
      (component) => component.name === "org.jetbrains.kotlin:kotlin-stdlib",
    ).licenses,
    undefined,
  );
  for (const name of [
    "io.github.hyochan.openiap:openiap-google-horizon",
    "io.github.hyochan.openiap:openiap-google-amazon",
  ]) {
    const component = document.components.find((entry) => entry.name === name);
    assert.equal(component.licenses[0].license.id, "MIT", name);
    assert.equal(component.supplier.name, "OpenIAP", name);
  }
});

test("VEX statements are validated, and absent by default", (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-vex-"));
  const vexDir = resolve(scratch, "security/vex");
  mkdirSync(vexDir, { recursive: true });
  t.after(() => rmSync(scratch, { recursive: true, force: true }));

  // No file is the normal state and must not be an error.
  assert.deepEqual(readVexStatements(scratch, "google"), []);

  const write = (body) =>
    writeFileSync(resolve(vexDir, "google.json"), JSON.stringify(body));

  write({
    vulnerabilities: [
      {
        id: "CVE-2026-0001",
        affects: [{ ref: "pkg:maven/g/a@1.0.0" }],
        analysis: { state: "not_affected", justification: "code_not_present" },
      },
    ],
  });
  assert.equal(readVexStatements(scratch, "google").length, 1);

  write({ vulnerabilities: [{ id: "CVE-2026-0002", analysis: {} }] });
  assert.throws(() => readVexStatements(scratch, "google"), /expected one of/u);

  // "not affected" with no stated reason is not reviewable.
  write({
    vulnerabilities: [
      { id: "CVE-2026-0003", analysis: { state: "not_affected" } },
    ],
  });
  assert.throws(
    () => readVexStatements(scratch, "google"),
    /without a justification or detail/u,
  );

  write({ vulnerabilities: [{ analysis: { state: "in_triage" } }] });
  assert.throws(() => readVexStatements(scratch, "google"), /without an id/u);
});

test("each component's declared licence matches what it publishes", async () => {
  // A wrong licence is worse than a missing one: it is confident and it is
  // consumed by compliance tooling. kmp-iap ships Apache-2.0 while the rest of
  // the repository is MIT, so the SBOM must not blanket-assert MIT.
  const declared = async (componentId) => {
    const { document } = await generateSbom(componentId, {
      root: repoRoot,
      runGit: stubGit,
    });
    return document.metadata.component.licenses[0].license.id;
  };

  assert.equal(await declared("kmp"), "Apache-2.0");
  for (const componentId of [
    "apple",
    "expo",
    "crosstive",
    "react-native",
    "conformance",
  ]) {
    assert.equal(await declared(componentId), "MIT", componentId);
  }

  // The npm components state it in their own manifest; keep the two in step.
  for (const [componentId, manifest] of [
    ["expo", "libraries/expo-iap/package.json"],
    ["crosstive", "libraries/crosstive-iap/modules/iap/package.json"],
    ["react-native", "libraries/react-native-iap/package.json"],
    ["conformance", "packages/conformance/package.json"],
  ]) {
    const pkg = JSON.parse(readFileSync(resolve(repoRoot, manifest), "utf8"));
    assert.equal(await declared(componentId), pkg.license, componentId);
  }

  // kmp declares Apache-2.0 in its POM block; fail if that ever diverges.
  const kmpBuild = readFileSync(
    resolve(repoRoot, "libraries/kmp-iap/library/build.gradle.kts"),
    "utf8",
  );
  assert.match(kmpBuild, /Apache-2\.0|Apache License 2\.0/u);
});

test("each released component carries a package-local licence", () => {
  for (const [componentId, component] of Object.entries(COMPONENTS)) {
    const directory = resolve(repoRoot, component.directory);
    assert.ok(
      existsSync(resolve(directory, "LICENSE")) ||
        existsSync(resolve(directory, "LICENSE.md")),
      `${componentId} has no package-local licence`,
    );
  }
});

test("a VEX statement must point at a component this SBOM contains", () => {
  const dependencies = [
    { name: "a", version: "1.0.0", purl: "pkg:maven/g/a@1.0.0" },
  ];
  const base = {
    componentId: "google",
    version: "3.3.0",
    commit: stubCommit,
    timestamp: "2026-01-01T00:00:00.000Z",
    dependencies,
  };

  const good = buildSbom({
    ...base,
    vulnerabilities: [
      {
        id: "CVE-2026-0001",
        affects: [{ ref: "pkg:maven/g/a@1.0.0" }],
        analysis: { state: "not_affected", justification: "code_not_present" },
      },
    ],
  });
  assert.equal(good.vulnerabilities.length, 1);

  assert.throws(
    () =>
      buildSbom({
        ...base,
        vulnerabilities: [
          {
            id: "CVE-2026-0002",
            affects: [{ ref: "pkg:maven/g/typo@9.9.9" }],
            analysis: { state: "exploitable" },
          },
        ],
      }),
    /is not a component of/u,
  );
});

test("an SBOM with no analysed vulnerabilities omits the section", () => {
  const document = buildSbom({
    componentId: "google",
    version: "3.3.0",
    commit: stubCommit,
    timestamp: "2026-01-01T00:00:00.000Z",
    dependencies: [],
  });
  // An empty array would read as "checked, none found", which is a stronger
  // claim than the absence of analysis.
  assert.equal("vulnerabilities" in document, false);
});

test("every component is reachable from the root of the dependency graph", () => {
  // A transitive entry missing from `dependsOn` would still appear under
  // `components`, but a consumer walking the graph from the root would never
  // reach it. Standard CycloneDX tooling uses the graph, not our property.
  const document = buildSbom({
    componentId: "google",
    version: "3.3.0",
    commit: stubCommit,
    timestamp: "2026-01-01T00:00:00.000Z",
    dependencies: [
      { name: "a", version: "1.0.0", purl: "pkg:maven/g/a@1.0.0" },
      {
        name: "b",
        version: "2.0.0",
        purl: "pkg:maven/g/b@2.0.0",
        transitive: true,
      },
    ],
  });

  const root = document.dependencies.find(
    (entry) => entry.ref === document.metadata.component.purl,
  );
  assert.deepEqual(root.dependsOn, [
    "pkg:maven/g/a@1.0.0",
    "pkg:maven/g/b@2.0.0",
  ]);
  assert.equal(document.components.length, 2);

  // The transitive marker stays a property, so the distinction is not lost.
  const transitive = document.components.find((c) => c.name === "b");
  assert.deepEqual(transitive.properties, [
    { name: "openiap:sbom:relationship", value: "transitive" },
  ]);
});

test("coverage continuity reports mid-train gaps the latest-only scan misses", () => {
  // findMissingLatestSbomTags stops at the newest release per component, so a
  // gap behind it becomes permanent. This is that gap.
  const releases = [
    {
      tag_name: "godot-iap-3.3.0",
      published_at: "2026-01-01T00:00:00Z",
      draft: false,
      prerelease: false,
      assets: [{ name: "godot-iap-3.3.0.cdx.json" }],
    },
    {
      tag_name: "godot-iap-3.4.0",
      published_at: "2026-02-01T00:00:00Z",
      draft: false,
      prerelease: false,
      assets: [],
    },
    {
      tag_name: "godot-iap-3.5.0",
      published_at: "2026-03-01T00:00:00Z",
      draft: false,
      prerelease: false,
      assets: [{ name: "godot-iap-3.5.0.cdx.json" }],
    },
  ];
  assert.deepEqual(findMissingLatestSbomTags(releases), []);
  assert.deepEqual(
    findMissingCoverageTags(releases, {
      floors: { godot: "godot-iap-3.3.0" },
      components: ["godot"],
    }),
    ["godot-iap-3.4.0"],
  );
});

test("the coverage floor is a version, not a publish date", () => {
  // Releases are not published in version order: a patch on an older line
  // lands after a newer minor, and recreating a release moves its timestamp.
  // Comparing dates exempted newer versions published early and reported older
  // ones published late — both the opposite of the documented rule.
  const release = (tag, at, hasSbom) => ({
    tag_name: tag,
    published_at: at,
    draft: false,
    prerelease: false,
    assets: hasSbom ? [{ name: `${tag}.cdx.json` }] : [],
  });

  // 3.4.0 is above the 3.3.0 floor, so its missing SBOM is a gap even though
  // it was published first.
  assert.deepEqual(
    findMissingCoverageTags(
      [
        release("godot-iap-3.4.0", "2026-01-01T00:00:00Z", false),
        release("godot-iap-3.3.0", "2026-01-15T00:00:00Z", true),
      ],
      { floors: { godot: "godot-iap-3.3.0" }, components: ["godot"] },
    ),
    ["godot-iap-3.4.0"],
  );

  // 3.2.1 is below the floor, so it is exempt even though it was published
  // after it.
  assert.deepEqual(
    findMissingCoverageTags(
      [
        release("godot-iap-3.3.0", "2026-01-01T00:00:00Z", true),
        release("godot-iap-3.2.1", "2026-02-01T00:00:00Z", false),
      ],
      { floors: { godot: "godot-iap-3.3.0" }, components: ["godot"] },
    ),
    [],
  );
});

test("releases before a component's coverage floor are not gaps", () => {
  const releases = [
    {
      tag_name: "godot-iap-3.2.0",
      published_at: "2025-12-01T00:00:00Z",
      draft: false,
      prerelease: false,
      assets: [],
    },
    {
      tag_name: "godot-iap-3.3.0",
      published_at: "2026-01-01T00:00:00Z",
      draft: false,
      prerelease: false,
      assets: [{ name: "godot-iap-3.3.0.cdx.json" }],
    },
  ];
  assert.deepEqual(
    findMissingCoverageTags(releases, {
      floors: { godot: "godot-iap-3.3.0" },
      components: ["godot"],
    }),
    [],
  );
});

test("every released component is anchored to a floor", () => {
  // "Covered from its first release" cannot be proved from a list that might
  // be missing that release: a response holding only conformance 2.0.0
  // satisfied a floorless component while 1.0.0 and 1.0.1 were absent.
  assert.equal(SBOM_COVERAGE_FLOOR.conformance, "openiap-conformance-1.0.0");
  assert.equal(
    SBOM_COVERAGE_FLOOR["commerce-protocol"],
    "openiap-commerce-protocol-0.1.0",
  );
  const releases = [
    {
      tag_name: "openiap-conformance-1.0.0",
      published_at: "2026-01-01T00:00:00Z",
      draft: false,
      prerelease: false,
      assets: [],
    },
  ];
  assert.deepEqual(
    findMissingCoverageTags(releases, {
      floors: {},
      components: ["conformance"],
    }),
    ["openiap-conformance-1.0.0"],
  );
});

test("a floor missing from the release list fails loudly", () => {
  // A truncated page would otherwise narrow the scan in silence.
  assert.throws(
    () =>
      findMissingCoverageTags(
        [
          {
            tag_name: "godot-iap-3.4.0",
            published_at: "2026-02-01T00:00:00Z",
            draft: false,
            prerelease: false,
            assets: [{ name: "godot-iap-3.4.0.cdx.json" }],
          },
          {
            tag_name: "godot-iap-3.5.0",
            published_at: "2026-03-01T00:00:00Z",
            draft: false,
            prerelease: false,
            assets: [{ name: "godot-iap-3.5.0.cdx.json" }],
          },
        ],
        { floors: { godot: "godot-iap-3.3.0" }, components: ["godot"] },
      ),
    /coverage floor godot-iap-3\.3\.0 for godot is not in the release list/,
  );
});

test("the defaults refuse a list that omits any component", () => {
  // The injectable parameters exist for focused fixtures. Production callers
  // take the defaults, and a component missing from the list entirely must not
  // be skipped — the other two commands infer their components from the same
  // list, so nothing else would notice it was never checked. This holds for a
  // floorless component as much as a floored one.
  assert.throws(
    () =>
      findMissingCoverageTags([
        {
          tag_name: "godot-iap-3.3.0",
          published_at: "2026-01-01T00:00:00Z",
          draft: false,
          prerelease: false,
          assets: [{ name: "godot-iap-3.3.0.cdx.json" }],
        },
      ]),
    /(?:coverage floor .+ is not in the release list|no releases for .+ in the release list)/u,
  );
});

test("a POM licence is read from the document, not its text", async () => {
  const look = (body) =>
    generatorTesting.lookupComponentMetadata(
      { name: "g:a", version: "1.0", purl: "pkg:maven/g/a@1.0" },
      { fetcher: async () => body },
    );

  // A licence inside a comment is not a declaration.
  assert.equal(
    await look(
      "<project><!-- <licenses><license><name>MIT</name></license></licenses> --></project>",
    ),
    null,
  );

  // Nor is a <project> nested inside an error page.
  assert.equal(
    await look(
      "<html><project><licenses><license><name>MIT</name></license></licenses></project></html>",
    ),
    null,
  );

  assert.deepEqual(
    await look(
      "<project><licenses><license><name>MIT</name></license></licenses></project>",
    ),
    { license: { license: { id: "MIT" } } },
  );
});

test("a coverage floor must belong to its own component", () => {
  // A floor naming another component's tag satisfies the presence check while
  // the component it is supposed to cover has no release in the list at all.
  assert.throws(
    () =>
      findMissingCoverageTags(
        [
          {
            tag_name: "google-9.0.0",
            published_at: "2026-01-01T00:00:00Z",
            draft: false,
            prerelease: false,
            assets: [{ name: "google-9.0.0.cdx.json" }],
          },
        ],
        { floors: { godot: "google-9.0.0" }, components: ["godot"] },
      ),
    /belongs to google, not godot/u,
  );
});

test("every coverage floor names a real component", () => {
  for (const componentId of Object.keys(SBOM_COVERAGE_FLOOR)) {
    assert.ok(
      generatorTesting.COMPONENTS[componentId],
      `${componentId} is not a released component`,
    );
  }
});

test("the godot SBOM matches the dependency contract the addon ships", async () => {
  // GodotIap.gdap is what a consumer's Gradle resolves; the SBOM is what the
  // release tells an auditor it ships. Both are derived from the same version
  // sources but by different code, so nothing stopped them diverging.
  const gdap = readFileSync(
    resolve(
      repoRoot,
      "libraries/godot-iap/addons/godot-iap/android/GodotIap.gdap",
    ),
    "utf8",
  );
  const remote = gdap.match(/^remote=\[(.*)\]$/m);
  assert.ok(remote, "GodotIap.gdap declares no remote dependency list");
  const nativeVersions = JSON.parse(
    readFileSync(resolve(repoRoot, "openiap-versions.json"), "utf8"),
  );
  const declared = [
    ...[...remote[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]),
    `io.github.hyochan.openiap:openiap-core:${nativeVersions.google}`,
  ].sort();

  // withLicenses is off, so this resolves from committed manifests only.
  const { document } = await generateSbom("godot", { root: repoRoot });
  const fromSbom = (document.components ?? [])
    .filter((component) => component.purl?.startsWith("pkg:maven/"))
    .map((component) => `${component.name}:${component.version}`)
    .sort();

  assert.deepEqual(
    fromSbom,
    declared,
    "the godot SBOM and GodotIap.gdap disagree about the shipped Android dependencies",
  );
});

test("a published body that is not a nuspec fails closed", () => {
  // fetchText accepts any 200, so an error page or a truncated response used
  // to parse as "declares no dependencies". For an aggregate source such as
  // maui that silently halved the inventory while the workflow's
  // components-are-non-empty gate still passed on the other source.
  const { parseNugetNuspec } = dependencyTesting;
  const context = {
    url: "https://api.nuget.org/v3-flatcontainer/x/1/x.nuspec",
  };
  for (const body of [
    "<html><body>404 Not Found</body></html>",
    "",
    "<package><metad",
    // Truncated mid-document: both opening tags are present, so requiring
    // them alone was not enough to tell this from "declares no dependencies".
    '<package><metadata><id>X</id><dependencies><dependency id="A" version="1.0.0"',
    // An error page that happens to use both words.
    "<html>package metadata not found</html>",
    // Closes <package> but never </metadata>: the document ended early, so an
    // empty <dependencies> here is truncation, not a package with none.
    "<package><metadata><dependencies></dependencies></package>",
    // Ends mid-dependency-list.
    '<package><metadata><dependencies><dependency id="A" version="1.0" /></package>',
  ]) {
    assert.throws(
      () => parseNugetNuspec(body, context),
      /is not (?:well-formed XML|a nuspec)/u,
      `accepted ${JSON.stringify(body.slice(0, 24))}`,
    );
  }

  // A real nuspec that declares no dependencies still means none.
  assert.deepEqual(
    parseNugetNuspec(
      "<package><metadata><id>X</id></metadata></package>",
      context,
    ),
    [],
  );
  assert.deepEqual(
    parseNugetNuspec(
      "<package><metadata><id>X</id><dependencies /></metadata></package>",
      context,
    ),
    [],
  );
});

test("a <dependencies> element is read through its attributes, or fails loudly", () => {
  const { parseNugetNuspec } = dependencyTesting;
  const context = {
    url: "https://api.nuget.org/v3-flatcontainer/x/1/x.nuspec",
  };

  // The nuspec schema puts no attributes on this element, but XML permits them
  // and a namespace declaration is the obvious one. Matching only the bare tag
  // read a package that declares dependencies as one that declares none.
  assert.deepEqual(
    parseNugetNuspec(
      `<package><metadata><id>X</id>
        <dependencies xmlns="http://schemas.microsoft.com/packaging/2013/05/nuspec.xsd">
          <dependency id="A" version="1.0.0" />
        </dependencies></metadata></package>`,
      context,
    ),
    [{ name: "A", version: "1.0.0", purl: "pkg:nuget/A@1.0.0" }],
  );

  // Present but unreadable is not the same as absent.
  assert.throws(
    () =>
      parseNugetNuspec(
        `<package><metadata><id>X</id><dependencies>
          <dependency id="A" version="1.0.0" />
        </metadata></package>`,
        context,
      ),
    /(?:well-formed XML|<dependencies> outside <metadata>)/u,
  );
});

test("CDATA outside the root element is not a document", () => {
  const { parseNugetNuspec } = dependencyTesting;
  // An error page prefixed to a real document would otherwise be ignored and
  // the rest accepted as this package's metadata.
  assert.throws(
    () =>
      parseNugetNuspec("<![CDATA[error]]><package><metadata/></package>", {
        url: "https://api.nuget.org/v3-flatcontainer/x/1/x.nuspec",
      }),
    /is not well-formed XML/u,
  );
});

test("a nuspec must nest, not merely contain the four tags", () => {
  const { parseNugetNuspec } = dependencyTesting;
  const context = {
    url: "https://api.nuget.org/v3-flatcontainer/x/1/x.nuspec",
  };

  // Every one of the four tags is present, in the wrong order. Testing for
  // them independently accepted this and read it as "declares no dependencies".
  assert.throws(
    () => parseNugetNuspec("<package><metadata></package></metadata>", context),
    /is not (?:well-formed XML|a nuspec)/u,
  );

  // Dependencies are declared inside <metadata>. A block outside it is not
  // this package's inventory, and must not be silently ignored either.
  assert.throws(
    () =>
      parseNugetNuspec(
        `<package><metadata><id>X</id></metadata>
          <dependencies><dependency id="A" version="1.0.0" /></dependencies>
        </package>`,
        context,
      ),
    /(?:well-formed XML|<dependencies> outside <metadata>)/u,
  );
});

test("Commerce Protocol SBOM identity follows the release manifest across the npm rename", async () => {
  for (const name of [
    "openiap-commerce-protocol",
    "@hyodotdev/openiap-commerce-protocol",
  ]) {
    const root = mkdtempSync(resolve(tmpdir(), "openiap-commerce-identity-"));
    const manifest = resolve(root, "specs/commerce-protocol/package.json");
    mkdirSync(dirname(manifest), { recursive: true });
    writeFileSync(
      manifest,
      JSON.stringify({ name, version: "0.1.0", license: "MIT" }),
    );
    try {
      const tag = `${name.startsWith("@") ? "hyodotdev-" : ""}openiap-commerce-protocol-0.1.0`;
      const { document, fileName } = await generateSbom("commerce-protocol", {
        root,
        runGit: stubGit,
        releaseTag: tag,
      });
      assert.equal(fileName, "openiap-commerce-protocol-0.1.0.cdx.json");
      assert.equal(document.metadata.component.name, name);
      assert.equal(
        document.metadata.component.purl,
        `pkg:npm/${name.replaceAll("@", "%40")}@0.1.0`,
      );
      assert.deepEqual(componentFromTag(tag), {
        componentId: "commerce-protocol",
        version: "0.1.0",
      });
      const options = {
        fileName,
        releaseTag: tag,
        releaseCommit: stubCommit,
        commercePackageName: name,
      };
      assert.doesNotThrow(() =>
        verifyPublishedSbom(JSON.stringify(document), options),
      );
      assert.throws(
        () =>
          verifyPublishedSbom(JSON.stringify(document), {
            ...options,
            commercePackageName: name.startsWith("@")
              ? "openiap-commerce-protocol"
              : "@hyodotdev/openiap-commerce-protocol",
          }),
        /identity does not match/,
      );
      assert.throws(
        () =>
          verifyPublishedSbom(JSON.stringify(document), {
            ...options,
            commercePackageName: undefined,
          }),
        /Unknown Commerce Protocol package name/,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("new scoped packages retain safe SBOM filenames and verifiable release identities", async () => {
  for (const [id, name, prefix] of [
    [
      "client-protocol",
      "@hyodotdev/openiap-client-protocol",
      "openiap-client-protocol",
    ],
    ["cli", "@hyodotdev/openiap", "openiap"],
    ["web", "@hyodotdev/openiap-web", "openiap-web"],
  ]) {
    const { document, fileName } = await generateSbom(id, {
      root: repoRoot,
      runGit: stubGit,
    });
    const version = document.metadata.component.version;
    const tag = `${prefix}-${version}`;
    assert.equal(document.metadata.component.name, name);
    assert.equal(
      document.metadata.component.purl,
      `pkg:npm/%40hyodotdev/${prefix}@${version}`,
    );
    assert.equal(fileName, `${prefix}-${version}.cdx.json`);
    assert.deepEqual(componentFromTag(tag), { componentId: id, version });
    assert.doesNotThrow(() =>
      verifyPublishedSbom(JSON.stringify(document), {
        fileName,
        releaseTag: tag,
        releaseCommit: stubCommit,
      }),
    );
  }
});

test("the web and Windows SBOMs list the dependencies their packages publish", async () => {
  const listed = async (id) => {
    const { document } = await generateSbom(id, {
      root: repoRoot,
      runGit: stubGit,
    });
    return document.components.map(({ name, version }) => [name, version]);
  };
  const protocol = JSON.parse(
    readFileSync(resolve(repoRoot, "specs/client/package.json"), "utf8"),
  );
  assert.deepEqual(await listed("web"), [
    [protocol.name, `^${protocol.version}`],
  ]);
  assert.deepEqual(await listed("win"), [
    ["windows", "^0.62"],
    ["windows-collections", "^0.3"],
  ]);
});

test("the Cargo reader refuses a dependency it cannot version", () => {
  const root = mkdtempSync(resolve(tmpdir(), "openiap-cargo-"));
  try {
    for (const entry of [
      'local = { path = "../local" }',
      "local.workspace = true",
    ]) {
      writeFileSync(
        resolve(root, "Cargo.toml"),
        `[dependencies]\n${entry}\n\n[dev-dependencies]\nskipped = "1"\n`,
      );
      assert.throws(
        () => extractCargo(root, { manifest: "Cargo.toml" }),
        /Unsupported Cargo dependency/,
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("pub version ranges lose YAML quoting without losing constraint bounds", () => {
  const root = mkdtempSync(resolve(tmpdir(), "openiap-pub-constraints-"));
  try {
    for (const value of ['">=3.1.4 <3.2.0"', "'>=3.1.4 <3.2.0'"]) {
      writeFileSync(
        resolve(root, "pubspec.yaml"),
        `dependencies:\n  platform: ${value}\n`,
      );
      const [dependency] = extractPub(root, { manifest: "pubspec.yaml" });
      assert.equal(dependency.version, ">=3.1.4 <3.2.0");
      assert.equal(dependency.purl, "pkg:pub/platform@%3E%3D3.1.4%20%3C3.2.0");
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("SDK resolver inventories retain legacy declarations and reject missing or extra dependencies", async (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-resolver-sbom-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const manifest = "libraries/expo-iap/android/build.gradle";
  mkdirSync(dirname(resolve(scratch, manifest)), { recursive: true });
  const source = COMPONENTS.expo.source.sources.find(
    (entry) => entry.kind === "declared" && entry.dependencies.length === 0,
  );
  const call =
    "openIapAddStoreDependencies('api', googleVersionString, ':openiap-google')";
  const write = (body) =>
    writeFileSync(resolve(scratch, manifest), `dependencies {\n${body}\n}\n`);
  write(call);
  assert.deepEqual(await extractDirectDependencies(scratch, source), []);
  for (const body of [
    "",
    call.replace("'api'", "'compileOnly'"),
    `${call}\napi 'example:extra:1.0.0'`,
  ]) {
    write(body);
    await assert.rejects(
      () => extractDirectDependencies(scratch, source),
      /Unmodelled dependency declaration/u,
    );
  }
  write(
    [
      ...[
        "openiap-google-amazon",
        "openiap-google-horizon",
        "openiap-google",
      ].map(
        (artifact) =>
          `api "io.github.hyochan.openiap:${artifact}:\${googleVersionString}"`,
      ),
      "api project(':openiap-google')",
    ].join("\n"),
  );
  assert.deepEqual(await extractDirectDependencies(scratch, source), []);
});

test("RN, Expo and Flutter record OpenIAP as the Swift package they add", async () => {
  for (const id of ["react-native", "expo", "crosstive", "flutter"]) {
    const native = COMPONENTS[id].source.sources.find(
      (entry) => entry.kind === "openiap-native",
    );
    const apple = (await extractDirectDependencies(repoRoot, native)).find(
      (dependency) => dependency.name === "openiap",
    );
    assert.match(
      apple.purl,
      /^pkg:swift\/github\.com\/hyodotdev\/openiap@/u,
      id,
    );
  }
});

test("crosstive-iap records the host-provided Crosstive runtime and React Native", async () => {
  const declared = COMPONENTS.crosstive.source.sources.filter(
    (entry) => entry.kind === "declared",
  );
  const dependencies = (
    await Promise.all(
      declared.map((entry) => extractDirectDependencies(repoRoot, entry)),
    )
  ).flat();
  assert.deepEqual(
    dependencies.map(({ name, properties }) => [
      name,
      properties.some(
        (property) => property.name === "openiap:dependency:host-provided",
      ),
    ]),
    [
      ["CrosstiveRuntime", true],
      ["com.facebook.react:react-android", true],
    ],
  );
});

test("podspec inventories accept the openiap pod before spm_dependency and reject it after", async (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-podspec-sbom-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const manifest = "libraries/react-native-iap/NitroIap.podspec";
  mkdirSync(dirname(resolve(scratch, manifest)), { recursive: true });
  const source = COMPONENTS["react-native"].source.sources.find(
    (entry) => entry.kind === "declared" && entry.manifest === manifest,
  );
  const react = ["React-Core", "React-jsi", "React-callinvoker"]
    .map((name) => `  s.dependency '${name}'`)
    .join("\n");
  const pod = "  s.dependency 'openiap', '4.0.7'";
  const swiftPackage =
    "  spm_dependency(s,\n    url: 'https://github.com/hyodotdev/openiap.git',\n    products: ['OpenIAP']\n  )";
  const write = (...lines) =>
    writeFileSync(
      resolve(scratch, manifest),
      `${[react, ...lines].join("\n")}\n`,
    );
  for (const lines of [[pod], [swiftPackage]]) {
    write(...lines);
    assert.equal((await extractDirectDependencies(scratch, source)).length, 3);
  }
  for (const lines of [[], [swiftPackage, pod]]) {
    write(...lines);
    await assert.rejects(
      () => extractDirectDependencies(scratch, source),
      /Unmodelled dependency declaration/u,
    );
  }
});

test("a local core dependency requires its published neutral fallback", (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-core-sbom-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const manifest = "build.gradle.kts";
  writeFileSync(
    resolve(scratch, manifest),
    'dependencies { implementation(project(":openiap-core")) }',
  );
  assert.throws(
    () => extractGradle(scratch, { manifest }),
    /lacks its published fallback/u,
  );
  writeFileSync(
    resolve(scratch, manifest),
    'dependencies { implementation(project(":openiap-core")); implementation("io.github.hyochan.openiap:openiap-core:4.0.0") }',
  );
  assert.equal(
    extractGradle(scratch, { manifest })[0].name,
    "io.github.hyochan.openiap:openiap-core",
  );
});

test("KMP SBOMs identify SwiftPM dependencies while preserving historical CocoaPods identity", async (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-kmp-spm-sbom-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const manifest = "build.gradle.kts";
  const source = {
    kind: "openiap-native",
    apple: true,
    appleSwiftPMManifest: manifest,
  };
  writeFileSync(
    resolve(scratch, "openiap-versions.json"),
    JSON.stringify({ apple: "4.0.2" }),
  );
  writeFileSync(resolve(scratch, manifest), 'cocoapods { pod("openiap") }');
  assert.equal(
    (await extractDirectDependencies(scratch, source))[0].purl,
    "pkg:cocoapods/openiap@4.0.2",
  );
  writeFileSync(resolve(scratch, manifest), "swiftPMDependencies { }");
  assert.equal(
    (await extractDirectDependencies(scratch, source))[0].purl,
    "pkg:swift/github.com/hyodotdev/openiap@4.0.2",
  );
});

test("RN and Expo SBOMs identify the podspec's Swift package while preserving historical CocoaPods identity", async (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-podspec-spm-sbom-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const manifest = "NitroIap.podspec";
  const source = {
    kind: "openiap-native",
    apple: true,
    appleSwiftPMManifest: manifest,
  };
  writeFileSync(
    resolve(scratch, "openiap-versions.json"),
    JSON.stringify({ apple: "4.0.8" }),
  );
  writeFileSync(resolve(scratch, manifest), "s.dependency 'openiap', '4.0.7'");
  assert.equal(
    (await extractDirectDependencies(scratch, source))[0].purl,
    "pkg:cocoapods/openiap@4.0.8",
  );
  writeFileSync(resolve(scratch, manifest), "spm_dependency(s, url: 'x')");
  assert.equal(
    (await extractDirectDependencies(scratch, source))[0].purl,
    "pkg:swift/github.com/hyodotdev/openiap@4.0.8",
  );
});

test("Flutter SBOMs follow the podspec from its pods to the Swift package", async (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-flutter-pod-sbom-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const sources = COMPONENTS.flutter.source.sources;
  const native = {
    ...sources.find((entry) => entry.kind === "openiap-native"),
    google: [],
  };
  const pods = sources.find((entry) => entry.whileDeclared);
  const podspec = resolve(scratch, pods.manifest);
  mkdirSync(dirname(podspec), { recursive: true });
  writeFileSync(
    resolve(scratch, "openiap-versions.json"),
    JSON.stringify({ apple: "4.4.0" }),
  );
  const purls = async () =>
    (
      await extractDirectDependencies(scratch, {
        kind: "aggregate",
        sources: [native, pods],
      })
    ).map((entry) => entry.purl);

  writeFileSync(
    podspec,
    "  s.dependency 'Flutter'\n  s.dependency 'openiap', '4.4.0'\n",
  );
  assert.deepEqual(await purls(), [
    "pkg:cocoapods/Flutter@any",
    "pkg:cocoapods/openiap@4.4.0",
  ]);
  writeFileSync(podspec, "raise 'Swift Package Manager only'\n");
  assert.deepEqual(await purls(), [
    "pkg:swift/github.com/hyodotdev/openiap@4.4.0",
  ]);
  // A podspec that keeps the openiap pod must still model every other pod.
  writeFileSync(podspec, "  s.dependency 'openiap', '4.4.0'\n");
  await assert.rejects(purls, /Unmodelled dependency declaration/u);
});

test("legacy native SBOMs exclude core while provider releases require its manifest", async (t) => {
  const scratch = mkdtempSync(resolve(tmpdir(), "openiap-legacy-core-sbom-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const source = {
    kind: "openiap-native",
    google: ["openiap-core", "openiap-google"],
  };
  writeFileSync(
    resolve(scratch, "openiap-versions.json"),
    JSON.stringify({ google: "3.6.1" }),
  );
  assert.deepEqual(
    (await extractDirectDependencies(scratch, source)).map(
      (entry) => entry.name,
    ),
    ["io.github.hyochan.openiap:openiap-google"],
  );
  for (const google of ["4.0.0-rc.1", "4.0.0"]) {
    writeFileSync(
      resolve(scratch, "openiap-versions.json"),
      JSON.stringify({ google }),
    );
    await assert.rejects(
      () => extractDirectDependencies(scratch, source),
      /Missing openiap-core manifest/u,
    );
  }
  mkdirSync(resolve(scratch, "packages/google/core"), {
    recursive: true,
  });
  writeFileSync(resolve(scratch, "packages/google/core/build.gradle.kts"), "");
  assert.equal((await extractDirectDependencies(scratch, source)).length, 2);
});
