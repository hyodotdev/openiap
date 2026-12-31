import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { main, waitForOpenIapNatives } from "./wait-for-openiap-natives.mjs";

const MAVEN = "https://repo1.maven.org/maven2/io/github/hyochan/openiap";
const pom = (artifact, version) =>
  `${MAVEN}/${artifact}/${version}/${artifact}-${version}.pom`;
const mirrorPom = (artifact, version) =>
  pom(artifact, version).replace(
    "https://repo1.maven.org/",
    "https://maven-central.storage-download.googleapis.com/",
  );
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
// the error until then, with an optional `retryAfter`); any other URL is a 404.
// `fetchError` is thrown by every request.
function fakeRegistry(served, { fetchError } = {}) {
  let time = 0;
  let round = 0;
  const requests = [];
  const sleeps = [];
  return {
    requests,
    sleeps,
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
        return {
          ok,
          status: ok ? 200 : (entry?.status ?? 404),
          headers: new Headers(
            !ok && entry?.retryAfter ? { "retry-after": entry.retryAfter } : {},
          ),
        };
      },
      sleep: async (ms) => {
        sleeps.push(ms);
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
  // Round 0 asks for all, rounds 1 and 2 for the late POM and the tag, round 3 for the tag.
  assert.equal(
    registry.requests.length,
    GOOGLE_ARTIFACTS.length + 1 + 2 * 2 + 1,
  );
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
  // Every POM once, then only the missing one for 90 more rounds.
  assert.equal(registry.requests.length, GOOGLE_ARTIFACTS.length + 90);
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
  // Everything once, then only the two missing for 4 more rounds.
  assert.equal(registry.requests.length, GOOGLE_ARTIFACTS.length + 1 + 2 * 4);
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

// Every Central POM answers 429 until round `from`.
const limitedPoms = (version, entry = {}) =>
  Object.fromEntries(
    GOOGLE_ARTIFACTS.map((artifact) => [
      pom(artifact, version),
      { from: Infinity, status: 429, ...entry },
    ]),
  );
const RATE_LIMITED =
  /^Error: Rate limited, so publication is unconfirmed; rerun on another runner: .*openiap-google 4\.0\.4 \(HTTP 429\)/u;

test("accepts the mirror's copy when Central answers 429", async () => {
  const registry = fakeRegistry({
    ...limitedPoms("4.0.4"),
    ...Object.fromEntries(
      GOOGLE_ARTIFACTS.map((artifact) => [mirrorPom(artifact, "4.0.4"), {}]),
    ),
  });
  await waitForOpenIapNatives({ google: "4.0.4" }, registry.options);
  assert.deepEqual(registry.sleeps, []);
  assert.deepEqual(
    registry.requests.map(({ url }) => url),
    GOOGLE_ARTIFACTS.flatMap((artifact) => [
      pom(artifact, "4.0.4"),
      mirrorPom(artifact, "4.0.4"),
    ]),
  );
});

test("never lets the mirror overrule a 404 from Central", async () => {
  const registry = fakeRegistry({
    ...googlePoms("4.0.4"),
    [pom("openiap-google", "4.0.4")]: { from: Infinity },
    [mirrorPom("openiap-google", "4.0.4")]: {},
  });
  await assert.rejects(
    waitForOpenIapNatives({ google: "4.0.4" }, registry.options),
    {
      message:
        "Still not published: Maven Central openiap-google 4.0.4 (HTTP 404)",
    },
  );
  assert.ok(
    registry.requests.every(
      ({ url }) => url !== mirrorPom("openiap-google", "4.0.4"),
    ),
  );
});

test("recovers once Central stops answering 429", async () => {
  const registry = fakeRegistry(limitedPoms("4.0.4", { from: 2 }));
  await waitForOpenIapNatives({ google: "4.0.4" }, registry.options);
  assert.deepEqual(registry.sleeps, [30_000, 60_000]);
});

test("keeps a confirmed version when Central limits it in a later round", async () => {
  const registry = fakeRegistry({});
  const asked = [];
  // Central answers one half of the POMs in each round and limits the other.
  registry.options.fetchImpl = async (url) => {
    const index = GOOGLE_ARTIFACTS.findIndex(
      (artifact) => url === pom(artifact, "4.0.4"),
    );
    if (index !== -1) asked.push(GOOGLE_ARTIFACTS[index]);
    const ok = index !== -1 && index % 2 === registry.sleeps.length % 2;
    return { ok, status: ok ? 200 : 429, headers: new Headers() };
  };
  await waitForOpenIapNatives({ google: "4.0.4" }, registry.options);
  assert.deepEqual(registry.sleeps, [30_000]);
  assert.deepEqual(asked, [
    ...GOOGLE_ARTIFACTS,
    ...GOOGLE_ARTIFACTS.filter((_, index) => index % 2 === 1),
  ]);
});

test("backs off and fails after ten rate-limited minutes", async () => {
  const registry = fakeRegistry(limitedPoms("4.0.4"));
  await assert.rejects(
    waitForOpenIapNatives({ google: "4.0.4" }, registry.options),
    RATE_LIMITED,
  );
  assert.deepEqual(
    registry.sleeps,
    [30_000, 60_000, 120_000, 240_000, 150_000],
  );
});

test("waits as long as Retry-After asks, in seconds or as a date", async () => {
  for (const retryAfter of ["90", new Date(90_000).toUTCString()]) {
    const registry = fakeRegistry(
      limitedPoms("4.0.4", { from: 1, retryAfter }),
    );
    await waitForOpenIapNatives({ google: "4.0.4" }, registry.options);
    assert.deepEqual(registry.sleeps, [90_000]);
  }
  const unreadable = fakeRegistry(
    limitedPoms("4.0.4", { from: 1, retryAfter: "soon" }),
  );
  await waitForOpenIapNatives({ google: "4.0.4" }, unreadable.options);
  assert.deepEqual(unreadable.sleeps, [30_000]);
});

test("fails at once when Retry-After outlasts the rate-limit budget", async () => {
  const registry = fakeRegistry(limitedPoms("4.0.4", { retryAfter: "3600" }));
  await assert.rejects(
    waitForOpenIapNatives({ google: "4.0.4" }, registry.options),
    RATE_LIMITED,
  );
  assert.deepEqual(registry.sleeps, []);
});

test("keeps the full wait for a 404 after a rate limit lifts", async () => {
  const google = pom("openiap-google", "4.0.4");
  const registry = fakeRegistry(googlePoms("4.0.4"));
  const { fetchImpl } = registry.options;
  registry.options.fetchImpl = async (url, init) => {
    if (url !== google) return fetchImpl(url, init);
    const status = registry.sleeps.length < 2 ? 429 : 404;
    return { ok: false, status, headers: new Headers() };
  };
  await assert.rejects(
    waitForOpenIapNatives({ google: "4.0.4" }, registry.options),
    /^Error: Still not published: .*openiap-google 4\.0\.4 \(HTTP 404\)$/u,
  );
  assert.deepEqual(
    registry.sleeps.slice(0, 4),
    [30_000, 60_000, 30_000, 30_000],
  );
  assert.equal(registry.options.now(), 45 * 60 * 1000);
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
