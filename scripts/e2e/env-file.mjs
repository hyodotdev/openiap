// Shared by the device runners: reads the KEY=value files the examples and Kit use.

import { readIfPresent } from "./restore-files.mjs";

/** KEY=value pairs, with one pair of single or double quotes removed as a shell would. */
export function parseEnv(text) {
  return Object.fromEntries(
    text
      .split("\n")
      .map((line) =>
        line.match(
          /^\s*(?:export\s+)?([\w.]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^"'\n]*?))\s*$/,
        ),
      )
      .filter(Boolean)
      .map(([, key, double, single, bare]) => [key, double ?? single ?? bare]),
  );
}

/** parseEnv of `file`, or {} when it is missing. */
export const readEnv = (file) =>
  parseEnv(readIfPresent(file)?.toString("utf8") ?? "");
