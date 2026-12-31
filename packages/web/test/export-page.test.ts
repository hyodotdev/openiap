import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { newDataDir } from "./harness.ts";

// scripts/export-page.ts empties its output folder, so it must never be given one that holds the working directory.

// Each case starts a Node process, and the export transpiles the page; a busy machine takes longer than the default 5 s.
const TIMEOUT_MS = 30_000;

const script = path.resolve(import.meta.dirname, "../scripts/export-page.ts");
const exportTo = (out: string, cwd: string) =>
  spawnSync(process.execPath, [script, out], { cwd, encoding: "utf8" });

describe("export-page", () => {
  it.each([".", "..", "../.."])(
    "refuses %s",
    (out) => {
      const root = newDataDir();
      const cwd = path.join(root, "a", "b");
      mkdirSync(cwd, { recursive: true });
      const kept = path.join(cwd, "kept.txt");
      writeFileSync(kept, "");
      const result = exportTo(out, cwd);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain("refusing to empty");
      expect(existsSync(kept)).toBe(true);
    },
    TIMEOUT_MS,
  );

  it(
    "refuses a parent of a working directory whose name starts with two dots",
    () => {
      const root = newDataDir();
      const cwd = path.join(root, "..workspace");
      mkdirSync(cwd);
      expect(exportTo(root, cwd).stderr).toContain("refusing to empty");
      expect(existsSync(cwd)).toBe(true);
    },
    TIMEOUT_MS,
  );

  it(
    "exports the page to a folder beside or below the working directory",
    () => {
      const root = newDataDir();
      const cwd = path.join(root, "a");
      mkdirSync(cwd);
      for (const out of ["dist", "../dist"]) {
        expect(exportTo(out, cwd).stderr).toBe("");
        expect(existsSync(path.join(cwd, out, "index.html"))).toBe(true);
      }
    },
    TIMEOUT_MS,
  );
});
