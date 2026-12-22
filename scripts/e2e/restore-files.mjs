// Shared by the iOS and Android device runners: puts back files a build touches.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { onInterrupt } from "./on-interrupt.mjs";

/** Runs `fn`, then restores each path's content (or absence) as it was before. */
export async function withRestoredFiles(repoRoot, relativePaths, fn) {
  const saved = relativePaths.map((relative) => {
    const file = path.join(repoRoot, relative);
    if (!fs.existsSync(file)) return { file, content: null };
    if (fs.statSync(file).isDirectory()) {
      // Outside the tree, so an export or a build never picks the copy up.
      const backup = fs.mkdtempSync(path.join(os.tmpdir(), "openiap-e2e-ios-"));
      fs.cpSync(file, backup, { recursive: true });
      return { file, backup };
    }
    return { file, content: fs.readFileSync(file) };
  });
  const restore = () => {
    for (const { file, content, backup } of saved) {
      if (backup) {
        fs.rmSync(file, { recursive: true, force: true });
        fs.cpSync(backup, file, { recursive: true });
        fs.rmSync(backup, { recursive: true, force: true });
      } else if (content === null) {
        fs.rmSync(file, { recursive: true, force: true });
      } else {
        fs.writeFileSync(file, content);
      }
    }
  };
  const forget = onInterrupt(restore);
  try {
    return await fn();
  } finally {
    forget();
    restore();
  }
}
