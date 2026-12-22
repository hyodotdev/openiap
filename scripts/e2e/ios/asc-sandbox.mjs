// Clears a Sandbox Apple Account's purchase history through the App Store
// Connect API, the only way to make a bought non-consumable purchasable again.
// Opt-in (run.mjs --clear-sandbox-history): it also removes the tester's
// purchases from before the run. Needs an App Store Connect API key:
// ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PATH (the AuthKey_*.p8 file).

import crypto from "node:crypto";
import fs from "node:fs";

const API = "https://api.appstoreconnect.apple.com";

function token() {
  const {
    ASC_KEY_ID: kid,
    ASC_ISSUER_ID: iss,
    ASC_KEY_PATH: keyPath,
  } = process.env;
  if (!kid || !iss || !keyPath)
    throw new Error(
      "--clear-sandbox-history needs ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PATH",
    );
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: "ES256", kid, typ: "JWT" })}.${encode({ iss, iat: now, exp: now + 600, aud: "appstoreconnect-v1" })}`;
  const signature = crypto.sign("sha256", Buffer.from(unsigned), {
    key: fs.readFileSync(keyPath),
    dsaEncoding: "ieee-p1363",
  });
  return `${unsigned}.${signature.toString("base64url")}`;
}

async function call(method, route, body) {
  const response = await fetch(API + route, {
    method,
    headers: {
      Authorization: `Bearer ${token()}`,
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(
      `App Store Connect ${method} ${route} -> ${response.status}`,
    );
  return response.json();
}

export async function clearSandboxPurchaseHistory(email) {
  const testers = await call("GET", "/v2/sandboxTesters?limit=200");
  const tester = testers.data.find(
    (item) =>
      item.attributes?.acAccountName?.toLowerCase() === email.toLowerCase(),
  );
  if (!tester)
    throw new Error("The sandbox account is not a tester in App Store Connect");
  await call("POST", "/v2/sandboxTestersClearPurchaseHistoryRequest", {
    data: {
      type: "sandboxTestersClearPurchaseHistoryRequest",
      relationships: {
        sandboxTesters: { data: [{ type: "sandboxTesters", id: tester.id }] },
      },
    },
  });
}
