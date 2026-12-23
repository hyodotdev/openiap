import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const restoreFiles = fileURLToPath(
  new URL("./restore-files.mjs", import.meta.url),
);

test("a killed run still puts back the files its build touched", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-restore-test-"));
  fs.writeFileSync(path.join(root, "config.txt"), "original");
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import fs from "node:fs";
       import { withRestoredFiles } from ${JSON.stringify(restoreFiles)};
       await withRestoredFiles(${JSON.stringify(root)}, ["config.txt", "added.txt"], async () => {
         fs.writeFileSync(${JSON.stringify(path.join(root, "config.txt"))}, "edited by a build");
         fs.writeFileSync(${JSON.stringify(path.join(root, "added.txt"))}, "new");
         console.log("edited");
         await new Promise(() => setInterval(() => {}, 1000));
       });`,
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  await new Promise((resolve) => child.stdout.once("data", resolve));
  child.kill("SIGTERM");
  await new Promise((resolve) => child.once("exit", resolve));

  assert.equal(
    fs.readFileSync(path.join(root, "config.txt"), "utf8"),
    "original",
  );
  assert.equal(fs.existsSync(path.join(root, "added.txt")), false);
  fs.rmSync(root, { recursive: true, force: true });
});
