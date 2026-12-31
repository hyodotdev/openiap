import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// The page's bridge calls against what each Tauri example registers, declares, and grants.

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string): string =>
  readFileSync(path.resolve(root, file), "utf8");

/** The text of every file in `dir` with `extension`, subfolders included. */
function sources(dir: string, extension: string): string[] {
  return readdirSync(path.resolve(root, dir), {
    recursive: true,
    encoding: "utf8",
  })
    .filter((file) => file.endsWith(extension))
    .map((file) => read(path.join(dir, file)));
}

/** A shell's Rust files, with the modules it shares with the other example (`#[path = "..."]`). */
function shellSources(example: string): string[] {
  const dir = `../${example}/src`;
  const own = sources(dir, ".rs");
  const shared = [...matches(own, /#\[path = "([^"]+)"\]/g)];
  return [...own, ...shared.map((file) => read(path.join(dir, file)))];
}

/** The first group of every match in the files. */
function matches(files: string[], pattern: RegExp): Set<string> {
  return new Set(
    files.flatMap((text) =>
      [...text.matchAll(pattern)].map(([, name]) => name),
    ),
  );
}

const page = sources("src/clients/web", ".ts");
const used = matches(page, /\binvoke(?:<[\s\S]*?>)?\(\s*"([a-z_]+)"/g);
/** Events the page listens for, such as checkout-return. */
const listened = matches(
  page,
  /\blisten(?:<[\s\S]*?>)?\(\s*"([a-z][a-z0-9-]*)"/g,
);

function quoted(block: string): string[] {
  return [...block.matchAll(/"([a-z_]+)"/g)].map(([, name]) => name);
}

interface Shell {
  handlers: string[];
  declared: string[];
  granted: string[];
}

function shell(example: string): Shell {
  const main = read(`../${example}/src/main.rs`);
  const handlers = main.match(/generate_handler!\[([\s\S]*?)\]/)?.[1] ?? "";
  const build = read(`../${example}/build.rs`);
  const declared = build.match(/COMMANDS:[^=]*=\s*&\[([\s\S]*?)\]/)?.[1] ?? "";
  const capability = JSON.parse(
    read(`../${example}/capabilities/default.json`),
  ) as { permissions: string[] };
  return {
    handlers: handlers
      .split(",")
      // Registered as `module::command`, invoked by the command's name.
      .map((name) => name.trim().replace(/^.*::/, ""))
      .filter(Boolean),
    declared: quoted(declared),
    granted: capability.permissions
      .filter((permission) => permission.startsWith("allow-"))
      .map((permission) => permission.slice("allow-".length)),
  };
}

const permissionOf = (command: string): string => command.replaceAll("_", "-");

/** Commands the Linux example may lack: it has no Store. */
const LINUX_MAY_LACK = (command: string): boolean =>
  command.startsWith("store_");

it("finds the page's commands and events", () => {
  expect(used.size).toBeGreaterThan(2);
  expect(used).toContain("channel");
  expect(listened).toContain("checkout-return");
});

describe.each([
  ["win/Example", (_command: string) => false],
  ["linux/Example", LINUX_MAY_LACK],
])("bridge contract with packages/%s", (example, mayLack) => {
  const { handlers, declared, granted } = shell(example);

  it("registers, declares, and grants every command the page invokes", () => {
    const expected = [...used].filter((command) => !mayLack(command)).sort();
    expect({
      handlers: expected.filter((command) => !handlers.includes(command)),
      declared: expected.filter((command) => !declared.includes(command)),
      granted: expected.filter(
        (command) => !granted.includes(permissionOf(command)),
      ),
    }).toEqual({ handlers: [], declared: [], granted: [] });
  });

  it("emits every event the page listens for, and none it ignores", () => {
    const emitted = matches(
      shellSources(example),
      /\.emit(?:_to|_filter)?\(\s*(?:[^,"]+,\s*)?"([a-z][a-z0-9-]*)"/g,
    );
    expect({
      notEmitted: [...listened].filter((event) => !emitted.has(event)),
      notListened: [...emitted].filter((event) => !listened.has(event)),
    }).toEqual({ notEmitted: [], notListened: [] });
  });

  it("declares no command the page does not use", () => {
    const unused = (names: string[]) => names.filter((name) => !used.has(name));
    expect({
      handlers: unused(handlers),
      declared: unused(declared),
      granted: granted.filter(
        (permission) =>
          ![...used].some((command) => permissionOf(command) === permission),
      ),
    }).toEqual({ handlers: [], declared: [], granted: [] });
  });
});
