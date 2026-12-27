import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import {
  chmod,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  loadSession,
  normalizeOrigin,
  saveSession,
} from "../src/kit/session.mjs";
import { kitClient } from "../src/kit/client.mjs";
import { runKit } from "../src/kit/index.mjs";
import { redactStoreEvidence } from "../src/kit/output.mjs";

const bin = fileURLToPath(new URL("../bin/openiap.mjs", import.meta.url));
let directory, origin, server;
let logoutError;
let loginPollErrors = [];
let deviceLifetime = 5000;
let verificationUrl;
let syncConflict = false;
let syncJob = { status: "succeeded" };
let catalogPlan;
let catalogPlanOnSave;
let dedupesLeft = 0;
// Failures the next sync status reads get, one each: { status, code }.
let statusFailures = [];
let uploadFails = false;
let fileSaveRefused = false;
let syncScopeError = false;
let syncResponseLost = false;
const purchase = {
  _id: "purchase-a",
  productId: "premium",
  requestData: { store: "google", purchaseToken: "fixture-purchase-token" },
  remoteResponse: "fixture-signed-response",
  remoteId: "fixture-purchase-token",
  transactionId: "fixture-purchase-token",
  rawEvidenceVisible: true,
};
const requests = [];
const jwt = (exp = Date.now() / 1000 + 3600) =>
  `header.${Buffer.from(JSON.stringify({ exp, sub: "user|session" })).toString("base64url")}.signature`;
const tokens = () => ({ token: jwt(), refreshToken: "fixture-refresh" });

async function run(args, env = {}, input, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bin, "kit", ...args], {
      cwd,
      timeout: 10000,
      env: {
        ...process.env,
        IAPKIT_TOKEN: "",
        IAPKIT_BASE_URL: origin,
        OPENIAP_CONFIG_DIR: directory,
        ...env,
      },
    });
    let stdout = "",
      stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
    if (input) {
      child.stdin.write(input[0]);
      setTimeout(() => child.stdin.end(input[1]), 200);
    } else child.stdin.end();
  });
}

before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "openiap-cli-test-"));
  process.env.OPENIAP_CONFIG_DIR = directory;
  server = createServer(async (request, response) => {
    if (request.url === "/health") {
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify({ status: "ok" }));
      return;
    }
    if (request.url === "/upload") {
      let size = 0;
      for await (const chunk of request) size += chunk.length;
      requests.push({
        url: request.url,
        size,
        contentType: request.headers["content-type"],
      });
      if (uploadFails) {
        response.writeHead(500);
        response.end();
        return;
      }
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify({ storageId: "storage-a" }));
      return;
    }
    let text = "";
    for await (const chunk of request) text += chunk;
    const body = JSON.parse(text);
    requests.push({
      url: request.url,
      body,
      authorization: request.headers.authorization,
    });
    if (
      request.url === "/cli/v1/auth/token" &&
      body.deviceCode &&
      loginPollErrors.length
    ) {
      const failure = loginPollErrors.shift();
      response.writeHead(failure.status, {
        "Content-Type": failure.html ? "text/html" : "application/json",
      });
      if (failure.disconnect) {
        response.flushHeaders();
        response.write('{"ok":');
        setImmediate(() => response.destroy());
      } else
        response.end(
          failure.html
            ? "Gateway temporarily unavailable"
            : JSON.stringify({
                ok: false,
                error: {
                  code: failure.code,
                  message: "Fixture login response",
                },
              }),
        );
      return;
    }
    if (body.command === "sync status" && statusFailures.length) {
      const failure = statusFailures.shift();
      response.writeHead(failure.status, {
        "Content-Type": failure.html ? "text/html" : "application/json",
      });
      response.end(
        failure.html
          ? "Gateway temporarily unavailable"
          : JSON.stringify({
              ok: false,
              error: { code: failure.code, message: "Fixture status failure" },
            }),
      );
      return;
    }
    if (body.command === "files save" && fileSaveRefused) {
      response.setHeader("Content-Type", "application/json");
      response.end(
        JSON.stringify({
          ok: true,
          data: {
            success: false,
            code: "UPLOAD_EXPIRED",
            message: "The upload reservation expired",
          },
        }),
      );
      return;
    }
    if (body.command === "sync products" && syncResponseLost) {
      response.writeHead(502, { "Content-Type": "text/html" });
      response.end("Bad gateway");
      return;
    }
    if (body.command === "sync products" && syncScopeError) {
      response.writeHead(403, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          ok: false,
          error: { code: "INSUFFICIENT_SCOPE", message: "Admin scope needed." },
        }),
      );
      return;
    }
    if (body.command === "sync products" && syncConflict) {
      response.writeHead(400, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          ok: false,
          error: {
            code: "INVALID_INPUT",
            message:
              "A different sync is already running. Wait for or cancel job preview-a.",
          },
        }),
      );
      return;
    }
    if (body.command === "logout" && logoutError) {
      response.writeHead(401, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          ok: false,
          error: { code: logoutError, message: "Sign in again." },
        }),
      );
      return;
    }
    let data;
    if (request.url === "/cli/v1/auth/device")
      data = {
        deviceCode: "device-secret",
        userCode: "ABCD123456",
        verificationUrl:
          verificationUrl ?? `${origin}/cli/authorize?user_code=ABCD123456`,
        interval: 0,
        expiresAt: Date.now() + deviceLifetime,
      };
    else if (request.url.startsWith("/cli/v1/auth/")) data = tokens();
    else if (body.command === "orgs list")
      data = [{ _id: "org-a" }, { _id: "org-b" }];
    else if (body.command === "projects list")
      data = [{ _id: `${body.args.organizationId}-project` }];
    else if (body.command === "sync products") {
      data =
        dedupesLeft > 0
          ? { jobId: `job-running-${dedupesLeft--}`, deduped: true }
          : { jobId: "job-a", deduped: false };
    } else if (body.command === "catalog save")
      data =
        body.args.dryRun === false
          ? { ...(catalogPlanOnSave ?? catalogPlan), applied: true }
          : { ...catalogPlan, applied: false };
    else if (body.command === "catalog pull")
      data = {
        products: [{ productId: "coins.100", platforms: ["IOS"] }],
        status: [
          {
            productId: "coins.100",
            platform: "IOS",
            state: "Ready",
            storeStatus: "WAITING_FOR_REVIEW",
          },
        ],
      };
    else if (body.command === "projects get")
      data = { organizationId: "org-a", name: "Test app" };
    else if (body.command === "files reserve")
      data = {
        uploadUrl: `${origin}/upload`,
        uploadReservationId: "reservation-a",
      };
    else if (body.command === "sync status") data = syncJob;
    else if (body.command === "purchases get") data = purchase;
    else if (body.command === "purchases list")
      data = { page: [purchase], isDone: true, continueCursor: "" };
    else if (body.command === "webhooks notifications")
      data = {
        page: [
          {
            store: "apple",
            transactionId: "fixture-purchase-token",
            originalTransactionId: "fixture-purchase-token",
            productId: "premium",
            rawEvidenceVisible: true,
          },
        ],
      };
    else if (["webhooks list", "webhooks failed"].includes(body.command))
      data = [
        {
          _id: "destination-a",
          url: "https://user:fixture-token@receiver.example/fixture-token?key=fixture-token",
          lastError: "Receiver rejected fixture-token",
        },
      ];
    else if (body.command === "tokens create")
      data = { token: "one-time-fixture-token" };
    else if (body.command === "credentials download")
      data = {
        fileName: "review.png",
        mimeType: "image/png",
        base64: Buffer.alloc(7 * 1024 * 1024).toString("base64"),
      };
    else data = { command: body.command, args: body.args };
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ ok: true, data }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  delete process.env.OPENIAP_CONFIG_DIR;
  await new Promise((resolve) => server.close(resolve));
  await rm(directory, { recursive: true, force: true });
});

test("kit schema discovers commands without contacting IAPKit or exposing transport authentication", async () => {
  const count = requests.length;
  const result = await run(["schema", "keys", "create", "--json"]);
  assert.equal(result.status, 0);
  const schema = JSON.parse(result.stdout).data.inputSchema;
  assert.ok(schema.properties.keyType);
  assert.equal(schema.properties.apiKey, undefined);
  assert.deepEqual(schema.required, ["projectId", "name", "keyType"]);
  assert.equal(requests.length, count);
});

test("setup renders the shared framework snippets without authentication", async () => {
  const count = requests.length;
  const result = await run([
    "setup",
    "--framework",
    "expo",
    "--product-id",
    "premium",
    "--json",
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(JSON.parse(result.stdout).data.snippet, /expo-iap/);
  assert.match(
    JSON.parse(result.stdout).data.snippet,
    /IAPKIT_PUBLISHABLE_KEY/,
  );
  assert.equal(requests.length, count);
});

test("setup imports the package of the React Native framework asked for", async () => {
  for (const [framework, name] of [
    ["expo", "expo-iap"],
    ["react-native", "react-native-iap"],
    ["crosstive", "crosstive-iap"],
  ]) {
    const result = await run(["setup", "--framework", framework, "--json"]);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(
      JSON.parse(result.stdout).data.snippet.includes(`} from '${name}';`),
      framework,
    );
  }
});

test("setup supports .NET MAUI and says what the example covers", async () => {
  const result = await run(["setup", "--framework", "maui", "--json"]);
  assert.equal(result.status, 0, result.stderr);
  const { snippet, coverage } = JSON.parse(result.stdout).data;
  assert.match(
    snippet,
    /OpenIapClient\.Mutation\.VerifyPurchaseWithProviderAsync/,
  );
  assert.ok(
    snippet.indexOf("GrantEntitlement(") <
      snippet.indexOf("OpenIapClient.Mutation.FinishTransactionAsync("),
  );
  assert.match(coverage, /then finish the transaction/);
  assert.match(coverage, /https:\/\/openiap\.dev\/docs\/lifecycle/);
});

test("health probes the server independently of login", async () => {
  const result = await run(["health", "--json"], {
    OPENIAP_CONFIG_DIR: path.join(directory, "no-login"),
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).data.status, "ok");
});

test("interrupted response bodies return the stable network error code", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.error(
              new DOMException("Connection interrupted", "AbortError"),
            );
          },
        }),
      ),
  );
  await assert.rejects(kitClient(origin).health(), { code: "NETWORK_ERROR" });
});

test("oversized responses keep their error code when cancellation fails", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(16 * 1024 * 1024 + 1));
          },
          cancel() {
            throw new Error("Connection closed during cancellation");
          },
        }),
      ),
  );
  await assert.rejects(kitClient(origin).health(), {
    code: "RESPONSE_TOO_LARGE",
  });
});

test("browser login persists a private session reused by separate CLI processes", async () => {
  const login = await run(["login", "--no-browser", "--json"]);
  assert.equal(login.status, 0, login.stderr);
  assert.match(login.stderr, /ABCD123456/);
  assert.doesNotMatch(
    login.stdout + login.stderr,
    /device-secret|fixture-refresh|signature/,
  );
  const files = await readdir(directory);
  assert.equal(files.length, 1);
  assert.equal(
    (await stat(path.join(directory, files[0]))).mode & 0o777,
    0o600,
  );
  const whoami = await run(["whoami", "--json"]);
  assert.equal(whoami.status, 0, whoami.stderr);
  assert.match(requests.at(-1).authorization, /^Bearer header\./);
  assert.doesNotMatch(whoami.stdout, /fixture-refresh|signature/);
});

test("expired access tokens refresh before sending a mutation", async () => {
  await saveSession(origin, { token: jwt(1), refreshToken: "fixture-refresh" });
  const result = await run([
    "keys",
    "create",
    "--project",
    "project-a",
    "--name",
    "CI",
    "--key-type",
    "secret",
    "--yes",
    "--json",
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(requests.at(-2).url, "/cli/v1/auth/refresh");
  assert.deepEqual(requests.at(-1).body.args, {
    projectId: "project-a",
    name: "CI",
    keyType: "secret",
  });
});

test("destructive commands and invalid --wait never send a mutation", async () => {
  const count = requests.length;
  const denied = await run(["keys", "revoke", "--key", "key-a", "--json"]);
  assert.equal(JSON.parse(denied.stdout).error.code, "CONFIRMATION_REQUIRED");
  assert.equal(requests.length, count);
  const wait = await run([
    "keys",
    "create",
    "--project",
    "p",
    "--name",
    "CI",
    "--key-type",
    "secret",
    "--wait",
    "--json",
  ]);
  assert.equal(wait.status, 1);
  assert.equal(requests.length, count);
  const approved = await run([
    "keys",
    "revoke",
    "--key",
    "key-a",
    "--yes",
    "--json",
  ]);
  assert.equal(approved.status, 0, approved.stderr);
  assert.equal(requests.at(-1).body.confirmed, true);
});

test("output and timeout failures are checked before any secret or store mutation", async () => {
  const count = requests.length;
  const file = path.join(directory, "existing-output.json");
  await writeFile(file, "keep existing work");
  const key = await run([
    "keys",
    "regenerate",
    "--key",
    "k",
    "--yes",
    "--output",
    file,
    "--json",
  ]);
  assert.equal(key.status, 1);
  assert.equal(requests.length, count);
  assert.equal(await readFile(file, "utf8"), "keep existing work");
  const sync = await run([
    "sync",
    "products",
    "--project",
    "p",
    "--store",
    "apple",
    "--apply",
    "--yes",
    "--wait",
    "--timeout",
    "invalid",
    "--json",
  ]);
  assert.equal(sync.status, 1);
  assert.equal(requests.length, count);
});

for (const args of [
  [
    "tokens",
    "create",
    "--name",
    "CI",
    "--scope",
    "read",
    "--expires-in-days",
    "1",
  ],
  ["keys", "create", "--project", "p", "--name", "CI", "--key-type", "secret"],
  [
    "webhooks",
    "create",
    "--project",
    "p",
    "--url",
    "https://example.com/events",
  ],
  ["credentials", "download", "--file-id", "file-a"],
]) {
  test(`${args.slice(0, 2).join(" ")} requires confirmation before credentials or network access`, async () => {
    const count = requests.length;
    const result = await run([...args, "--json"]);
    assert.equal(JSON.parse(result.stdout).error.code, "CONFIRMATION_REQUIRED");
    assert.equal(requests.length, count);
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /one-time-fixture-token/,
    );
  });
}

test("confirmed token output is private and absent from stdout", async () => {
  const file = path.join(directory, "automation-token.json");
  const result = await run([
    "tokens",
    "create",
    "--name",
    "CI",
    "--scope",
    "read",
    "--expires-in-days",
    "1",
    "--yes",
    "--output",
    file,
    "--json",
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    JSON.parse(await readFile(file, "utf8")).token,
    "one-time-fixture-token",
  );
  assert.equal((await stat(file)).mode & 0o777, 0o600);
  assert.doesNotMatch(result.stdout + result.stderr, /one-time-fixture-token/);
  assert.equal(requests.at(-1).body.confirmed, true);
});

test("key deactivation requires confirmation through flags and JSON input", async () => {
  const count = requests.length;
  const file = path.join(directory, "deactivate-key.json");
  await writeFile(file, JSON.stringify({ keyId: "k", isActive: false }));
  for (const args of [
    ["--key", "k", "--is-active", "false"],
    ["--file", file],
  ]) {
    const result = await run(["keys", "update", ...args, "--json"]);
    assert.equal(JSON.parse(result.stdout).error.code, "CONFIRMATION_REQUIRED");
    assert.equal(requests.length, count);
  }
  const rename = await run([
    "keys",
    "update",
    "--key",
    "k",
    "--name",
    "Renamed",
    "--json",
  ]);
  assert.equal(rename.status, 0, rename.stderr);
  const disable = await run([
    "keys",
    "update",
    "--file",
    file,
    "--yes",
    "--json",
  ]);
  assert.equal(disable.status, 0, disable.stderr);
  assert.equal(requests.at(-1).body.args.isActive, false);
  assert.equal(requests.at(-1).body.confirmed, true);
});

test("JSON files supply nested values and flags override selected fields", async () => {
  const file = path.join(directory, "product.json");
  await writeFile(
    file,
    JSON.stringify({
      projectId: "p",
      productId: "premium",
      platform: "IOS",
      type: "Subscription",
      title: "Original",
      localizations: [{ locale: "en-US", title: "Premium" }],
    }),
  );
  const result = await run([
    "products",
    "create",
    "--file",
    file,
    "--title",
    "Updated",
    "--regions",
    "all",
    "--json",
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(requests.at(-1).body.args.title, "Updated");
  assert.equal(requests.at(-1).body.args.localizations[0].locale, "en-US");
  assert.equal(requests.at(-1).body.args.regions, "all");
});

test("nullable credential strings accept values and JSON null for clearing", async () => {
  const tax = await run([
    "orgs",
    "update",
    "--org",
    "org-a",
    "--tax-id",
    "123456789",
    "--json",
  ]);
  assert.equal(tax.status, 0, tax.stderr);
  assert.equal(requests.at(-1).body.args.taxId, "123456789");
  const configured = await run([
    "credentials",
    "configure",
    "--project",
    "p",
    "--amazon-shared-secret",
    "fixture-sensitive-value",
    "--json",
  ]);
  assert.equal(configured.status, 0, configured.stderr);
  assert.equal(
    requests.at(-1).body.args.amazonSharedSecret,
    "fixture-sensitive-value",
  );
  const cleared = await run([
    "credentials",
    "configure",
    "--project",
    "p",
    "--amazon-shared-secret",
    "null",
    "--json",
  ]);
  assert.equal(cleared.status, 0, cleared.stderr);
  assert.equal(requests.at(-1).body.args.amazonSharedSecret, null);
});

test("piped JSON preserves UTF-8 split across input chunks", async () => {
  const body = Buffer.from(
    JSON.stringify({
      projectId: "p",
      productId: "premium",
      platform: "IOS",
      type: "NonConsumable",
      title: "한글",
    }),
  );
  const boundary = body.indexOf(Buffer.from("한")) + 1;
  const result = await run(
    ["products", "create", "--file", "-", "--json"],
    {},
    [body.subarray(0, boundary), body.subarray(boundary)],
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(requests.at(-1).body.args.title, "한글");
});

test("downloads supported screenshot sizes without printing base64", async () => {
  const file = path.join(directory, "review.png");
  const result = await run([
    "credentials",
    "download",
    "--file-id",
    "file-a",
    "--yes",
    "--output",
    file,
    "--json",
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal((await stat(file)).size, 7 * 1024 * 1024);
  assert.equal(JSON.parse(result.stdout).data.saved, true);
  assert.ok(result.stdout.length < 1024);
});

test("projects list explicitly visits every accessible organization", async () => {
  const result = await run(["projects", "list", "--json"]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).data.length, 2);
});

test("sync is a dry run unless explicitly applied and supports job waiting", async () => {
  const preview = await run([
    "sync",
    "products",
    "--project",
    "p",
    "--store",
    "apple",
    "--json",
  ]);
  assert.equal(preview.status, 0, preview.stderr);
  assert.equal(requests.at(-1).body.args.dryRun, true);
  assert.equal(requests.at(-1).body.args.platform, "IOS");
  const apply = await run([
    "sync",
    "products",
    "--project",
    "p",
    "--store",
    "google",
    "--apply",
    "--yes",
    "--wait",
    "--json",
  ]);
  assert.equal(apply.status, 0, apply.stderr);
  assert.equal(JSON.parse(apply.stdout).data.status, "succeeded");
  assert.equal(requests.at(-2).body.args.dryRun, false);
});

for (const args of [
  ["purchases", "get", "--purchase-id", "purchase-a"],
  ["purchases", "list", "--project", "p"],
  ["webhooks", "notifications", "--project", "p"],
]) {
  test(`${args.slice(0, 2).join(" ")} hides replayable evidence from an older raw response`, async () => {
    const result = await run([...args, "--json"]);
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /fixture-purchase-token|fixture-signed-response/,
    );
    const data = JSON.parse(result.stdout).data;
    const row = data.page ? data.page[0] : data;
    assert.equal(row.productId, "premium");
    assert.equal(row.rawEvidenceVisible, false);
    assert.equal(row.remoteId, undefined);
    assert.equal(row.transactionId, undefined);
  });
}

for (const command of ["list", "failed"]) {
  test(`webhooks ${command} hides receiver credentials from older responses`, async () => {
    const result = await run(["webhooks", command, "--project", "p", "--json"]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).data, [
      { _id: "destination-a", destinationHost: "receiver.example" },
    ]);
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /fixture-token|lastError/,
    );
  });
}

test("catalog payload fields are preserved when they resemble store evidence", () => {
  const payload = {
    body: {
      remoteId: "catalog-rule",
      purchaseToken: "public-field",
      transactions: ["catalog-value"],
    },
  };
  assert.equal(redactStoreEvidence("payloads get", payload, false), payload);
});

test("purchase evidence needs explicit confirmation even with output files", async () => {
  for (const confirmed of [false, true]) {
    const file = path.join(directory, `purchase-${confirmed}.json`);
    const result = await run([
      "purchases",
      "get",
      "--purchase-id",
      "purchase-a",
      "--output",
      file,
      "--json",
      ...(confirmed ? ["--yes"] : []),
    ]);
    assert.equal(result.status, 0, result.stderr);
    const data = JSON.parse(await readFile(file, "utf8"));
    assert.equal(
      data.remoteId,
      confirmed ? "fixture-purchase-token" : undefined,
    );
    assert.equal((await stat(file)).mode & 0o777, 0o600);
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /fixture-purchase-token|fixture-signed-response/,
    );
  }
});

for (const job of [
  {
    status: "succeeded",
    result: {
      pulled: 0,
      pushed: 0,
      failures: [{ productId: "premium", reason: "Rejected by store" }],
    },
  },
  { status: "succeeded", progress: { failuresCount: 2 } },
  { status: "succeeded", result: { failures: [], failuresTruncated: true } },
  { status: "failed", error: "Worker stopped" },
]) {
  test(`sync waiting fails for ${JSON.stringify(job)}`, async () => {
    syncJob = job;
    try {
      const result = await run([
        "sync",
        "products",
        "--project",
        "p",
        "--store",
        "google",
        "--apply",
        "--yes",
        "--wait",
        "--json",
      ]);
      assert.equal(result.status, 1);
      const error = JSON.parse(result.stdout).error;
      assert.equal(error.code, "JOB_FAILED");
      assert.equal(error.jobId, "job-a");
      assert.equal(error.details.status, job.status);
      if (job.result)
        assert.deepEqual(error.details.failures, job.result.failures);
      if (job.progress) assert.equal(error.details.failuresCount, 2);
      if (job.error) assert.equal(error.details.error, job.error);
    } finally {
      syncJob = { status: "succeeded" };
    }
  });
}

test("automation tokens do not overwrite a developer's saved login", async () => {
  const file = (await readdir(directory)).find((name) =>
    /^[a-f0-9]{24}\.json$/.test(name),
  );
  const before = await readFile(path.join(directory, file), "utf8");
  const result = await run(["whoami", "--json"], {
    IAPKIT_TOKEN: "fixture-automation",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(await readFile(path.join(directory, file), "utf8"), before);
  const count = requests.length;
  const unconfirmed = await run(["logout", "--json"], {
    IAPKIT_TOKEN: "fixture-automation",
  });
  assert.equal(
    JSON.parse(unconfirmed.stdout).error.code,
    "CONFIRMATION_REQUIRED",
  );
  assert.equal(requests.length, count);
  const logout = await run(["logout", "--yes", "--json"], {
    IAPKIT_TOKEN: "fixture-automation",
  });
  assert.equal(logout.status, 0, logout.stderr);
  assert.equal(requests.at(-1).body.confirmed, true);
  assert.equal(await readFile(path.join(directory, file), "utf8"), before);
});

test("credentials never cross origins, insecure remote HTTP is rejected", async () => {
  assert.throws(() => normalizeOrigin("http://example.com"));
  assert.throws(() => normalizeOrigin("https://kit.openiap.dev/path"));
  assert.throws(() => normalizeOrigin("https://user:password@example.com"));
  const result = await run([
    "whoami",
    "--base-url",
    "https://example.com",
    "--json",
  ]);
  assert.equal(result.status, 3);
  assert.equal(JSON.parse(result.stdout).error.code, "UNAUTHENTICATED");
});

test("malformed JSON and unknown flags fail without echoing source secrets", async () => {
  const file = path.join(directory, "malformed.json");
  await writeFile(file, "{secret-value-do-not-echo");
  const result = await run(["keys", "create", "--file", file, "--json"]);
  assert.equal(result.status, 1);
  assert.doesNotMatch(
    result.stdout + result.stderr,
    /secret-value-do-not-echo/,
  );
  const unknown = await run([
    "keys",
    "list",
    "--project",
    "p",
    "--typo",
    "--json",
  ]);
  assert.equal(unknown.status, 1);
});

test("generated input schemas reject invalid enums and nested values before authentication", async () => {
  const cases = [
    [
      "subscriptions",
      "status",
      "--project",
      "p",
      "--user-id",
      "u",
      "--environment",
      "Sandbox",
    ],
    ["keys", "create", "--project", "p", "--name", "CI", "--key-type", "owner"],
    [
      "products",
      "create",
      "--project",
      "p",
      "--product-id",
      "item",
      "--platform",
      "IOS",
      "--type",
      "Consumable",
      "--title",
      "Item",
      "--localizations",
      '[{"locale":"ko-KR","title":42}]',
    ],
    ["products", "list", "--project", "p", "--limit", "null"],
    ["projects", "list", "--org", "o", "--constructor", "hidden"],
    [
      "products",
      "create",
      "--project",
      "p",
      "--product-id",
      "item",
      "--platform",
      "IOS",
      "--type",
      "Consumable",
      "--title",
      "Item",
      "--localizations",
      '[{"locale":"ko-KR","title":"Valid","toString":"hidden"}]',
    ],
  ];
  const count = requests.length;
  for (const args of cases) {
    const result = await run([...args, "--json"]);
    assert.equal(result.status, 1);
    const error = JSON.parse(result.stdout).error;
    assert.equal(error.code, "INVALID_INPUT");
    assert.match(error.message, /Invalid --|Unknown option/);
  }
  assert.equal(requests.length, count);
});

test(
  "non-regular JSON inputs fail without hanging or contacting IAPKit",
  { skip: process.platform === "win32" },
  async () => {
    const fifo = path.join(directory, "input.fifo");
    execFileSync("mkfifo", [fifo]);
    const count = requests.length;
    const result = await run(["keys", "create", "--file", fifo, "--json"]);
    assert.equal(result.status, 1);
    assert.equal(JSON.parse(result.stdout).error.code, "INVALID_INPUT");
    assert.equal(requests.length, count);
  },
);

test("corrupt saved credentials never appear in diagnostics", async () => {
  const file = (await readdir(directory)).find((name) =>
    /^[a-f0-9]{24}\.json$/.test(name),
  );
  await writeFile(
    path.join(directory, file),
    "{private-credential-do-not-echo",
    { mode: 0o600 },
  );
  const result = await run(["whoami", "--json"]);
  assert.equal(result.status, 3);
  assert.doesNotMatch(
    result.stdout + result.stderr,
    /private-credential-do-not-echo/,
  );
  assert.equal(JSON.parse(result.stdout).error.code, "INVALID_SESSION");
  const logout = await run(["logout", "--json"]);
  assert.equal(logout.status, 3);
  assert.equal(await loadSession(origin), null);
});

for (const code of ["UNAUTHENTICATED", "SESSION_EXPIRED"]) {
  test(`logout clears local credentials after server ${code}`, async () => {
    await saveSession(origin, tokens());
    logoutError = code;
    try {
      const result = await run(["logout", "--json"]);
      assert.equal(result.status, 3);
      assert.equal(JSON.parse(result.stdout).error.code, code);
      assert.equal(await loadSession(origin), null);
    } finally {
      logoutError = undefined;
    }
  });
}

test("logout clears local credentials when the server is unreachable", async () => {
  const unavailable = "http://127.0.0.1:1";
  await saveSession(unavailable, tokens());
  const result = await run(["logout", "--json"], {
    IAPKIT_BASE_URL: unavailable,
  });
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).error.code, "NETWORK_ERROR");
  assert.equal(await loadSession(unavailable), null);
});

test("login retries a transient server failure and pending approval before succeeding", async () => {
  const count = requests.length;
  loginPollErrors = [
    { status: 503, code: "REQUEST_FAILED" },
    { status: 428, code: "AUTHORIZATION_PENDING" },
  ];
  try {
    const result = await run(["login", "--no-browser", "--json"]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).data.loggedIn, true);
    assert.equal(
      requests.slice(count).filter((r) => r.url === "/cli/v1/auth/token")
        .length,
      3,
    );
  } finally {
    loginPollErrors = [];
  }
});

test(
  "login opens only a web address in the browser",
  { skip: process.platform === "win32" },
  async () => {
    const fakeBin = await mkdtemp(path.join(tmpdir(), "openiap-cli-opener-"));
    const opened = path.join(fakeBin, "opened.txt");
    for (const name of ["open", "xdg-open"]) {
      const file = path.join(fakeBin, name);
      await writeFile(file, `#!/bin/sh\necho "$1" >> "${opened}"\n`);
      await chmod(file, 0o755);
    }
    const env = { PATH: `${fakeBin}${path.delimiter}${process.env.PATH}` };
    const openedUrls = async () => {
      // The opener is detached, so its write can land after the CLI exits.
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const text = await readFile(opened, "utf8").catch(() => "");
        if (text) return text.trim().split("\n");
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return [];
    };
    try {
      verificationUrl = "file:///etc/hosts";
      assert.equal((await run(["login", "--json"], env)).status, 0);
      verificationUrl = undefined;
      assert.equal((await run(["login", "--json"], env)).status, 0);
      assert.deepEqual(await openedUrls(), [
        `${origin}/cli/authorize?user_code=ABCD123456`,
      ]);
    } finally {
      verificationUrl = undefined;
      await rm(fakeBin, { recursive: true, force: true });
    }
  },
);

test("login retries a lost response and an HTML gateway error", async () => {
  loginPollErrors = [
    { status: 200, disconnect: true },
    { status: 502, html: true },
  ];
  deviceLifetime = 9000;
  try {
    const result = await run(["login", "--no-browser", "--json"]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).data.loggedIn, true);
  } finally {
    loginPollErrors = [];
    deviceLifetime = 5000;
  }
});

test("login retries stop when its approval code expires", async () => {
  loginPollErrors = [{ status: 503, code: "REQUEST_FAILED" }];
  deviceLifetime = 250;
  const count = requests.length;
  try {
    const result = await run(["login", "--no-browser", "--json"]);
    assert.equal(result.status, 1);
    assert.equal(JSON.parse(result.stdout).error.code, "EXPIRED_TOKEN");
    assert.equal(
      requests.slice(count).filter((r) => r.url === "/cli/v1/auth/token")
        .length,
      1,
    );
  } finally {
    loginPollErrors = [];
    deviceLifetime = 5000;
  }
});

test("login skips a final poll when a clamped wait wakes one millisecond early", async (t) => {
  const routes = [];
  let stdout = "";
  const exitCode = process.exitCode;
  const writeStdout = process.stdout.write.bind(process.stdout);
  t.mock.method(Date, "now", () => 1000);
  t.mock.method(process.stdout, "write", (chunk, ...args) => {
    if (typeof chunk !== "string" || !chunk.startsWith("{"))
      return writeStdout(chunk, ...args);
    stdout += chunk;
    return true;
  });
  t.mock.method(process.stderr, "write", () => true);
  t.mock.method(globalThis, "fetch", async (url) => {
    routes.push(new URL(url).pathname);
    return Response.json(
      routes.length === 1
        ? {
            ok: true,
            data: {
              deviceCode: "device-secret",
              userCode: "ABCD123456",
              verificationUrl: `${origin}/cli/authorize`,
              interval: 1,
              expiresAt: 1001,
            },
          }
        : { ok: false, error: { code: "ACCESS_DENIED", message: "Denied" } },
      { status: routes.length === 1 ? 200 : 403 },
    );
  });
  try {
    await runKit(["login", "--base-url", origin, "--no-browser", "--json"]);
    assert.equal(process.exitCode, 1);
    assert.equal(JSON.parse(stdout).error.code, "EXPIRED_TOKEN");
    assert.deepEqual(routes, ["/cli/v1/auth/device"]);
  } finally {
    process.exitCode = exitCode;
  }
});

test("login keeps polling when this computer's clock runs ahead", async () => {
  deviceLifetime = -60 * 60_000;
  try {
    const result = await run(["login", "--no-browser", "--json"]);
    assert.equal(result.status, 0);
    assert.equal(JSON.parse(result.stdout).data.loggedIn, true);
  } finally {
    deviceLifetime = 5000;
  }
});

for (const [code, status] of [
  ["ACCESS_DENIED", 403],
  ["EXPIRED_TOKEN", 400],
  ["UNAUTHENTICATED", 401],
  ["INVALID_INPUT", 400],
]) {
  test(`login does not retry terminal ${code}`, async () => {
    loginPollErrors = [{ code, status }];
    const count = requests.length;
    try {
      const result = await run(["login", "--no-browser", "--json"]);
      assert.notEqual(result.status, 0);
      assert.equal(JSON.parse(result.stdout).error.code, code);
      assert.equal(
        requests.slice(count).filter((r) => r.url === "/cli/v1/auth/token")
          .length,
        1,
      );
    } finally {
      loginPollErrors = [];
    }
  });
}

test("an apply conflict exits without polling the unrelated preview", async () => {
  await saveSession(origin, tokens());
  const count = requests.length;
  syncConflict = true;
  try {
    const result = await run([
      "sync",
      "products",
      "--project",
      "p",
      "--store",
      "apple",
      "--apply",
      "--yes",
      "--wait",
      "--json",
    ]);
    assert.equal(result.status, 1);
    assert.equal(JSON.parse(result.stdout).error.code, "INVALID_INPUT");
    assert.deepEqual(
      requests.slice(count).map((r) => r.body.command),
      ["sync products"],
    );
  } finally {
    syncConflict = false;
  }
});

const catalogProducts = [
  {
    productId: "pro.monthly",
    platforms: ["IOS", "Android"],
    type: "Subscription",
    title: "Pro Monthly",
    priceAmountMicros: 9990000,
    currency: "USD",
    billingPeriod: "P1M",
    subscriptionGroupName: "Pro",
  },
];
const freshPlan = () => ({
  changes: ["IOS", "Android"].map((platform) => ({
    productId: "pro.monthly",
    platform,
    action: "create",
    fields: [],
    pendingPush: true,
  })),
  errors: [],
  notInCatalog: [{ productId: "legacy", platform: "IOS" }],
  alsoPushed: [],
  storeSetupMissing: { IOS: [], Android: [] },
  appleReviewScreenshot: null,
});

// A PNG signature, so the CLI's image check passes.
const fakePng = (fill) =>
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(56, fill),
  ]);

async function catalogFile(catalog) {
  const folder = await mkdtemp(path.join(directory, "catalog-"));
  await writeFile(path.join(folder, "review.png"), fakePng(1));
  const file = path.join(folder, "openiap.catalog.json");
  await writeFile(file, JSON.stringify(catalog));
  return file;
}

test("catalog prompt documents every catalog field the server accepts", async () => {
  const result = await run(["catalog", "prompt"]);
  assert.equal(result.status, 0);
  const operations = JSON.parse(
    await readFile(new URL("../src/kit/operations.json", import.meta.url)),
  );
  const fields = Object.keys(
    operations.find((op) => op.command === "catalog save").args.value.products
      .fieldType.value.value,
  );
  assert.ok(fields.length >= 12);
  for (const field of fields)
    assert.ok(result.stdout.includes(`\`${field}\``), `prompt misses ${field}`);
  // The prompt's example must itself be a valid catalog file.
  const example = [...result.stdout.matchAll(/```json\n([\s\S]*?)```/g)].at(-1);
  const parsed = JSON.parse(example[1]);
  for (const product of parsed.products)
    assert.deepEqual(
      Object.keys(product).filter((key) => !fields.includes(key)),
      [],
    );
});

test("catalog apply previews without writing, then applies and pushes with --yes", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  const file = await catalogFile({
    project: "p",
    apple: { reviewScreenshot: "./review.png" },
    products: catalogProducts,
  });

  let count = requests.length;
  const preview = await run(["catalog", "apply", "--file", file]);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(
    preview.stdout,
    /\+ pro\.monthly +IOS +create +USD 9\.99 \/ P1M/,
  );
  assert.match(preview.stdout, /legacy .*not in the file, kept/);
  assert.match(preview.stdout, /review\.png will be uploaded/);
  assert.match(preview.stdout, /Run again with --yes/);
  assert.deepEqual(
    requests.slice(count).map((r) => [r.body?.command, r.body?.args?.dryRun]),
    [
      ["projects get", undefined],
      ["catalog save", true],
    ],
  );

  count = requests.length;
  const applied = await run([
    "catalog",
    "apply",
    "--file",
    file,
    "--yes",
    "--json",
  ]);
  assert.equal(applied.status, 0, applied.stdout);
  const data = JSON.parse(applied.stdout).data;
  assert.equal(data.applied, true);
  assert.deepEqual(
    data.jobs.map((job) => [job.platform, job.status]),
    [
      ["IOS", "succeeded"],
      ["Android", "succeeded"],
    ],
  );
  const calls = requests.slice(count);
  // Both stores push in parallel, so only the steps before them are ordered.
  assert.deepEqual(
    calls.slice(0, 7).map((r) => r.body?.command ?? r.url),
    [
      "projects get",
      "catalog save",
      "files reserve",
      "/upload",
      "files validate-screenshot",
      "files save",
      "catalog save",
    ],
  );
  assert.equal(calls[5].body.args.purpose, "apple_iap_review_screenshot");
  assert.deepEqual(
    [calls[6].body.args.dryRun, calls[6].body.confirmed],
    [false, true],
  );
  const pushes = calls.filter((r) => r.body?.command === "sync products");
  assert.deepEqual(
    pushes
      .map((r) => [
        r.body.args.platform,
        r.body.args.direction,
        r.body.args.dryRun,
        r.body.confirmed,
      ])
      .sort(),
    [
      ["Android", "push", false, true],
      ["IOS", "push", false, true],
    ],
  );
  assert.equal(calls.length, 11);
  // The project is read once, before anything is written.
  assert.equal(
    calls.filter((r) => r.body?.command === "sync status").length,
    2,
  );
});

test("catalog apply skips an unchanged screenshot and a store that is not set up", async () => {
  await saveSession(origin, tokens());
  const { createHash } = await import("node:crypto");
  catalogPlan = {
    ...freshPlan(),
    storeSetupMissing: { IOS: [], Android: ["googleServiceAccount"] },
    appleReviewScreenshot: {
      fileName: "review.png",
      sha256: createHash("sha256").update(fakePng(1)).digest("base64"),
    },
  };
  const file = await catalogFile({
    project: "p",
    apple: { reviewScreenshot: "review.png" },
    products: catalogProducts,
  });
  const count = requests.length;
  const result = await run(["catalog", "apply", "--file", file, "--yes"]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /App Review screenshot: unchanged/);
  assert.match(
    result.stdout,
    /Google Play: not pushed; the project has no Google Play service account\. Add it in the project's Settings in the IAPKit dashboard or with "openiap kit credentials google", then run catalog apply again\./,
  );
  assert.match(result.stdout, /App Store: push succeeded/);
  assert.match(result.stderr, /^STORE_SETUP_MISSING:/m);
  assert.deepEqual(
    requests.slice(count).map((r) => r.body?.command ?? r.url),
    [
      "projects get",
      "catalog save",
      "catalog save",
      "sync products",
      "sync status",
    ],
  );
});

test("catalog apply lists every problem and changes nothing", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    errors: [
      { path: "products[0].currency", message: "IOS: Use currency USD." },
      { path: "products[0].title", message: "IOS: title is too long." },
    ],
  };
  const file = await catalogFile({ project: "p", products: catalogProducts });
  const count = requests.length;
  const result = await run(["catalog", "apply", "--file", file, "--yes"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^INVALID_CATALOG: .* has 2 problems/);
  assert.match(
    result.stderr,
    /products\[0\]\.currency: IOS: Use currency USD\./,
  );
  assert.deepEqual(
    requests
      .slice(count)
      .filter((r) => r.body.command === "catalog save")
      .map((r) => r.body.args.dryRun),
    [true],
  );
});

test("catalog apply rejects unknown fields and a missing project before any request", async () => {
  await saveSession(origin, tokens());
  const count = requests.length;
  for (const [catalog, message] of [
    [{ project: "p", product: [] }, /Unknown catalog field: product/],
    [{ products: [] }, /Set "project"/],
    [
      { project: "p", apple: { screenshot: "a.png" }, products: [] },
      /reviewScreenshot/,
    ],
  ]) {
    const result = await run([
      "catalog",
      "apply",
      "--file",
      await catalogFile(catalog),
    ]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
  }
  assert.equal(requests.length, count);
});

test("catalog pull prints a catalog file for the project", async () => {
  await saveSession(origin, tokens());
  const result = await run(["catalog", "pull", "--project", "p"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    project: "p",
    products: [{ productId: "coins.100", platforms: ["IOS"] }],
  });
  // Store state is not part of the file.
  assert.match(
    result.stderr,
    /coins\.100 +IOS +Ready · App Store: waiting for review/,
  );
});

test("catalog apply reports shape mistakes with paths before any request", async () => {
  await saveSession(origin, tokens());
  const count = requests.length;
  const file = await catalogFile({
    project: "p",
    products: [
      { ...catalogProducts[0], type: "subscription", notes: "x" },
      { productId: "coins", platforms: ["ios"], priceAmountMicros: "0.99" },
    ],
  });
  const result = await run(["catalog", "apply", "--file", file]);
  assert.equal(result.status, 1);
  for (const line of [
    /products\[0\]\.type: must be one of "Subscription", "NonConsumable", "Consumable"/,
    /products\[0\]\.notes: is not a known field/,
    /products\[1\]\.type: is required/,
    /products\[1\]\.title: is required/,
    /products\[1\]\.platforms\[0\]: must be one of "IOS", "Android"/,
    /products\[1\]\.priceAmountMicros: must be a number/,
  ])
    assert.match(result.stderr, line);
  assert.equal(requests.length, count);
});

test("catalog apply previews a missing screenshot but will not apply without it", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  const file = await catalogFile({
    project: "p",
    apple: { reviewScreenshot: "./missing.png" },
    products: catalogProducts,
  });
  const preview = await run(["catalog", "apply", "--file", file]);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /\.\/missing\.png was not found/);
  // --yes would refuse it, so the preview does not offer --yes alone.
  assert.match(
    preview.stdout,
    /Nothing was changed\. Fix the App Review screenshot above, then run again with --yes\.\n$/,
  );
  assert.doesNotMatch(preview.stdout, /Run again with --yes to apply/);
  const count = requests.length;
  const applied = await run(["catalog", "apply", "--file", file, "--yes"]);
  assert.equal(applied.status, 1);
  assert.match(
    applied.stderr,
    /Nothing was changed\. \.\/missing\.png was not found/,
  );
  assert.deepEqual(
    requests
      .slice(count)
      .filter((r) => r.body.command === "catalog save")
      .map((r) => r.body.args.dryRun),
    [true],
  );
});

test("catalog apply keeps the sign-in exit code when a push is refused", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  logoutError = undefined;
  const file = await catalogFile({ project: "p", products: catalogProducts });
  syncScopeError = true;
  try {
    const result = await run(["catalog", "apply", "--file", file, "--yes"]);
    assert.equal(result.status, 4);
    assert.match(
      result.stderr,
      /^INSUFFICIENT_SCOPE: The catalog was saved, but the App Store push was refused/m,
    );
    assert.match(result.stdout, /Saved in IAPKit\./);
  } finally {
    syncScopeError = false;
  }
});

test("catalog apply reports each store push even when one cannot start", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  syncConflict = true;
  try {
    const file = await catalogFile({ project: "p", products: catalogProducts });
    const result = await run([
      "catalog",
      "apply",
      "--file",
      file,
      "--yes",
      "--json",
    ]);
    assert.equal(result.status, 1);
    const error = JSON.parse(result.stdout).error;
    assert.equal(error.code, "JOB_FAILED");
    assert.equal(error.details.applied, true);
    assert.deepEqual(
      error.details.jobs.map((job) => [job.platform, job.status]),
      [
        ["IOS", "not started"],
        ["Android", "not started"],
      ],
    );
    assert.match(
      error.details.jobs[0].error,
      /different sync is already running/,
    );
  } finally {
    syncConflict = false;
  }
});

test("--push-pending is refused outside catalog apply", async () => {
  const result = await run([
    "products",
    "list",
    "--project",
    "p",
    "--push-pending",
    "delete:IOS:gone",
  ]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--push-pending is supported by catalog apply/);
});

test("catalog apply says a push with store failures did not succeed", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    changes: freshPlan().changes.filter((change) => change.platform === "IOS"),
  };
  syncJob = {
    status: "succeeded",
    result: {
      failures: [{ productId: "pro.monthly", reason: "Rejected by store" }],
    },
  };
  try {
    const file = await catalogFile({ project: "p", products: catalogProducts });
    const result = await run(["catalog", "apply", "--file", file, "--yes"]);
    assert.equal(result.status, 1);
    assert.match(
      result.stdout,
      /App Store: push finished with 1 failure \(job job-a\)\./,
    );
    assert.match(result.stdout, /✗ pro\.monthly: Rejected by store/);
  } finally {
    syncJob = { status: "succeeded" };
  }
});

test("catalog apply pushes only the file's products unless --push-pending", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    notInCatalog: [{ productId: "draft.one", platform: "IOS" }],
    alsoPushed: [
      { productId: "draft.one", platform: "IOS", action: "create" },
      { productId: "gone", platform: "IOS", action: "delete" },
      {
        productId: "ready.one",
        platform: "IOS",
        action: "submit",
        withNewScreenshot: true,
      },
    ],
  };
  const file = await catalogFile({ project: "p", products: catalogProducts });
  const preview = await run(["catalog", "apply", "--file", file]);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(
    preview.stdout,
    /! draft\.one +IOS +not in the file, waiting in IAPKit to be created in the store; not sent unless you approve it: --push-pending create:IOS:draft\.one/,
  );
  assert.match(
    preview.stdout,
    /! gone +IOS +not in the file, removed in IAPKit earlier, waiting to be deleted from the store; not sent unless you approve it: --push-pending delete:IOS:gone/,
  );
  // Only a new screenshot would resubmit it, and this file uploads none.
  assert.doesNotMatch(preview.stdout, /ready\.one/);
  assert.match(
    preview.stdout,
    /App Store: the file's products will be pushed\./,
  );

  const scopes = async (extra) => {
    const count = requests.length;
    const result = await run([
      "catalog",
      "apply",
      "--file",
      file,
      "--yes",
      ...extra,
    ]);
    assert.equal(result.status, 0, result.stderr);
    return requests
      .slice(count)
      .filter((r) => r.body.command === "sync products")
      .map((r) => [
        r.body.args.platform,
        r.body.args.productIds,
        r.body.args.removeProductIds,
      ])
      .sort();
  };
  // By default the file's products, never a deletion.
  assert.deepEqual(await scopes([]), [
    ["Android", ["pro.monthly"], []],
    ["IOS", ["pro.monthly"], []],
  ]);
  // --push-pending adds exactly the rows it names, never a deletion it omits.
  assert.deepEqual(await scopes(["--push-pending", "create:IOS:draft.one"]), [
    ["Android", ["pro.monthly"], []],
    ["IOS", ["pro.monthly", "draft.one"], []],
  ]);
  assert.deepEqual(
    await scopes(["--push-pending", "create:IOS:draft.one,delete:IOS:gone"]),
    [
      ["Android", ["pro.monthly"], []],
      ["IOS", ["pro.monthly", "draft.one"], ["gone"]],
    ],
  );
});

test("a new screenshot lists Ready products a full push would resubmit", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    alsoPushed: [
      {
        productId: "ready.one",
        platform: "IOS",
        action: "submit",
        withNewScreenshot: true,
      },
    ],
  };
  const file = await catalogFile({
    project: "p",
    apple: { reviewScreenshot: "./review.png" },
    products: catalogProducts,
  });
  const preview = await run(["catalog", "apply", "--file", file]);
  assert.match(
    preview.stdout,
    /! ready\.one +IOS +not in the file, ready for review, waiting to be submitted to App Review; not sent unless you approve it: --push-pending submit:IOS:ready\.one/,
  );
});

test("catalog apply waits out every deduped push until one of its own starts", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    changes: freshPlan().changes.filter((change) => change.platform === "IOS"),
  };
  dedupesLeft = 2;
  const file = await catalogFile({ project: "p", products: catalogProducts });
  const count = requests.length;
  const result = await run([
    "catalog",
    "apply",
    "--file",
    file,
    "--yes",
    "--json",
  ]);
  assert.equal(result.status, 0, result.stdout);
  assert.deepEqual(
    requests
      .slice(count)
      .filter((r) => r.body.command.startsWith("sync "))
      .map((r) => [r.body.command, r.body.args.jobId]),
    [
      ["sync products", undefined],
      ["sync status", "job-running-2"],
      ["sync products", undefined],
      ["sync status", "job-running-1"],
      ["sync products", undefined],
      ["sync status", "job-a"],
    ],
  );
  assert.equal(JSON.parse(result.stdout).data.jobs[0].jobId, "job-a");
});
test("catalog save takes a catalog file and fails when nothing is saved", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  const file = await catalogFile({
    project: "p",
    apple: { reviewScreenshot: "./review.png" },
    products: catalogProducts,
  });
  const count = requests.length;
  const preview = await run(["catalog", "save", "--file", file]);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(
    preview.stderr,
    /catalog save ignores apple\.reviewScreenshot; use catalog apply to upload it\./,
  );
  const refused = await run(["catalog", "save", "--file", file, "--apply"]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /CONFIRMATION_REQUIRED/);
  const saved = await run([
    "catalog",
    "save",
    "--file",
    file,
    "--apply",
    "--yes",
  ]);
  assert.equal(saved.status, 0, saved.stderr);
  assert.deepEqual(
    requests
      .slice(count)
      .map((r) => [
        r.body.args.projectId,
        r.body.args.dryRun,
        r.body.confirmed,
        Object.keys(r.body.args).sort(),
      ]),
    [
      ["p", true, false, ["dryRun", "products", "projectId"]],
      ["p", false, true, ["dryRun", "products", "projectId"]],
    ],
  );

  catalogPlan = {
    ...freshPlan(),
    errors: [{ path: "products[0].currency", message: "Use USD." }],
  };
  const rejected = await run([
    "catalog",
    "save",
    "--file",
    file,
    "--apply",
    "--yes",
    "--json",
  ]);
  assert.equal(rejected.status, 1);
  assert.equal(JSON.parse(rejected.stdout).error.code, "INVALID_CATALOG");
});

test("a malformed apple field gets a clear error before any request", async () => {
  await saveSession(origin, tokens());
  const count = requests.length;
  for (const apple of [null, [], { reviewScreenshot: 42 }]) {
    const file = await catalogFile({
      project: "p",
      apple,
      products: catalogProducts,
    });
    const result = await run(["catalog", "apply", "--file", file]);
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /^INVALID_INPUT: apple may only contain reviewScreenshot, the screenshot's path\./,
    );
  }
  assert.equal(requests.length, count);
});

test("an uppercase .PNG screenshot uploads as image/png", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  const folder = await mkdtemp(path.join(directory, "upper-"));
  await writeFile(path.join(folder, "Review.PNG"), fakePng(2));
  const file = path.join(folder, "openiap.catalog.json");
  await writeFile(
    file,
    JSON.stringify({
      project: "p",
      apple: { reviewScreenshot: "Review.PNG" },
      products: catalogProducts,
    }),
  );
  const count = requests.length;
  const result = await run(["catalog", "apply", "--file", file, "--yes"]);
  assert.equal(result.status, 0, result.stderr);
  const save = requests
    .slice(count)
    .find((r) => r.body?.command === "files save");
  assert.equal(save.body.args.fileType, "image/png");

  // The bytes decide the type, not the name.
  await writeFile(path.join(folder, "review.jpg"), fakePng(4));
  await writeFile(
    file,
    JSON.stringify({
      project: "p",
      apple: { reviewScreenshot: "review.jpg" },
      products: catalogProducts,
    }),
  );
  const again = requests.length;
  const renamed = await run(["catalog", "apply", "--file", file, "--yes"]);
  assert.equal(renamed.status, 0, renamed.stderr);
  const calls = requests.slice(again);
  assert.equal(calls.find((r) => r.url === "/upload").contentType, "image/png");
  assert.equal(
    calls.find((r) => r.body?.command === "files save").body.args.fileType,
    "image/png",
  );
});

test("catalog apply uploads no screenshot outside the catalog's folder or that is not an image", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  const file = await catalogFile({ project: "p", products: catalogProducts });
  const folder = path.dirname(file);
  const outside = path.join(directory, "outside.png");
  await writeFile(outside, fakePng(3));
  await symlink(outside, path.join(folder, "linked.png"));
  await writeFile(path.join(folder, "text.png"), "not an image");
  for (const [reviewScreenshot, problem] of [
    [outside, /must be in the catalog file's folder/],
    ["../outside.png", /must be in the catalog file's folder/],
    ["./linked.png", /must be in the catalog file's folder/],
    ["./text.png", /is not a PNG or JPEG image/],
  ]) {
    await writeFile(
      file,
      JSON.stringify({
        project: "p",
        apple: { reviewScreenshot },
        products: catalogProducts,
      }),
    );
    const count = requests.length;
    const result = await run(["catalog", "apply", "--file", file, "--yes"]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, problem);
    assert.ok(
      requests
        .slice(count)
        .every(
          (r) => !["files reserve", "files save"].includes(r.body?.command),
        ),
    );
  }
});

test("catalog apply pushes a store that has only approved waiting rows", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    changes: freshPlan().changes.filter((c) => c.platform === "Android"),
    alsoPushed: [{ productId: "gone", platform: "IOS", action: "delete" }],
  };
  const file = await catalogFile({ project: "p", products: catalogProducts });
  const pushed = async (extra) => {
    const count = requests.length;
    await run(["catalog", "apply", "--file", file, "--yes", ...extra]);
    return requests
      .slice(count)
      .filter((r) => r.body.command === "sync products")
      .map((r) => r.body.args.platform)
      .sort();
  };
  assert.deepEqual(await pushed([]), ["Android"]);
  assert.deepEqual(await pushed(["--push-pending", "delete:IOS:gone"]), [
    "Android",
    "IOS",
  ]);
});

test("a new screenshot starts no App Store push for an Android-only file", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    changes: freshPlan().changes.filter((c) => c.platform === "Android"),
  };
  const file = await catalogFile({
    project: "p",
    apple: { reviewScreenshot: "./review.png" },
    products: [{ ...catalogProducts[0], platforms: ["Android"] }],
  });
  const count = requests.length;
  const result = await run(["catalog", "apply", "--file", file, "--yes"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(
    requests
      .slice(count)
      .filter((r) => r.body?.command === "sync products")
      .map((r) => r.body.args.platform),
    ["Android"],
  );
});

test("catalog apply keeps polling an accepted push through lost status reads", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    changes: freshPlan().changes.filter((c) => c.platform === "IOS"),
  };
  // A gateway error, an HTML page and a server error, then the real answer.
  statusFailures = [
    { status: 502, code: "BAD_GATEWAY" },
    { status: 503, html: true },
    { status: 500, code: "INTERNAL_ERROR" },
  ];
  try {
    const file = await catalogFile({ project: "p", products: catalogProducts });
    const count = requests.length;
    const result = await run([
      "catalog",
      "apply",
      "--file",
      file,
      "--yes",
      "--json",
    ]);
    assert.equal(result.status, 0, result.stdout);
    const job = JSON.parse(result.stdout).data.jobs[0];
    assert.deepEqual([job.jobId, job.status], ["job-a", "succeeded"]);
    assert.equal(
      requests.slice(count).filter((r) => r.body?.command === "sync status")
        .length,
      4,
    );
  } finally {
    statusFailures = [];
  }
});

test("catalog apply stops polling at a 4xx status read and keeps the job ID", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    changes: freshPlan().changes.filter((c) => c.platform === "IOS"),
  };
  statusFailures = [{ status: 404, code: "JOB_NOT_FOUND" }];
  try {
    const file = await catalogFile({ project: "p", products: catalogProducts });
    const count = requests.length;
    const result = await run(["catalog", "apply", "--file", file, "--yes"]);
    assert.equal(result.status, 1);
    assert.match(
      result.stdout,
      /^App Store: push status unknown \(its status could not be read\) \(job job-a\)\. Check it with: openiap kit sync status --project p --job-id job-a$/m,
    );
    assert.match(result.stdout, /^ {2}Fixture status failure$/m);
    assert.equal(
      requests.slice(count).filter((r) => r.body?.command === "sync status")
        .length,
      1,
    );
  } finally {
    statusFailures = [];
  }
});

test("catalog apply reports status reads that fail until --timeout as unknown", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    changes: freshPlan().changes.filter((c) => c.platform === "IOS"),
  };
  statusFailures = Array.from({ length: 10 }, () => ({
    status: 503,
    code: "UNAVAILABLE",
  }));
  try {
    const file = await catalogFile({ project: "p", products: catalogProducts });
    const result = await run([
      "catalog",
      "apply",
      "--file",
      file,
      "--yes",
      "--timeout",
      "1",
      "--json",
    ]);
    assert.equal(result.status, 1);
    const job = JSON.parse(result.stdout).error.details.jobs[0];
    assert.deepEqual([job.jobId, job.status], ["job-a", "unknown"]);
    assert.match(job.error, /could not be read before the deadline/);
  } finally {
    statusFailures = [];
  }
});

test("catalog apply says a push still running at --timeout is running, with how to check it", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    changes: freshPlan().changes.filter((c) => c.platform === "IOS"),
  };
  syncJob = { status: "running" };
  try {
    const file = await catalogFile({ project: "p", products: catalogProducts });
    const result = await run([
      "catalog",
      "apply",
      "--file",
      file,
      "--yes",
      "--timeout",
      "1",
    ]);
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /^Saved in IAPKit\. Pushing to App Store; waiting up to 1s\.\.\.$/m,
    );
    assert.match(
      result.stdout,
      /^App Store: still running after 1s \(job job-a\)\. Check it with: openiap kit sync status --project p --job-id job-a$/m,
    );
    assert.doesNotMatch(result.stdout, /✗/);
    assert.match(result.stderr, /^JOB_FAILED: .*still running after 1s/m);
  } finally {
    syncJob = { status: "succeeded" };
  }
});

test("catalog apply prints no wait notice in --json mode on stdout", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  const file = await catalogFile({ project: "p", products: catalogProducts });
  const result = await run([
    "catalog",
    "apply",
    "--file",
    file,
    "--yes",
    "--json",
  ]);
  assert.equal(result.status, 0, result.stdout);
  assert.ok(JSON.parse(result.stdout).ok);
  assert.match(
    result.stderr,
    /Pushing to App Store, Google Play; waiting up to 300s\.\.\./,
  );
});

test("catalog apply stops when IAPKit refuses the screenshot", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  fileSaveRefused = true;
  try {
    const file = await catalogFile({
      project: "p",
      apple: { reviewScreenshot: "./review.png" },
      products: catalogProducts,
    });
    const count = requests.length;
    const result = await run(["catalog", "apply", "--file", file, "--yes"]);
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /^UPLOAD_EXPIRED: Nothing was changed\. The App Review screenshot could not be uploaded: The upload reservation expired\. Run catalog apply --yes again\./,
    );
    assert.equal(
      requests
        .slice(count)
        .filter(
          (r) =>
            r.body?.command === "catalog save" && r.body.args.dryRun === false,
        ).length,
      0,
    );
  } finally {
    fileSaveRefused = false;
  }
});

test("catalog commands read a catalog from stdin with --file -", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  const input = JSON.stringify({ project: "p", products: catalogProducts });
  const count = requests.length;
  const result = await run(["catalog", "save", "--file", "-"], {}, [input, ""]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(
    requests.slice(count)[0].body.args.products,
    catalogProducts,
  );
});

test("--push-pending sends only the waiting rows it names, with their action", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    alsoPushed: [
      { productId: "seen", platform: "IOS", action: "delete" },
      { productId: "edited", platform: "IOS", action: "update" },
    ],
  };
  // Between the user's preview and this run, someone removes two products.
  catalogPlanOnSave = {
    ...catalogPlan,
    alsoPushed: [
      catalogPlan.alsoPushed[0],
      { productId: "edited", platform: "IOS", action: "delete" },
      { productId: "late", platform: "IOS", action: "delete" },
    ],
  };
  try {
    const file = await catalogFile({ project: "p", products: catalogProducts });
    const count = requests.length;
    const result = await run([
      "catalog",
      "apply",
      "--file",
      file,
      "--yes",
      "--push-pending",
      "delete:IOS:seen,update:IOS:edited",
    ]);
    assert.equal(result.status, 0, result.stderr);
    const ios = requests
      .slice(count)
      .find(
        (r) =>
          r.body.command === "sync products" && r.body.args.platform === "IOS",
      );
    // An approved update never becomes a deletion.
    assert.deepEqual(ios.body.args.removeProductIds, ["seen"]);
    assert.deepEqual(ios.body.args.productIds, ["pro.monthly"]);
    assert.match(
      result.stdout,
      /! late +IOS .*approve it: --push-pending delete:IOS:late/,
    );
    assert.match(
      result.stdout,
      /\? update:IOS:edited +not waiting to be pushed, so not sent/,
    );
    assert.match(result.stdout, /^Project Test app \(p\)/);
  } finally {
    catalogPlanOnSave = undefined;
  }
});

test("--push-pending refuses an entry without its action and platform", async () => {
  await saveSession(origin, tokens());
  const file = await catalogFile({ project: "p", products: catalogProducts });
  const count = requests.length;
  const result = await run([
    "catalog",
    "apply",
    "--file",
    file,
    "--push-pending",
    "gone",
  ]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /ACTION:PLATFORM:PRODUCT_ID entries.*got "gone"/);
  assert.equal(requests.length, count);
});

test("catalog apply never offers a key for an ID that could name another row, and prints no control characters", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    alsoPushed: [
      { productId: "a,delete:IOS:victim", platform: "IOS", action: "create" },
      { productId: "x\u001b[2Ky", platform: "IOS", action: "create" },
    ],
  };
  const file = await catalogFile({ project: "p", products: catalogProducts });
  const preview = await run(["catalog", "apply", "--file", file]);
  assert.equal(preview.status, 0, preview.stderr);
  assert.doesNotMatch(preview.stdout, /--push-pending create:IOS:a,/);
  assert.match(
    preview.stdout,
    /a,delete:IOS:victim .*push it from the dashboard/,
  );
  assert.doesNotMatch(preview.stdout, /\u001b/);
  assert.match(preview.stdout, /x\?\[2Ky/);
});

test("a catalog read from stdin cannot name a screenshot", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  const result = await run(["catalog", "apply", "--file", "-", "--yes"], {}, [
    JSON.stringify({
      project: "p",
      apple: { reviewScreenshot: "./review.png" },
      products: catalogProducts,
    }),
    "",
  ]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /read from stdin has no folder/);
});

test("a deduped push that outlasts --timeout reports this push as not started", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    changes: freshPlan().changes.filter((c) => c.platform === "IOS"),
  };
  dedupesLeft = 1;
  syncJob = { status: "running" };
  try {
    const file = await catalogFile({ project: "p", products: catalogProducts });
    const result = await run([
      "catalog",
      "apply",
      "--file",
      file,
      "--yes",
      "--timeout",
      "1",
      "--json",
    ]);
    assert.equal(result.status, 1);
    const job = JSON.parse(result.stdout).error.details.jobs[0];
    assert.equal(job.status, "not started");
    assert.equal(job.jobId, undefined);
    assert.match(
      job.error,
      /earlier push \(job job-running-1\) was still running at --timeout/,
    );
  } finally {
    syncJob = { status: "succeeded" };
    dedupesLeft = 0;
  }
});

test("a lost enqueue response reports the push as unknown, not as not started", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    changes: freshPlan().changes.filter((c) => c.platform === "IOS"),
  };
  syncResponseLost = true;
  try {
    const file = await catalogFile({ project: "p", products: catalogProducts });
    const result = await run([
      "catalog",
      "apply",
      "--file",
      file,
      "--yes",
      "--json",
    ]);
    assert.equal(result.status, 1);
    const job = JSON.parse(result.stdout).error.details.jobs[0];
    assert.deepEqual([job.status, job.jobId], ["unknown", undefined]);
    const text = await run(["catalog", "apply", "--file", file, "--yes"]);
    assert.match(
      text.stdout,
      /^App Store: push status unknown \(the response was lost\)\. Check for it with: openiap kit sync active --project p --platform IOS$/m,
    );
  } finally {
    syncResponseLost = false;
  }
});

test("a kit request past its deadline is not sent", async () => {
  await saveSession(origin, tokens());
  const count = requests.length;
  await assert.rejects(kitClient(origin).run("whoami", {}, false, 0), {
    code: "WAIT_TIMEOUT",
  });
  assert.equal(requests.length, count);
});

test("catalog pull refuses --limit and --cursor and always reads the whole catalog", async () => {
  await saveSession(origin, tokens());
  let count = requests.length;
  for (const flags of [
    ["--limit", "5"],
    ["--cursor=abc"],
    ["--limit", "not-a-number"],
  ]) {
    const result = await run(["catalog", "pull", "--project", "p", ...flags]);
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /^INVALID_INPUT: --limit and --cursor are not supported by catalog pull; it always prints the whole catalog\.$/m,
    );
    assert.equal(result.stdout, "");
  }
  assert.equal(requests.length, count);

  count = requests.length;
  const result = await run(["catalog", "pull", "--project", "p", "--json"]);
  assert.equal(result.status, 0, result.stderr);
  // --json is not a catalog file, so it carries the store status too.
  assert.deepEqual(JSON.parse(result.stdout).data.status, [
    {
      productId: "coins.100",
      platform: "IOS",
      state: "Ready",
      storeStatus: "WAITING_FOR_REVIEW",
    },
  ]);
  assert.deepEqual(Object.keys(requests.at(-1).body.args), ["projectId"]);
});

test("an approved deletion reads as a deletion before and after it is pushed", async () => {
  await saveSession(origin, tokens());
  catalogPlan = {
    ...freshPlan(),
    alsoPushed: [
      { productId: "pro.yearly", platform: "IOS", action: "delete" },
      { productId: "draft.one", platform: "IOS", action: "create" },
      { productId: "old.coins", platform: "Android", action: "delete" },
    ],
  };
  const file = await catalogFile({ project: "p", products: catalogProducts });
  // Platforms and actions are read in any case.
  const approve = [
    "--push-pending",
    "DELETE:ios:pro.yearly,delete:ANDROID:old.coins",
  ];
  const preview = await run(["catalog", "apply", "--file", file, ...approve]);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(
    preview.stdout,
    /^ {2}- pro\.yearly +IOS +will be DELETED from the App Store \(--push-pending\)$/m,
  );
  assert.match(
    preview.stdout,
    /^ {2}- old\.coins +Android +will be DELETED from Google Play \(--push-pending\)$/m,
  );
  // The waiting row it does not name is still marked as waiting.
  assert.match(
    preview.stdout,
    /^ {2}! draft\.one +IOS +not in the file, .*--push-pending create:IOS:draft\.one$/m,
  );
  assert.match(
    preview.stdout,
    /^App Store: the file's products will be pushed, and 1 product will be deleted: pro\.yearly\.$/m,
  );
  assert.match(
    preview.stdout,
    /^Google Play: the file's products will be pushed, and 1 product will be deleted: old\.coins\.$/m,
  );

  const applied = await run([
    "catalog",
    "apply",
    "--file",
    file,
    "--yes",
    ...approve,
  ]);
  assert.equal(applied.status, 0, applied.stderr);
  assert.match(
    applied.stdout,
    /^ {2}- pro\.yearly +IOS +deleted from the App Store \(--push-pending\)$/m,
  );
  assert.match(
    applied.stdout,
    /^ {2}- old\.coins +Android +deleted from Google Play \(--push-pending\)$/m,
  );
});

test("catalog apply names the missing catalog file and how to make one", async () => {
  await saveSession(origin, tokens());
  const folder = await mkdtemp(path.join(directory, "empty-"));
  const count = requests.length;
  const missing = await run(["catalog", "apply"], {}, undefined, folder);
  assert.equal(missing.status, 1);
  assert.equal(
    missing.stderr,
    'ENOENT: openiap.catalog.json was not found. Write one with "openiap kit catalog prompt", start from "openiap kit catalog pull --project ID > openiap.catalog.json", or pass --file.\n',
  );
  const named = path.join(folder, "other.json");
  const given = await run(["catalog", "apply", "--file", named]);
  assert.equal(given.status, 1);
  assert.match(
    given.stderr,
    new RegExp(
      `^ENOENT: ${named.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} was not found\\.`,
    ),
  );
  assert.equal(requests.length, count);
});

test("catalog apply changes nothing when the screenshot upload fails", async () => {
  await saveSession(origin, tokens());
  catalogPlan = freshPlan();
  uploadFails = true;
  try {
    const file = await catalogFile({
      project: "p",
      apple: { reviewScreenshot: "./review.png" },
      products: catalogProducts,
    });
    const count = requests.length;
    const result = await run(["catalog", "apply", "--file", file, "--yes"]);
    assert.equal(result.status, 1);
    assert.equal(
      result.stderr,
      "UPLOAD_FAILED: Nothing was changed. The App Review screenshot could not be uploaded: the storage upload failed. Run catalog apply --yes again.\n",
    );
    assert.ok(
      requests
        .slice(count)
        .every(
          (r) =>
            !["files save", "sync products"].includes(r.body?.command) &&
            r.body?.args?.dryRun !== false,
        ),
    );
  } finally {
    uploadFails = false;
  }
});

test("catalog messages name stdin and keep the JSON error position", async () => {
  const result = await run(["catalog", "apply", "--file", "-"], {}, [
    '{"project": "p",',
    "",
  ]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^INVALID_INPUT: stdin is not valid JSON: .+/);
  assert.doesNotMatch(result.stderr, /^INVALID_INPUT: - /);
});

test("catalog commands have their own help", async () => {
  const apply = await run(["catalog", "apply", "--help"]);
  assert.equal(apply.status, 0);
  for (const line of [
    /default openiap\.catalog\.json\), or - for stdin/,
    /--yes +upload the screenshot, save and push/,
    /--timeout SECONDS +how long to wait for the store pushes \(default 300\)/,
    /--push-pending ACTION:PLATFORM:PRODUCT_ID,\.\.\./,
    /--json/,
  ])
    assert.match(apply.stdout, line);
  for (const command of ["prompt", "pull", "save", "apply"]) {
    const help = await run(["catalog", command, "--help"]);
    assert.doesNotMatch(help.stdout, /"type"|sync; local|JSON body/);
    assert.ok(help.stdout.split("\n").every((line) => line.length <= 90));
  }
  // The catalog commands are listed together.
  const top = await run(["--help"]);
  const listed = top.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^catalog /.test(line) || line === "payloads get");
  assert.deepEqual(listed.slice(0, 4).sort(), [
    "catalog apply",
    "catalog prompt",
    "catalog pull",
    "catalog save",
  ]);
  assert.equal(listed[4], "payloads get");
});
