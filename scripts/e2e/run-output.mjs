// Shared by the iOS and Android device runners: where a run writes, and how it reports.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** The run's own output folder: `out` when given, else a new private one in the temp dir. */
export function createRunDir(name, out) {
  if (out) {
    fs.mkdirSync(out, { recursive: true });
    return path.resolve(out);
  }
  const started = new Date().toISOString().replace(/[:.]/g, "-");
  return fs.mkdtempSync(path.join(os.tmpdir(), `${name}-${started}-`));
}

/** `text` as one Markdown table cell. */
export const tableCell = (text) =>
  String(text)
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\s*\n\s*/g, " ");
