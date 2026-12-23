import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";

const module = new URL("./on-interrupt.mjs", import.meta.url).href;

/** Runs a fake runner that waits in a step, then cleans up for `cleanupMs`; sends it `signals` SIGINTs. */
async function interrupt(signals, cleanupMs) {
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { finishOnInterrupt, onInterrupt, stopIfInterrupted } from ${JSON.stringify(module)};
       const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
       onInterrupt(() => console.log("undone"));
       finishOnInterrupt(() => console.log("stopping"));
       console.log("ready");
       try { for (;;) { await stopIfInterrupted(); await sleep(10); } } catch {}
       await sleep(${cleanupMs});
       console.log("reset");
       process.exit(0);`,
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const lines = [];
  let sent = 0;
  child.stdout.setEncoding("utf8").on("data", (text) => {
    lines.push(...text.trim().split("\n"));
    if (sent < signals) {
      sent += 1;
      child.kill("SIGINT");
    }
  });
  await new Promise((resolve) => child.once("close", resolve));
  return lines;
}

test("the first interrupt ends the step and the runner still resets", async () => {
  assert.deepEqual(await interrupt(1, 0), ["ready", "stopping", "reset"]);
});

test("a second interrupt stops at once and undoes what is registered", async () => {
  assert.deepEqual(await interrupt(2, 60_000), ["ready", "stopping", "undone"]);
});
