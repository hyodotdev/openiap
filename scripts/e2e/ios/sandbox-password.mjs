// The only code that touches the Sandbox Apple Account password. It reads the
// password from the login keychain and types it into the focused field through
// WDA; nothing here prints, returns, or stores it.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const KEYCHAIN_SERVICE =
  process.env.E2E_IOS_KEYCHAIN_SERVICE ?? "ios-sandbox-iap";

function readPassword() {
  try {
    return execFileSync(
      "security",
      [
        "find-generic-password",
        "-a",
        process.env.USER,
        "-s",
        KEYCHAIN_SERVICE,
        "-w",
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).replace(/\n$/, "");
  } catch {
    throw new Error(
      `No keychain item "${KEYCHAIN_SERVICE}" for ${process.env.USER}; add it with: security add-generic-password -a "$USER" -s ${KEYCHAIN_SERVICE} -w`,
    );
  }
}

/** Fails before a run builds anything when the keychain holds no password. */
export function assertSandboxPasswordStored() {
  readPassword();
}

/** Focuses `field`, clears what it shows, and types the password into it. */
export async function typeSandboxPassword(wda, field) {
  const password = readPassword();
  await wda.tapNode(field);
  const shown = isMasked(field.value) ? field.value.length : 0;
  if (shown) await wda.keys("\b".repeat(shown));
  await wda.keys(password);
}

/** A secure field shows one bullet per character; true once it shows the whole password. */
export function holdsSandboxPassword(field) {
  return isMasked(field?.value) && field.value.length === readPassword().length;
}

const isMasked = (value) => /^•+$/.test(value ?? "");

/** Taps the prompt's button, or presses Return when the keyboard covers it (Settings' sign-in sheet). */
export async function submitSandboxPassword(wda, button) {
  if (button) await wda.tapNode(button);
  else await wda.keys("\n");
  return button ? `tap ${button.label}` : "press Return";
}

/** Fails if the password appears in any file under `dir` (logs, reports, screenshots' metadata). */
export function assertNoPasswordIn(dir) {
  const password = readPassword();
  const needle = Buffer.from(password);
  const leaks = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const file = path.join(current, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (fs.readFileSync(file).includes(needle)) leaks.push(file);
    }
  };
  walk(dir);
  if (leaks.length) {
    throw new Error(
      `Sandbox password found in run output: ${leaks.join(", ")}; delete these files`,
    );
  }
}
