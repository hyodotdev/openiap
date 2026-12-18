import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { SOURCE_DIR, addPodspec, shard } from "./cocoapods-spec.mjs";

const spec = (version, extra = "") =>
  `${JSON.stringify({ name: "openiap", version, source: { tag: version }, extra }, null, 2)}\n`;

test("openiap shards like Trunk", () => {
  assert.deepEqual(shard("openiap"), ["8", "5", "e"]);
});

test("adds a version once and keeps the existing order", () => {
  const dir = mkdtempSync(join(tmpdir(), "cocoapods-"));
  const index = join(dir, "all_pods_versions_8_5_e.txt");
  writeFileSync(index, "openiap/4.3.0/4.4.0\n");

  const path = addPodspec(spec("4.4.1"), dir);
  assert.equal(
    path,
    join(dir, "Specs/8/5/e/openiap/4.4.1/openiap.podspec.json"),
  );
  assert.equal(readFileSync(path, "utf8"), spec("4.4.1"));
  assert.equal(readFileSync(index, "utf8"), "openiap/4.3.0/4.4.0/4.4.1\n");

  const { extra, ...rest } = JSON.parse(spec("4.4.1"));
  addPodspec(JSON.stringify({ extra, ...rest }), dir);
  assert.equal(readFileSync(index, "utf8"), "openiap/4.3.0/4.4.0/4.4.1\n");
});

test("refuses to change a published version", () => {
  const dir = mkdtempSync(join(tmpdir(), "cocoapods-"));
  addPodspec(spec("4.4.1"), dir);
  assert.throws(
    () => addPodspec(spec("4.4.1", "changed"), dir),
    /already published/,
  );
});

test("the served index lists every published spec", () => {
  const line = readFileSync(
    join(SOURCE_DIR, "all_pods_versions_8_5_e.txt"),
    "utf8",
  ).trim();
  const [name, ...versions] = line.split("/");
  assert.equal(name, "openiap");
  const published = readdirSync(join(SOURCE_DIR, "Specs/8/5/e/openiap"));
  assert.deepEqual([...versions].sort(), [...published].sort());
  for (const version of versions) {
    const json = JSON.parse(
      readFileSync(
        join(
          SOURCE_DIR,
          "Specs/8/5/e/openiap",
          version,
          "openiap.podspec.json",
        ),
        "utf8",
      ),
    );
    assert.equal(json.version, version);
  }
});
