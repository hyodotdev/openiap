// Thin adb wrapper for one device, plus the parser the store-sheet and App
// Tester modules classify. Dumps go to stdout (/dev/tty), never to /sdcard.

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const ATTRIBUTE = /([\w-]+)="([^"]*)"/g;
const decode = (value) =>
  value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

/** Visible nodes of a `uiautomator dump` as plain objects with a tap point. */
export function parseUiXml(xml) {
  const nodes = [];
  for (const [tag] of xml.matchAll(/<node\b[^>]*>/g)) {
    const attributes = {};
    for (const [, key, value] of tag.matchAll(ATTRIBUTE))
      attributes[key] = decode(value);
    const match = attributes.bounds?.match(
      /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/,
    );
    if (!match) continue;
    const [x1, y1, x2, y2] = match.slice(1).map(Number);
    if (x2 <= x1 || y2 <= y1) continue;
    nodes.push({
      text: attributes.text ?? "",
      desc: attributes["content-desc"] ?? "",
      id: (attributes["resource-id"] ?? "").split("/").pop(),
      cls: (attributes.class ?? "").split(".").pop(),
      pkg: attributes.package ?? "",
      clickable: attributes.clickable === "true",
      enabled: attributes.enabled !== "false",
      password: attributes.password === "true",
      bounds: { x1, y1, x2, y2 },
      x: Math.round((x1 + x2) / 2),
      y: Math.round((y1 + y2) / 2),
    });
  }
  return nodes;
}

/** Text and content descriptions joined, for marker searches. */
export const allText = (nodes) =>
  nodes
    .flatMap((node) => [node.text, node.desc])
    .filter(Boolean)
    .join("\n");

export class Device {
  constructor(serial) {
    this.serial = serial;
  }

  adb(args, { allowFailure = false, timeout = 120_000 } = {}) {
    const result = spawnSync("adb", ["-s", this.serial, ...args], {
      encoding: "utf8",
      timeout,
      maxBuffer: 64 * 1024 * 1024,
    });
    if (result.status !== 0 && !allowFailure) {
      throw new Error(
        `adb ${args.join(" ")} failed: ${(result.stderr || result.stdout || "").trim().slice(0, 300)}`,
      );
    }
    return result.stdout ?? "";
  }

  shell(command, options) {
    return this.adb(["shell", command], options);
  }

  prop(name) {
    return this.shell(`getprop ${name}`).trim();
  }

  async dump() {
    // A dump right after a window change can fail ("could not get idle state"); retry.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const xml = this.adb(["exec-out", "uiautomator", "dump", "/dev/tty"], {
        allowFailure: true,
        timeout: 30_000,
      });
      const start = xml.indexOf("<?xml");
      const end = xml.lastIndexOf("</hierarchy>");
      if (start >= 0 && end > start)
        return xml.slice(start, end + "</hierarchy>".length);
      await sleep(1000);
    }
    throw new Error(`uiautomator dump failed on ${this.serial}`);
  }

  async nodes() {
    return parseUiXml(await this.dump());
  }

  tap(node) {
    this.shell(`input tap ${node.x} ${node.y}`);
  }

  key(name) {
    this.shell(`input keyevent ${name}`);
  }

  swipe(x1, y1, x2, y2, ms = 400) {
    this.shell(`input swipe ${x1} ${y1} ${x2} ${y2} ${ms}`);
  }

  /** The size taps and swipes use; `wm size` lists an override after the physical size. */
  displaySize() {
    const [, width, height] = [
      ...this.shell("wm size").matchAll(/(\d+)x(\d+)/g),
    ].at(-1);
    return { width: Number(width), height: Number(height) };
  }

  wake() {
    this.shell("input keyevent KEYCODE_WAKEUP", { allowFailure: true });
    this.shell("wm dismiss-keyguard", { allowFailure: true });
  }

  packages() {
    return this.shell("pm list packages")
      .split("\n")
      .map((line) => line.replace(/^package:/, "").trim())
      .filter(Boolean);
  }

  isInstalled(pkg) {
    return this.shell(`pm path ${pkg}`, { allowFailure: true }).includes(
      "package:",
    );
  }

  apkPaths(pkg) {
    return this.shell(`pm path ${pkg}`, { allowFailure: true })
      .split("\n")
      .map((line) => line.replace(/^package:/, "").trim())
      .filter(Boolean);
  }

  uninstall(pkg) {
    this.adb(["uninstall", pkg], { allowFailure: true });
  }

  install(apks) {
    const list = Array.isArray(apks) ? apks : [apks];
    this.adb(
      list.length > 1
        ? ["install-multiple", "-r", ...list]
        : ["install", "-r", list[0]],
      { timeout: 600_000 },
    );
  }

  foregroundPackage() {
    const out = this.shell("dumpsys window", { allowFailure: true });
    return (
      out.match(/mCurrentFocus=Window\{\S+ \S+ ([\w.]+)\//)?.[1] ??
      out.match(/mFocusedApp=.*? ([\w.]+)\//)?.[1] ??
      null
    );
  }

  reverseList() {
    return this.adb(["reverse", "--list"], { allowFailure: true });
  }

  logcatClear() {
    this.adb(["logcat", "-c"], { allowFailure: true });
  }

  logcat(filter) {
    return this.adb(["logcat", "-d", ...filter], { allowFailure: true });
  }

  screenshot(file) {
    const out = execFileSync(
      "adb",
      ["-s", this.serial, "exec-out", "screencap", "-p"],
      { maxBuffer: 64 * 1024 * 1024 },
    );
    // A device with a cover display prints a warning before the PNG.
    fs.writeFileSync(
      file,
      out.subarray(
        Math.max(0, out.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]))),
      ),
    );
  }
}

/** Serials adb reports as `device`, with their model and product. */
export function listDevices() {
  const out =
    spawnSync("adb", ["devices", "-l"], { encoding: "utf8" }).stdout ?? "";
  return out
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(/\s+/))
    .filter((parts) => parts[1] === "device")
    .map(([serial, , ...rest]) => ({
      serial,
      ...Object.fromEntries(
        rest.map((part) => part.split(":")).filter((pair) => pair.length === 2),
      ),
    }));
}
