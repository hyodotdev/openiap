import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { main, waitForOpenIapNatives } from "./wait-for-openiap-natives.mjs";

const MAVEN = "https://repo1.maven.org/maven2/io/github/hyochan/openiap";
const pom = (artifact, version) =>
  `${MAVEN}/${artifact}/${version}/${artifact}-${version}.pom`;
const manifest = (version) =>
  `https://raw.githubusercontent.com/hyodotdev/openiap/${version}/Package.swift`;
const GOOGLE_ARTIFACTS = [
  "openiap-core",
  "openiap-google",
  "openiap-google-horizon",
  "openiap-google-amazon",
  "openiap-gradle-plugin",
  "io.github.hyochan.openiap.gradle.plugin",
];
const googlePoms = (version) =>
  Object.fromEntries(
    GOOGLE_ARTIFACTS.map((artifact) => [pom(artifact, version), {}]),
  );

// A fake registry on a fake clock that each sleep advances. `served` maps a
// URL to the round `from` which it answers 200 (Infinity = never; `status` is
// the error until then); any other URL is a 404. `fetchError` is thrown by
// every request.
function fakeRegistry(served, { fetchError } = {}) {
  let time = 0;
  let round = 0;
  const requests = [];
  return {
    requests,
    options: {
      fetchImpl: async (url, init) => {
        requests.push({
          url,
          method: init.method,
          timed: init.signal instanceof AbortSignal,
        });
        if (fetchError !== undefined) throw fetchError;
        const entry = served[url];
        const ok = entry !== undefined && round >= (entry.from ?? 0);
        return { ok, status: ok ? 200 : (entry?.status ?? 404) };
      },
      sleep: async (ms) => {
        time += ms;
        round += 1;
      },
      now: () => time,
      log: () => {},
    },
  };
}

test("returns at once when every pinned native is published", async () => {
  const registry = fakeRegistry({
    ...googlePoms("4.0.4"),
    [manifest("4.0.3")]: {},
  });
  await waitForOpenIapNatives(
    { google: "4.0.4", "apple-swiftpm": "4.0.3" },
    registry.options,
  );
  assert.deepEqual(registry.requests, [
    ...GOOGLE_ARTIFACTS.map((artifact) => ({
      url: pom(artifact, "4.0.4"),
      method: "HEAD",
      timed: true,
    })),
    { url: manifest("4.0.3"), method: "HEAD", timed: true },
  ]);
});

test("polls a prerelease's own artifacts", async () => {
  const registry = fakeRegistry({
    ...googlePoms("4.1.0-rc.2"),
    [manifest("4.1.0-rc.1")]: {},
  });
  await waitForOpenIapNatives(
    { google: "4.1.0-rc.2", "apple-swiftpm": "4.1.0-rc.1" },
    registry.options,
  );
  assert.deepEqual(
    registry.requests.map(({ url }) => url),
    [
      ...GOOGLE_ARTIFACTS.map((artifact) => pom(artifact, "4.1.0-rc.2")),
      manifest("4.1.0-rc.1"),
    ],
  );
});

test("rejects an unknown native or a malformed version before any request", async () => {
  const registry = fakeRegistry({});
  // `apple` was the CocoaPods index, which Trunk no longer updates.
  for (const native of ["amazon", "apple"])
    await assert.rejects(
      waitForOpenIapNatives({ [native]: "4.0.4" }, registry.options),
      new RegExp(`Unknown native '${native}'`, "u"),
    );
  for (const version of [undefined, "", "4.0", "..", "4.0.4-rc.1/../x"])
    await assert.rejects(
      waitForOpenIapNatives({ "apple-swiftpm": version }, registry.options),
      /Invalid openiap-apple version/u,
    );
  assert.deepEqual(registry.requests, []);
});

test("waits until the Swift package tag exists, not only for the POMs", async () => {
  const registry = fakeRegistry({
    ...googlePoms("4.0.4"),
    [pom("openiap-google", "4.0.4")]: { from: 2 },
    [manifest("4.0.3")]: { from: 3 },
  });
  await waitForOpenIapNatives(
    { google: "4.0.4", "apple-swiftpm": "4.0.3" },
    registry.options,
  );
  assert.equal(registry.requests.length, (GOOGLE_ARTIFACTS.length + 1) * 4);
});

test("polls every 30 seconds for 45 minutes by default", async () => {
  const registry = fakeRegistry({
    ...googlePoms("4.0.4"),
    [pom("openiap-google", "4.0.4")]: { from: Infinity },
  });
  await assert.rejects(
    waitForOpenIapNatives({ google: "4.0.4" }, registry.options),
  );
  assert.equal(registry.options.now(), 45 * 60 * 1000);
  assert.equal(registry.requests.length, GOOGLE_ARTIFACTS.length * 91);
});

test("fails naming only what is missing and why", async () => {
  const registry = fakeRegistry({
    ...googlePoms("4.0.4"),
    [pom("openiap-gradle-plugin", "4.0.4")]: { from: Infinity, status: 503 },
    [manifest("4.0.2")]: {},
  });
  await assert.rejects(
    waitForOpenIapNatives(
      { google: "4.0.4", "apple-swiftpm": "4.0.3" },
      { ...registry.options, timeoutMs: 120_000 },
    ),
    {
      message:
        "Still not published: Maven Central openiap-gradle-plugin 4.0.4 (HTTP 503), Swift package OpenIAP 4.0.3 (HTTP 404)",
    },
  );
  assert.equal(registry.requests.length, (GOOGLE_ARTIFACTS.length + 1) * 5);
});

test("reports a network error instead of a missing release", async () => {
  const lookupError = Object.assign(new TypeError("fetch failed"), {
    cause: { code: "ENOTFOUND" },
  });
  for (const [fetchError, status] of [
    [lookupError, "ENOTFOUND"],
    [new DOMException("timed out", "TimeoutError"), "TimeoutError"],
    [{}, "fetch failed"],
  ]) {
    const registry = fakeRegistry({ [manifest("4.0.3")]: {} }, { fetchError });
    await assert.rejects(
      waitForOpenIapNatives(
        { "apple-swiftpm": "4.0.3" },
        { ...registry.options, timeoutMs: 120_000 },
      ),
      {
        message: `Still not published: Swift package OpenIAP 4.0.3 (${status})`,
      },
    );
    assert.equal(registry.requests.length, 5);
  }
});

test("main reads each native's pin from --root", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "openiap-natives-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(
    join(root, "openiap-versions.json"),
    JSON.stringify({ google: "4.0.5", apple: "4.0.3" }),
  );
  const registry = fakeRegistry({
    ...googlePoms("4.0.5"),
    [manifest("4.0.3")]: {},
  });
  assert.equal(
    await main(["--root", root, "google", "apple-swiftpm"], registry.options),
    "Published: openiap-google 4.0.5, openiap-apple 4.0.3 (Swift package).",
  );
  assert.equal(registry.requests.length, GOOGLE_ARTIFACTS.length + 1);
  for (const args of [
    [],
    ["--root", root],
    ["--root", root, "kmp"],
    ["--root", root, "google", "apple"],
  ])
    await assert.rejects(main(args, registry.options), /^Error: Usage:/u);
});
