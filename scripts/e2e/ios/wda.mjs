// WebDriverAgent on a physical iPhone, reusing the WDA build maestro-runner
// caches. Only one XCTest session can drive a device, so stop this one before
// maestro-runner starts its own.

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";

import { onInterrupt } from "../on-interrupt.mjs";

const WDA_CACHE = path.join(os.homedir(), ".maestro-runner/cache/wda-builds");

export function findXctestrun(udid) {
  const info = spawnSync(
    "xcrun",
    ["devicectl", "device", "info", "details", "--device", udid],
    { encoding: "utf8" },
  ).stdout;
  const osVersion = info.match(/OS Version:\s*([\d.]+)/)?.[1];
  const dirs = fs.existsSync(WDA_CACHE) ? fs.readdirSync(WDA_CACHE) : [];
  // Prefer the build made for this iOS version; any device build runs.
  const dir =
    dirs.find(
      (name) => osVersion && name.startsWith(`device-ios${osVersion}-`),
    ) ??
    dirs.find(
      (name) => name.startsWith("device-ios") && !name.includes("-bundle"),
    );
  if (!dir) {
    throw new Error(
      `No cached WDA build in ${WDA_CACHE}; run any maestro-runner flow on the device once`,
    );
  }
  const products = path.join(WDA_CACHE, dir, "DerivedData/Build/Products");
  const file = fs
    .readdirSync(products)
    .find((name) => name.endsWith(".xctestrun"));
  if (!file) throw new Error(`No .xctestrun in ${products}`);
  return path.join(products, file);
}

function devicePort(xctestrun) {
  const json = spawnSync("plutil", ["-convert", "json", "-o", "-", xctestrun], {
    encoding: "utf8",
  }).stdout;
  const port = JSON.stringify(JSON.parse(json)).match(
    /"USE_PORT":"(\d+)"/,
  )?.[1];
  return Number(port ?? 8100);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Starts WDA and a USB forward; resolves once /status answers. */
export async function startWda({ udid, localPort = 8100, logFile }) {
  const xctestrun = findXctestrun(udid);
  const remotePort = devicePort(xctestrun);
  // XCTest names each typing event after its text, so the log masks it.
  const resultBundle = fs.mkdtempSync(
    path.join(os.tmpdir(), "openiap-e2e-wda-"),
  );
  const runner = spawn(
    "xcodebuild",
    [
      "test-without-building",
      "-xctestrun",
      xctestrun,
      "-destination",
      `id=${udid}`,
      "-resultBundlePath",
      path.join(resultBundle, "wda.xcresult"),
    ],
    { stdio: ["ignore", "pipe", "pipe"], detached: true },
  );
  const log = logFile ? fs.createWriteStream(logFile, { flags: "a" }) : null;
  for (const stream of [runner.stdout, runner.stderr]) {
    readline
      .createInterface({ input: stream })
      .on("line", (line) =>
        log?.write(`${line.replace(/Type '.*/, "Type '***'")}\n`),
      );
  }
  const forward = spawn("iproxy", ["-u", udid, `${localPort}:${remotePort}`], {
    stdio: "ignore",
    detached: true,
  });
  const url = `http://127.0.0.1:${localPort}`;
  const kill = () => {
    for (const child of [forward, runner]) {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        // Already gone.
      }
    }
    fs.rmSync(resultBundle, { recursive: true, force: true });
  };
  const forget = onInterrupt(kill);
  const stop = () => {
    forget();
    kill();
  };
  for (let attempt = 0; attempt < 90; attempt += 1) {
    if (runner.exitCode !== null) break;
    try {
      const response = await fetch(`${url}/status`, {
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) return { url, stop };
    } catch {
      // Not up yet.
    }
    await sleep(1000);
  }
  stop();
  throw new Error(
    `WDA did not answer on ${url}${logFile ? `; see ${logFile}` : ""}`,
  );
}

export class Wda {
  constructor(url) {
    this.url = url;
    this.sessionId = null;
  }

  async request(method, route, body, timeoutMs = 60_000) {
    const response = await fetch(this.url + route, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      // Never echo the request body: it may carry typed text.
      throw new Error(
        `WDA ${method} ${route.replace(/\/session\/[^/]+/, "/session/…")} -> ${response.status}`,
      );
    }
    return json.value;
  }

  async session() {
    if (!this.sessionId) {
      const value = await this.request("POST", "/session", {
        capabilities: { alwaysMatch: {} },
      });
      this.sessionId = value.sessionId;
    }
    return `/session/${this.sessionId}`;
  }

  /** The accessibility tree of whatever is frontmost, system sheets included. */
  async tree() {
    return this.request("GET", "/source?format=json", undefined, 120_000);
  }

  async tap(x, y) {
    await this.request("POST", `${await this.session()}/wda/tap`, { x, y });
  }

  async tapNode(node) {
    const { x, y, width, height } = node.rect;
    await this.tap(x + width / 2, y + height / 2);
  }

  /** Types into the focused field. The caller owns keeping `text` out of logs. */
  async keys(text) {
    await this.request("POST", `${await this.session()}/wda/keys`, {
      value: [...text],
    });
  }

  async activeApp() {
    return this.request("GET", "/wda/activeAppInfo");
  }
}

/** Visible nodes, flattened: { type, label, value, rect, enabled }. */
export function flatten(tree) {
  const nodes = [];
  const walk = (node) => {
    if (!node) return;
    const label = node.label ?? node.name ?? node.value ?? "";
    const visible = node.isVisible !== false && node.isVisible !== "0";
    if (visible && node.rect && node.rect.width > 0 && node.rect.height > 0) {
      nodes.push({
        type: String(node.type ?? "").replace(/^XCUIElementType/, ""),
        label: String(label),
        value: node.value == null ? "" : String(node.value),
        rect: node.rect,
        enabled: node.isEnabled !== false && node.isEnabled !== "0",
      });
    }
    for (const child of node.children ?? []) walk(child);
  };
  walk(tree);
  return nodes;
}

const TAPPABLE = new Set(["Button", "Other", "Cell", "StaticText"]);

/**
 * Scrolls until `target` is on screen and taps it. With `below` (an exact label
 * or a pattern), the target is the first match under that element (e.g. a
 * product's Purchase button), for screens where every card's button has the same label.
 * `atEnd` flings straight to the end: reading a list of 100+ purchases takes 8 s.
 */
export async function scrollAndTap(
  wda,
  { below, target, atEnd = false, maxDrags = 60 },
) {
  let lastY = null;
  for (let drag = 0; drag <= maxDrags; drag += 1) {
    const nodes = flatten(await wda.tree());
    const screen = nodes[0]?.rect ?? { height: 844, width: 390 };
    const onScreen = (node) =>
      node.rect.y >= 0 && node.rect.y + node.rect.height <= screen.height;
    const anchor =
      below === undefined
        ? { rect: { y: -1 } }
        : nodes.find(
            (node) =>
              (below instanceof RegExp
                ? below.test(node.label)
                : node.label === below) && onScreen(node),
          );
    if (anchor) {
      const match = nodes
        .filter(
          (node) =>
            TAPPABLE.has(node.type) &&
            node.enabled &&
            target.test(node.label) &&
            onScreen(node) &&
            node.rect.y > anchor.rect.y,
        )
        .sort((a, b) => a.rect.y - b.rect.y)[0];
      if (match && match.rect.y === lastY) {
        await wda.tapNode(match);
        return match.label;
      }
      // A tap while the list still moves only stops it, so look again first.
      if (match) {
        lastY = match.rect.y;
        await sleep(500);
        continue;
      }
    }
    const x = screen.width / 2;
    if (atEnd) {
      for (let fling = 0; fling < 10; fling += 1) {
        await wda.request(
          "POST",
          `${await wda.session()}/wda/pressAndDragWithVelocity`,
          {
            fromX: x,
            fromY: screen.height * 0.83,
            toX: x,
            toY: screen.height * 0.18,
            pressDuration: 0,
            velocity: 5000,
            holdDuration: 0,
          },
        );
      }
      continue;
    }
    await wda.request(
      "POST",
      `${await wda.session()}/wda/dragfromtoforduration`,
      {
        fromX: x,
        fromY: screen.height * 0.75,
        toX: x,
        toY: screen.height * 0.35,
        duration: 0.2,
      },
    );
    // Let the fling end, or the target can pass by unseen.
    await sleep(1000);
  }
  throw new Error(
    `Could not find ${target}${below ? ` below "${below}"` : ""} after scrolling`,
  );
}
