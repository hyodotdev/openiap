import { readFile, open, unlink } from "node:fs/promises";
import path from "node:path";
import { hostname } from "node:os";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { kitClient, KitError } from "./client.mjs";
import { normalizeOrigin, saveSession, removeSession } from "./session.mjs";
import { localCommands } from "./local-commands.mjs";
import { uploadFile } from "./upload.mjs";
import { commandSchema, schemaErrors } from "./schema.mjs";
import { requiresConfirmation } from "./effects.mjs";
import { redactStoreEvidence } from "./output.mjs";
import {
  SETUP_FRAMEWORKS,
  renderSetupGuide,
  simulatePurchaseSteps,
} from "./guides.mjs";
import { readLocalFile, readStdin } from "./files.mjs";
import { waitForSyncJob } from "./sync.mjs";
import {
  applyCatalog,
  catalogPrompt,
  readCatalog,
  renderCatalogApply,
  printable,
  renderCatalogErrors,
  renderCatalogStatus,
} from "./catalog.mjs";

const operations = [
  ...JSON.parse(
    await readFile(new URL("./operations.json", import.meta.url), "utf8"),
  ),
  ...localCommands,
];
const hidden = new Set([
  "apiKey",
  "sourceAuth",
  "requestIp",
  "correlationId",
  "now",
]);
const aliases = {
  project: "projectId",
  org: "organizationId",
  key: "keyId",
  "expires-in-days": "expiresInDays",
};
const special = new Set([
  "json",
  "yes",
  "apply",
  "dry-run",
  "wait",
  "no-browser",
  "help",
]);
const values = new Set([
  "base-url",
  "file",
  "limit",
  "cursor",
  "timeout",
  "credential-file",
  "path",
  "output",
  "push-pending",
]);
const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const camel = (name) => name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

function parse(argv, operation) {
  const args = {};
  const options = {};
  const fields = operation?.args.value ?? {};
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (!argument.startsWith("--"))
      throw new KitError(
        "INVALID_INPUT",
        "Unexpected positional argument. Use named options or --file.",
      );
    const [flag, inline] = argument.slice(2).split(/=(.*)/s);
    if (special.has(flag)) {
      if (inline !== undefined)
        throw new KitError("INVALID_INPUT", `--${flag} does not take a value.`);
      options[camel(flag)] = true;
      continue;
    }
    const key = Object.hasOwn(aliases, flag) ? aliases[flag] : camel(flag);
    const field = Object.hasOwn(fields, key) ? fields[key] : undefined;
    if (
      !field &&
      !values.has(flag) &&
      !["project", "org", "name", "scope"].includes(flag) &&
      !(flag === "store" && operation?.command === "sync products")
    )
      throw new KitError("INVALID_INPUT", `Unknown option: --${flag}`);
    if (hidden.has(key))
      throw new KitError(
        "INVALID_INPUT",
        `${key} is supplied by your login session.`,
      );
    const value = inline ?? argv[++index];
    if (value === undefined || value.startsWith("--"))
      throw new KitError("INVALID_INPUT", `--${flag} requires a value.`);
    if (values.has(flag) && !field) options[camel(flag)] = value;
    else if (flag === "store" && operation?.command === "sync products")
      args.platform =
        value === "apple" ? "IOS" : value === "google" ? "Android" : value;
    else args[key] = convert(value, field?.fieldType);
  }
  return { args, options };
}

function convert(value, type) {
  if (
    !type ||
    (["string", "id", "literal"].includes(type.type) &&
      typeof type.value !== "boolean" &&
      typeof type.value !== "number")
  )
    return value;
  if (
    type.type === "union" &&
    type.value.every(
      (v) =>
        ["string", "id"].includes(v.type) ||
        (v.type === "literal" && typeof v.value === "string"),
    )
  )
    return value;
  if (
    type.type === "union" &&
    type.value.some((entry) => entry.type === "string")
  ) {
    return value === "null" && type.value.some((entry) => entry.type === "null")
      ? null
      : value;
  }
  try {
    return JSON.parse(value);
  } catch {
    if (
      type.type === "union" &&
      type.value.some(
        (entry) =>
          entry.type === "string" ||
          (entry.type === "literal" && entry.value === value),
      )
    )
      return value;
    throw new KitError(
      "INVALID_INPUT",
      "Use a JSON value for numbers, booleans, arrays and objects.",
    );
  }
}

// The catalog commands read and write a catalog file rather than one JSON
// body, so their help says what each does instead of listing schema fields.
const CATALOG_HELP = {
  "catalog prompt": `openiap kit catalog prompt

Prints a prompt to paste into an AI chat, which then writes openiap.catalog.json
from a description of your products.

Options:
  --json             print the prompt as JSON
`,
  "catalog pull": `openiap kit catalog pull --project ID > openiap.catalog.json

Prints the project's products as a catalog file to start from. Each product's
store status, as of the last sync, goes to stderr so the file stays clean.

Options:
  --project ID       the IAPKit project (required)
  --json             print {"ok": true, "data": ...}; data.status holds the store status
`,
  "catalog save": `openiap kit catalog save --file openiap.catalog.json [--apply --yes]

Checks a catalog file and, with --apply --yes, saves its products in IAPKit only:
it uploads no App Review screenshot and pushes nothing to the stores. Use
catalog apply for that.

Options:
  --file PATH        the catalog file, or - for stdin
  --project ID       overrides the file's "project"
  --apply            save the products; without it this is a dry run
  --yes              confirms --apply
  --json             print the plan as JSON
`,
  "catalog apply": `openiap kit catalog apply [--file PATH] [--yes]

Shows what a catalog file would change in IAPKit, the App Store and Google Play.
With --yes it uploads the App Review screenshot, saves the products and pushes
them to the stores.

Options:
  --file PATH        the catalog file (default openiap.catalog.json), or - for stdin
  --project ID       overrides the file's "project"
  --yes              upload the screenshot, save and push; without it nothing changes
  --timeout SECONDS  how long to wait for the store pushes (default 300)
  --push-pending ACTION:PLATFORM:PRODUCT_ID,...
                     also send these rows waiting in IAPKit outside the file, as
                     the preview prints them, e.g. delete:IOS:pro.yearly
  --json             print the plan and result as JSON
`,
};

export function kitHelp(operation) {
  if (operation && Object.hasOwn(CATALOG_HELP, operation.command))
    return `${CATALOG_HELP[operation.command]}  --base-url URL     use another IAPKit server\n`;
  if (operation) {
    return `openiap kit ${operation.command} [options]\n\n${operation.effect}; ${operation.kind}\n${Object.entries(
      operation.args.value,
    )
      .filter(([name]) => !hidden.has(name))
      .map(
        ([name, field]) =>
          `  --${kebab(name)}${field.optional ? "" : " (required)"}  ${JSON.stringify(field.fieldType)}`,
      )
      .join(
        "\n",
      )}\n\nUse --project for projectId, --org for organizationId, --file for a JSON body.\nOptions: ${commandSchema(operation).options.join(" ")}\n--json returns JSON; --yes confirms destructive actions, publishing and commands that return secrets.\n`;
  }
  // Commands sharing a first word stay together, in first-seen order.
  const groups = [...new Set(operations.map((op) => op.command.split(" ")[0]))];
  const commands = groups.flatMap((group) =>
    operations.filter((op) => op.command.split(" ")[0] === group),
  );
  return `openiap kit login [--no-browser] [--scope read|write|admin]\nopeniap kit logout\nopeniap kit schema [command] --json\n\n${commands.map((op) => `  ${op.command}`).join("\n")}\n\nAll commands accept --base-url and --json. Use --help on a command.\nIAPKIT_TOKEN supplies an automation token. Credentials are stored per origin.\n`;
}

async function readInput(file) {
  const text =
    file === "-"
      ? await readStdin(512 * 1024)
      : (await readLocalFile(file, 512 * 1024)).toString("utf8");
  if (Buffer.byteLength(text) > 512 * 1024)
    throw new KitError(
      "INPUT_TOO_LARGE",
      "JSON input must be at most 512 KiB.",
    );
  let input;
  try {
    input = JSON.parse(text);
  } catch {
    throw new KitError("INVALID_INPUT", "--file must contain a JSON object.");
  }
  if (!input || Array.isArray(input) || typeof input !== "object")
    throw new KitError("INVALID_INPUT", "--file must contain a JSON object.");
  return input;
}

// `catalog save` takes the file `catalog pull` writes; the screenshot and store
// pushes belong to `catalog apply`.
async function catalogBody(file) {
  const { project, apple, products } = await readCatalog(file);
  if (apple?.reviewScreenshot !== undefined)
    process.stderr.write(
      "catalog save ignores apple.reviewScreenshot; use catalog apply to upload it.\n",
    );
  return { ...(project ? { projectId: project } : {}), products };
}

function openBrowser(url) {
  // The URL comes from the server; only a web page may reach the OS opener.
  if (!/^https?:\/\//i.test(url)) return;
  const command =
    process.platform === "darwin"
      ? "open"
      : process.platform === "win32"
        ? "rundll32"
        : "xdg-open";
  const args =
    process.platform === "win32" ? ["url.dll,FileProtocolHandler", url] : [url];
  const child = spawn(command, args, { stdio: "ignore", detached: true });
  child.on("error", () => {});
  child.unref();
}

const DEVICE_CODE_LIFETIME_MS = 10 * 60_000;

async function login(client, origin, args, options) {
  const device = await client.request("/auth/device", {
    name: args.name ?? hostname(),
    scope: args.scope ?? "admin",
  });
  process.stderr.write(
    `Open ${device.verificationUrl}\nConfirm this code: ${device.userCode}\nWaiting for approval…\n`,
  );
  if (!options.noBrowser) openBrowser(device.verificationUrl);
  let interval = device.interval * 1000;
  // `expiresAt` is server time. A lifetime the server never issues means this
  // clock is off, so poll until the server itself reports the code expired.
  const lifetime = device.expiresAt - Date.now();
  const expiresAt =
    lifetime > 0 && lifetime <= DEVICE_CODE_LIFETIME_MS
      ? device.expiresAt
      : Date.now() + DEVICE_CODE_LIFETIME_MS;
  while (Date.now() < expiresAt) {
    const remaining = expiresAt - Date.now();
    await delay(Math.min(interval, remaining));
    if (interval >= remaining || Date.now() >= expiresAt) break;
    try {
      const tokens = await client.request("/auth/token", {
        deviceCode: device.deviceCode,
      });
      await saveSession(origin, tokens);
      return { loggedIn: true, origin };
    } catch (error) {
      if (error.code === "AUTHORIZATION_PENDING") continue;
      if (error.code === "RATE_LIMITED") {
        interval += 5000;
        continue;
      }
      if (
        error.code === "NETWORK_ERROR" ||
        (error.status >= 500 && error.status < 600)
      ) {
        interval = Math.min(Math.max(interval * 2, 1000), 30_000);
        continue;
      }
      throw error;
    }
  }
  throw new KitError(
    "EXPIRED_TOKEN",
    "Login code expired. Run openiap kit login again.",
  );
}

function validate(operation, args) {
  const schema = commandSchema(operation).inputSchema;
  for (const name of schema.required) {
    if (args[name] === undefined)
      throw new KitError(
        "INVALID_INPUT",
        `Missing --${kebab(name)}. Use --help for the input schema.`,
      );
  }
  for (const key of Object.keys(args)) {
    if (hidden.has(key))
      throw new KitError("INVALID_INPUT", `Reserved input field: ${key}`);
    const field = Object.hasOwn(schema.properties, key)
      ? schema.properties[key]
      : undefined;
    if (!field)
      throw new KitError("INVALID_INPUT", `Unknown input field: ${key}`);
    if (schemaErrors(args[key], field, key).length) {
      const expected = field.anyOf?.every((option) =>
        Object.hasOwn(option, "const"),
      )
        ? field.anyOf.map((option) => JSON.stringify(option.const)).join(" | ")
        : (field.type ?? "a value matching the input schema");
      throw new KitError(
        "INVALID_INPUT",
        `Invalid --${kebab(key)}. Expected ${expected}. Use --help for the input schema.`,
      );
    }
  }
}

export async function runKit(argv) {
  const json = argv.includes("--json");
  let output;
  let outputPath;
  let outputWritten = false;
  try {
    const words = argv.slice(
      0,
      argv.findIndex((arg) => arg.startsWith("--")) < 0
        ? argv.length
        : argv.findIndex((arg) => arg.startsWith("--")),
    );
    const command = words.join(" ");
    const operation = operations.find((entry) => entry.command === command);
    if (!argv.length || argv.includes("--help")) {
      process.stdout.write(kitHelp(operation));
      return;
    }
    if (words[0] === "schema") {
      const name = words.slice(1).join(" ");
      const schema = name
        ? operations.find((entry) => entry.command === name)
        : operations;
      if (!schema)
        throw new KitError("UNKNOWN_COMMAND", "Unknown command schema.");
      parse(argv.slice(words.length));
      process.stdout.write(
        `${JSON.stringify({ ok: true, data: Array.isArray(schema) ? schema.map(commandSchema) : commandSchema(schema) }, null, 2)}\n`,
      );
      return;
    }
    if (!["login", "logout"].includes(command) && !operation)
      throw new KitError(
        "UNKNOWN_COMMAND",
        "Use openiap kit --help to find a command.",
      );
    // Its output is a catalog file, which a single page would cut short.
    const pullPaging = new KitError(
      "INVALID_INPUT",
      "--limit and --cursor are not supported by catalog pull; it always prints the whole catalog.",
    );
    if (
      command === "catalog pull" &&
      argv.some((arg) => /^--(limit|cursor)(=|$)/.test(arg))
    )
      throw pullPaging;
    const { args: flags, options } = parse(argv.slice(words.length), operation);
    // Catalog commands read a catalog file; elsewhere --file is the JSON body.
    let args = {
      ...(options.file && command === "catalog save"
        ? await catalogBody(options.file)
        : options.file && command !== "catalog apply"
          ? await readInput(options.file)
          : {}),
      ...flags,
    };
    if (
      command === "catalog pull" &&
      (args.limit !== undefined || args.cursor !== undefined)
    )
      throw pullPaging;
    if (options.pushPending && command !== "catalog apply")
      throw new KitError(
        "INVALID_INPUT",
        "--push-pending is supported by catalog apply.",
      );
    if (options.wait && command !== "sync products")
      throw new KitError(
        "INVALID_INPUT",
        "--wait is supported by sync products.",
      );
    const previews = operation?.effect === "sync" && operation.kind !== "local";
    if ((options.apply || options.dryRun) && !previews)
      throw new KitError(
        "INVALID_INPUT",
        "--apply and --dry-run are supported by sync products and catalog save.",
      );
    const timeout = Number(options.timeout ?? 120);
    if (!Number.isFinite(timeout) || timeout <= 0)
      throw new KitError(
        "INVALID_INPUT",
        "--timeout must be a positive number of seconds.",
      );
    if (options.output) {
      outputPath = options.output;
      output = await open(outputPath, "wx", 0o600);
    }
    const origin = normalizeOrigin(
      options.baseUrl ?? process.env.IAPKIT_BASE_URL,
    );
    const client = kitClient(origin);
    let data;
    if (command === "login") data = await login(client, origin, args, options);
    else if (command === "logout") {
      if (process.env.IAPKIT_TOKEN && !options.yes)
        throw new KitError(
          "CONFIRMATION_REQUIRED",
          "IAPKIT_TOKEN is set. Pass --yes to revoke that automation token; the saved browser login will remain.",
        );
      try {
        await client.run("logout", {}, options.yes === true);
      } finally {
        if (!process.env.IAPKIT_TOKEN) await removeSession(origin);
      }
      data = { loggedOut: true, origin };
    } else {
      if (command === "credentials apple" && options.credentialFile) {
        args.content = (
          await readLocalFile(options.credentialFile, 10 * 1024)
        ).toString("utf8");
        args.fileName = path.basename(options.credentialFile);
        args.fileType = "application/x-pem-file";
      }
      if ("paginationOpts" in operation.args.value) {
        args.paginationOpts ??= {
          numItems: Number(options.limit ?? 25),
          cursor: options.cursor ?? null,
        };
      }
      if (previews) {
        args.dryRun = !options.apply;
        if (options.apply && options.dryRun)
          throw new KitError("INVALID_INPUT", "Choose --apply or --dry-run.");
      }
      if (operation.kind === "local") {
        validate(operation, args);
        data = await runLocal(command, client, origin, args, options);
      } else if (command === "projects list" && !args.organizationId) {
        validate(operation, {
          ...args,
          organizationId: "all-accessible-organizations",
        });
        const orgs = await client.run("orgs list");
        data = (
          await Promise.all(
            orgs.map((org) => client.run(command, { organizationId: org._id })),
          )
        ).flat();
      } else {
        validate(operation, args);
        if (
          (requiresConfirmation(operation, args) || options.apply) &&
          !options.yes
        )
          throw new KitError(
            "CONFIRMATION_REQUIRED",
            "Pass --yes to apply this command.",
          );
        data = await client.run(command, args, options.yes === true);
      }
      if (command === "catalog save" && data.errors?.length)
        throw new KitError(
          "INVALID_CATALOG",
          `The catalog has ${data.errors.length} problem${data.errors.length === 1 ? "" : "s"}; nothing was saved.`,
          { details: { errors: data.errors } },
        );
      if (command === "catalog save" && args.dryRun === false && !data.applied)
        throw new KitError("NOT_APPLIED", "The catalog was not saved.");
      if (command === "catalog pull") {
        process.stderr.write(renderCatalogStatus(data.status));
        // The file holds products only; --json output is not a file, so CI
        // reading it gets the store status too.
        data = {
          project: args.projectId,
          products: data.products,
          ...(json && !output ? { status: data.status ?? [] } : {}),
        };
      }
      if (data?.success === false)
        throw new KitError(
          data.code ?? "OPERATION_FAILED",
          data.message ?? "The operation did not succeed.",
        );
      if (options.wait) {
        const id = data.jobId ?? data._id;
        if (!id)
          throw new KitError(
            "INVALID_RESPONSE",
            "The sync response did not contain a job ID.",
          );
        data = await waitForSyncJob(
          client,
          args.projectId,
          id,
          Date.now() + timeout * 1000,
        );
        const failuresCount = Math.max(
          data.progress?.failuresCount ?? 0,
          data.result?.failures?.length ?? 0,
        );
        if (
          data.status !== "succeeded" ||
          failuresCount > 0 ||
          data.result?.failuresTruncated === true
        )
          throw new KitError("JOB_FAILED", `Sync job ${id} has failures.`, {
            jobId: id,
            details: {
              status: data.status,
              failuresCount,
              ...data.result,
              ...(data.error ? { error: data.error } : {}),
            },
          });
      }
    }
    data = redactStoreEvidence(command, data, options.yes === true);
    if (output) {
      const bytes =
        command === "credentials download"
          ? Buffer.from(data.base64, "base64")
          : `${JSON.stringify(data, null, 2)}\n`;
      try {
        await output.writeFile(bytes);
        outputWritten = true;
        data = { saved: true, path: path.resolve(outputPath) };
      } catch {
        process.stderr.write(
          "The output file could not be written. Returning the result on stdout so a one-time secret is not lost.\n",
        );
      }
    }
    const text =
      json || output
        ? undefined
        : command === "catalog prompt"
          ? data.prompt
          : command === "catalog apply"
            ? renderCatalogApply(data)
            : undefined;
    process.stdout.write(
      text ?? `${JSON.stringify(json ? { ok: true, data } : data, null, 2)}\n`,
    );
  } catch (error) {
    const code = error.code ?? "CLI_ERROR";
    // Raw file system errors name no file; a KitError already says which.
    const message =
      ["ENOENT", "EACCES"].includes(code) && !(error instanceof KitError)
        ? "The input or credential file could not be read."
        : error.message;
    const result = {
      ok: false,
      error: {
        code,
        message,
        ...(error.jobId ? { jobId: error.jobId } : {}),
        ...(error.details ? { details: error.details } : {}),
      },
    };
    if (json) process.stdout.write(`${JSON.stringify(result)}\n`);
    else {
      if (error.summary) process.stdout.write(error.summary);
      process.stderr.write(printable(`${code}: ${message}\n`));
      if (Array.isArray(error.details?.errors) && !error.summary)
        process.stderr.write(`${renderCatalogErrors(error.details.errors)}\n`);
    }
    process.exitCode = [
      "UNAUTHENTICATED",
      "SESSION_EXPIRED",
      "INVALID_SESSION",
    ].includes(code)
      ? 3
      : [
            "INSUFFICIENT_SCOPE",
            "INSUFFICIENT_PERMISSIONS",
            "NOT_ORGANIZATION_MEMBER",
            "NOT_AUTHORIZED",
          ].includes(code)
        ? 4
        : 1;
  } finally {
    await output?.close();
    if (output && !outputWritten) await unlink(outputPath).catch(() => {});
  }
}

async function runLocal(command, client, origin, args, options) {
  if (command === "health") return client.health();
  if (command === "catalog prompt") return catalogPrompt();
  if (command === "catalog apply") return applyCatalog(client, args, options);
  if (command === "setup") {
    if (!SETUP_FRAMEWORKS.includes(args.framework))
      throw new KitError(
        "INVALID_INPUT",
        `framework must be ${SETUP_FRAMEWORKS.join(", ")}.`,
      );
    return {
      ...renderSetupGuide(
        args.framework,
        "<IAPKIT_PUBLISHABLE_KEY>",
        args.productId ?? "com.example.premium_monthly",
      ),
      note: "Insert a publishable openiap-kit_pk_ key. Never put a secret key or CLI token in an app.",
    };
  }
  if (command === "files upload" || command === "credentials google") {
    return uploadFile(
      client,
      args,
      args.path ??
        args.credentialFile ??
        options.path ??
        options.credentialFile,
      command === "credentials google"
        ? "android_service_account"
        : args.purpose,
    );
  }
  if (command === "troubleshoot") {
    const session = await client.run("whoami");
    const setup = await client.run("setup status", {
      projectId: args.projectId,
    });
    return { session, setup };
  }
  if (command === "inspect") {
    const [metrics, products, webhooks] = await Promise.all([
      client.run("analytics metrics", { projectId: args.projectId }),
      client.run("products list", { projectId: args.projectId, limit: 25 }),
      client.run("webhooks endpoints", { projectId: args.projectId }),
    ]);
    return { metrics, products, webhooks };
  }
  if (command === "simulate purchase") {
    if (args.platform !== "IOS" && args.platform !== "Android")
      throw new KitError("INVALID_INPUT", "platform must be IOS or Android.");
    return { steps: simulatePurchaseSteps(args) };
  }
  if (args.platform === "IOS")
    return {
      instructions:
        "Use App Store Connect → App Store Server Notifications → Send Test Notification. Apple notifications require a real signed sandbox payload.",
    };
  if (args.platform !== "Android")
    throw new KitError("INVALID_INPUT", "platform must be IOS or Android.");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname))
    throw new KitError(
      "LOCAL_ONLY",
      "Synthetic Google webhooks are only sent to a local development instance.",
    );
  const endpoints = await client.run("webhooks endpoints", {
    projectId: args.projectId,
  });
  if (!endpoints?.unified)
    throw new KitError(
      "NOT_CONFIGURED",
      "Configure an active publishable key for this project.",
    );
  const payload = {
    message: {
      data: Buffer.from(
        JSON.stringify({
          version: "1.0",
          packageName: "com.example.app",
          eventTimeMillis: Date.now(),
          testNotification: { version: "1.0" },
        }),
      ).toString("base64"),
      messageId: `test-${Date.now()}`,
      publishTime: new Date().toISOString(),
    },
    subscription: "projects/local/subscriptions/openiap-test",
  };
  const response = await fetch(new URL(endpoints.unified, origin), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok)
    throw new KitError(
      "SIMULATION_FAILED",
      `Local webhook returned HTTP ${response.status}. Check KIT_ALLOW_UNAUTHENTICATED_PUBSUB.`,
    );
  return { sent: true, status: response.status };
}
