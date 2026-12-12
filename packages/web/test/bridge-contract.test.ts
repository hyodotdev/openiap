import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// The page's bridge calls against what each Tauri example registers, declares, and grants.

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string): string =>
  readFileSync(path.resolve(root, file), "utf8");

function pageCommands(): Set<string> {
  const dir = path.join(root, "src/clients/web");
  const commands = new Set<string>();
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".ts"))) {
    const source = readFileSync(path.join(dir, file), "utf8");
    for (const [, name] of source.matchAll(
      /\binvoke(?:<[\s\S]*?>)?\(\s*"([a-z_]+)"/g,
    ))
      commands.add(name);
  }
  return commands;
}

/** Events the page listens for, such as checkout-return. */
function pageEvents(): Set<string> {
  const dir = path.join(root, "src/clients/web");
  const events = new Set<string>();
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".ts"))) {
    const source = readFileSync(path.join(dir, file), "utf8");
    for (const [, name] of source.matchAll(
      /\blisten(?:<[\s\S]*?>)?\(\s*"([a-z][a-z0-9-]*)"/g,
    ))
      events.add(name);
  }
  return events;
}

/** Events a shell emits from any Rust file of its `src`. */
function shellEvents(example: string): Set<string> {
  const dir = path.resolve(root, `../${example}/src`);
  const events = new Set<string>();
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".rs"))) {
    const source = readFileSync(path.join(dir, file), "utf8");
    for (const [, name] of source.matchAll(
      /\.emit(?:_to|_filter)?\(\s*(?:[^,"]+,\s*)?"([a-z][a-z0-9-]*)"/g,
    ))
      events.add(name);
  }
  return events;
}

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
      .map((name) => name.trim())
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

describe.each([
  ["win/Example", (_command: string) => false],
  ["linux/Example", LINUX_MAY_LACK],
])("bridge contract with packages/%s", (example, mayLack) => {
  const used = pageCommands();
  const { handlers, declared, granted } = shell(example);

  it("finds the page's commands", () => {
    expect(used.size).toBeGreaterThan(2);
    expect(used).toContain("channel");
  });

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
    const listened = pageEvents();
    const emitted = shellEvents(example);
    expect(listened).toContain("checkout-return");
    expect({
      notEmitted: [...listened].filter((event) => !emitted.has(event)),
      notListened: [...emitted].filter((event) => !listened.has(event)),
    }).toEqual({ notEmitted: [], notListened: [] });
  });

  it("declares no command the page does not use", () => {
    const unused = (names: string[]) =>
      names.filter((name) => ![...used].some((c) => name === c));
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
