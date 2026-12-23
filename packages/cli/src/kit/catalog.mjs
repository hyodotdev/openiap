import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { KitError } from "./client.mjs";
import { readLocalFile, readStdin } from "./files.mjs";
import { JPEG_SIGNATURE, PNG_SIGNATURE, uploadFile } from "./upload.mjs";
import { waitForSyncJob } from "./sync.mjs";
import { commandSchema, schemaErrors } from "./schema.mjs";

export const DEFAULT_CATALOG_FILE = "openiap.catalog.json";
const PLATFORMS = ["IOS", "Android"];
const STORE = { IOS: "App Store", Android: "Google Play" };
// What each missing store setup field is, in the words the dashboard uses.
const SETUP_FIELDS = {
  iosBundleId: "bundle ID",
  iosAppAppleId: "App Store Connect app ID (Apple ID)",
  iosAscKeyId: "App Store Connect API key ID",
  appStoreConnectApiKey: "App Store Connect API private key (.p8)",
  androidPackageName: "package name",
  googleServiceAccount: "Google Play service account",
};
// The CLI command that sets each field; the dashboard's project Settings sets all.
const SETUP_COMMANDS = {
  iosBundleId: "openiap kit credentials configure",
  iosAppAppleId: "openiap kit credentials configure",
  iosAscKeyId: "openiap kit credentials configure",
  appStoreConnectApiKey: "openiap kit credentials apple",
  androidPackageName: "openiap kit credentials configure",
  googleServiceAccount: "openiap kit credentials google",
};
// Stdin is named in messages; "-" is only how it is asked for.
const shown = (file) => (file === "-" ? "stdin" : file);
// Exit codes 3 and 4 tell scripts to sign in again or ask for access.
const AUTH_ERRORS = [
  "UNAUTHENTICATED",
  "SESSION_EXPIRED",
  "INVALID_SESSION",
  "INSUFFICIENT_SCOPE",
  "INSUFFICIENT_PERMISSIONS",
  "NOT_ORGANIZATION_MEMBER",
  "NOT_AUTHORIZED",
];

export async function catalogPrompt() {
  return {
    prompt: await readFile(
      new URL("./catalog-prompt.md", import.meta.url),
      "utf8",
    ),
  };
}

export async function readCatalog(file) {
  let text;
  try {
    text =
      file === "-"
        ? await readStdin(512 * 1024)
        : (await readLocalFile(file, 512 * 1024)).toString("utf8");
  } catch (error) {
    if (error.code === "ENOENT")
      throw new KitError("ENOENT", `${file} was not found.`);
    throw error;
  }
  let catalog;
  try {
    catalog = JSON.parse(text);
  } catch (error) {
    throw new KitError(
      "INVALID_INPUT",
      `${shown(file)} is not valid JSON: ${error.message}`,
    );
  }
  const unknown = Object.keys(catalog ?? {}).filter(
    (key) => !["project", "apple", "products"].includes(key),
  );
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog))
    throw new KitError(
      "INVALID_INPUT",
      `${shown(file)} must contain a JSON object.`,
    );
  if (unknown.length)
    throw new KitError(
      "INVALID_INPUT",
      `Unknown catalog field: ${unknown.join(", ")}. Use project, apple and products.`,
    );
  // Shape mistakes get paths here; the server reports the rest the same way.
  const save = JSON.parse(
    await readFile(new URL("./operations.json", import.meta.url), "utf8"),
  ).find((operation) => operation.command === "catalog save");
  const errors = schemaErrors(
    catalog.products,
    commandSchema(save).inputSchema.properties.products,
    "products",
  );
  if (errors.length) throw invalidCatalog(file, errors);
  if (
    catalog.apple !== undefined &&
    (catalog.apple === null ||
      typeof catalog.apple !== "object" ||
      Array.isArray(catalog.apple) ||
      Object.keys(catalog.apple).some((key) => key !== "reviewScreenshot") ||
      (catalog.apple.reviewScreenshot !== undefined &&
        typeof catalog.apple.reviewScreenshot !== "string"))
  )
    throw new KitError(
      "INVALID_INPUT",
      "apple may only contain reviewScreenshot, the screenshot's path.",
    );
  return catalog;
}

/** Plans a catalog file, then with --yes saves it and pushes to the stores. */
export async function applyCatalog(client, args, options) {
  const file = options.file ?? DEFAULT_CATALOG_FILE;
  let catalog;
  try {
    catalog = await readCatalog(file);
  } catch (error) {
    if (error.code !== "ENOENT" || !(error instanceof KitError)) throw error;
    throw new KitError(
      "ENOENT",
      options.file === undefined
        ? `${file} was not found. Write one with "openiap kit catalog prompt", start from "openiap kit catalog pull --project ID > ${file}", or pass --file.`
        : `${file} was not found. Check the path given to --file.`,
    );
  }
  const projectId = args.projectId ?? catalog.project;
  if (typeof projectId !== "string" || !projectId)
    throw new KitError(
      "INVALID_INPUT",
      `Set "project" in ${shown(file)} or pass --project.`,
    );
  const approvals = pendingApprovals(options.pushPending);
  const run = (confirmed, dryRun) =>
    client.run(
      "catalog save",
      { projectId, products: catalog.products, dryRun },
      confirmed,
    );

  // The file names the project, so the preview shows which one it is.
  const project = await client.run("projects get", { projectId });
  if (!project)
    throw new KitError(
      "PROJECT_NOT_FOUND",
      `Project ${projectId} was not found or you are not a member.`,
    );
  const plan = withPrices(await run(false, true), catalog);
  if (plan.errors.length) throw invalidCatalog(file, plan.errors);

  // The checked bytes are what gets uploaded; the path is not read again.
  const { content: screenshotContent, ...screenshot } = await planScreenshot(
    file,
    catalog,
    plan,
  );
  if (screenshot.action === "unreadable" && options.yes)
    throw new KitError(
      "INVALID_INPUT",
      `Nothing was changed. ${screenshot.problem}`,
    );
  const push = planPushes(plan, screenshot, catalog, approvals);
  const result = {
    file,
    projectId,
    projectName: project.name,
    plan,
    screenshot,
    push,
    pushPending: [...approvals],
    applied: false,
  };
  if (!options.yes) return result;

  // Nothing is written before the screenshot is: the products are saved after.
  if (screenshot.action === "upload") {
    const failed = (code, reason) =>
      new KitError(
        code ?? "UPLOAD_FAILED",
        `Nothing was changed. The App Review screenshot could not be uploaded: ${String(reason).replace(/\.$/, "")}. Run catalog apply --yes again.`,
      );
    let saved;
    try {
      saved = await uploadFile(
        client,
        { organizationId: project.organizationId, projectId },
        screenshot.path,
        "apple_iap_review_screenshot",
        screenshotContent,
      );
    } catch (error) {
      if (
        ["INSUFFICIENT_SCOPE", "INSUFFICIENT_PERMISSIONS"].includes(error.code)
      )
        throw new KitError(
          error.code,
          "Nothing was changed. Uploading the App Review screenshot takes an organization owner or admin with an admin login (openiap kit login). Remove apple.reviewScreenshot to save the products without it.",
        );
      // A lost answer to the step that records the file may hide a saved one.
      if (
        error.savingFile &&
        (["NETWORK_ERROR", "INVALID_RESPONSE"].includes(error.code) ||
          error.status >= 500)
      )
        throw new KitError(
          error.code,
          `The products were not saved, but the App Review screenshot may have been: ${error.message.replace(/\.$/, "")}. Run catalog apply --yes again.`,
        );
      throw failed(error.code, error.reason ?? error.message);
    }
    // IAPKit can refuse to register an upload, e.g. once its reservation expired.
    if (saved?.success === false)
      throw failed(saved.code, saved.message ?? "IAPKit did not save it");
  }
  const saved = await run(true, false);
  if (!saved.applied)
    throw new KitError(
      "INVALID_CATALOG",
      "The catalog changed on the server while it was applied. Run catalog apply again.",
      { details: { errors: saved.errors } },
    );
  const pushes = planPushes(saved, screenshot, catalog, approvals);
  // One budget for every enqueue and wait, whichever store is slower.
  const timeout = Number(options.timeout ?? 300);
  const deadline = Date.now() + timeout * 1000;
  const sending = pushes.filter(
    ({ send, missing }) => send && missing.length === 0,
  );
  // Stdout carries the result; this keeps a long wait from looking stuck.
  if (sending.length)
    process.stderr.write(
      `Saved in IAPKit. Pushing to ${sending.map(({ platform }) => STORE[platform]).join(", ")}; waiting up to ${timeout}s...\n`,
    );
  const jobs = await Promise.all(
    sending.map(({ platform, productIds, removeProductIds }) =>
      pushStore(
        client,
        { projectId, platform, productIds, removeProductIds },
        deadline,
      ).catch((error) => ({
        platform,
        ...(error.jobId ? { jobId: error.jobId } : {}),
        // Only this push's own job can still be running; a lost enqueue
        // response may have started one.
        status: !error.jobId
          ? error.ambiguous
            ? "unknown"
            : "not started"
          : error.code === "WAIT_TIMEOUT"
            ? "running"
            : "unknown",
        failures: [],
        manualActions: [],
        error: error.message,
        code: error.code,
      })),
    ),
  );
  const done = {
    ...result,
    plan: withPrices(saved, catalog),
    push: pushes,
    applied: true,
    timeout,
    jobs,
  };
  const refused = jobs.find((job) => AUTH_ERRORS.includes(job.code));
  if (refused)
    throw new KitError(
      refused.code,
      `The catalog was saved, but the ${STORE[refused.platform]} push was refused: ${refused.error}`,
      { details: done, summary: renderCatalogApply(done) },
    );
  const unclean = jobs.filter(
    (job) => job.status !== "succeeded" || job.failures.length,
  );
  if (unclean.length)
    throw new KitError(
      "JOB_FAILED",
      unclean.every((job) => job.status === "running")
        ? `The catalog was saved, but a store push was still running after ${timeout}s.`
        : "The catalog was saved, but a store push did not finish cleanly.",
      { details: done, summary: renderCatalogApply(done) },
    );
  if (pushes.some(({ send, missing }) => send && missing.length))
    throw new KitError(
      "STORE_SETUP_MISSING",
      "The catalog was saved, but a store is not set up, so it was not pushed.",
      { details: done, summary: renderCatalogApply(done) },
    );
  return done;
}

// `--push-pending delete:IOS:pro.yearly,...` names each waiting row to send,
// with its action, so a deletion is never approved by a bare flag.
const pendingKey = (row) => `${row.action}:${row.platform}:${row.productId}`;
// Store product IDs; anything else could smuggle a second entry into a key.
const NAMEABLE_ID = /^[A-Za-z0-9._-]+$/;

function pendingApprovals(value) {
  if (value === undefined) return new Set();
  // ios, android and DELETE read as IOS, Android and delete.
  const keys = String(value)
    .split(",")
    .map((key) =>
      key.trim().replace(/^([A-Za-z]+):([A-Za-z]+):/, (_, action, platform) => {
        const store = PLATFORMS.find(
          (name) => name.toLowerCase() === platform.toLowerCase(),
        );
        return `${action.toLowerCase()}:${store ?? platform}:`;
      }),
    )
    .filter(Boolean);
  const invalid = keys.find(
    (key) =>
      !/^(create|update|delete|submit):(IOS|Android):[A-Za-z0-9._-]+$/.test(
        key,
      ),
  );
  if (!keys.length || invalid)
    throw new KitError(
      "INVALID_INPUT",
      `--push-pending takes ACTION:PLATFORM:PRODUCT_ID entries separated by commas, as the preview prints them${invalid ? `; got "${invalid}"` : ""}.`,
    );
  return new Set(keys);
}

// What each store's push may send. By default the file's products and no
// deletion; --push-pending adds the waiting rows it names that this plan still
// lists. IAPKit enforces the scope when it picks rows. Every store is returned
// so the preview can list its waiting rows; `send` says whether it is pushed.
function planPushes(plan, screenshot, catalog, approvals) {
  return PLATFORMS.map((platform) => {
    const inFile = catalog.products
      .filter((product) => product.platforms.includes(platform))
      .map((product) => product.productId);
    const others = plan.alsoPushed.filter(
      (row) =>
        row.platform === platform &&
        (!row.withNewScreenshot || screenshot.action === "upload"),
    );
    const approved = others.filter((row) => approvals.has(pendingKey(row)));
    const pending =
      plan.changes.some(
        (change) => change.platform === platform && change.pendingPush,
      ) ||
      // A new screenshot resubmits the file's Ready iOS products.
      (platform === "IOS" && screenshot.action === "upload" && inFile.length);
    return {
      platform,
      send: Boolean(pending) || approved.length > 0,
      missing: plan.storeSetupMissing[platform],
      others,
      sendsOthers: approved.length > 0,
      approved: approved.map(pendingKey),
      productIds: [
        ...inFile,
        ...approved
          .filter((row) => row.action !== "delete")
          .map((row) => row.productId),
      ],
      removeProductIds: approved
        .filter((row) => row.action === "delete")
        .map((row) => row.productId),
    };
  });
}

async function pushStore(client, scope, deadline) {
  const { projectId, platform } = scope;
  const enqueue = async () => {
    const left = deadline - Date.now();
    if (left <= 0)
      throw new KitError(
        "WAIT_TIMEOUT",
        "This push did not start before --timeout.",
      );
    try {
      return await client.run(
        "sync products",
        { ...scope, direction: "push", dryRun: false },
        true,
        left,
      );
    } catch (error) {
      // A lost response may hide a job IAPKit already started.
      error.ambiguous =
        ["NETWORK_ERROR", "INVALID_RESPONSE"].includes(error.code) ||
        error.status >= 500;
      throw error;
    }
  };
  // A deduped job has this scope but may have read its rows before the save,
  // so wait for it and enqueue again until a job of our own starts. Its ID is
  // never reported as this push's.
  let { jobId, deduped } = await enqueue();
  while (deduped) {
    try {
      await waitForSyncJob(client, projectId, jobId, deadline);
    } catch (error) {
      throw new KitError(
        error.code,
        `This push did not start: an earlier push (job ${jobId}) ${error.code === "WAIT_TIMEOUT" ? "was still running at --timeout" : `could not be read: ${error.message}`}.`,
      );
    }
    // Give IAPKit a moment to clear the finished job before asking again.
    await delay(Math.min(2000, Math.max(0, deadline - Date.now())));
    ({ jobId, deduped } = await enqueue());
  }
  try {
    const job = await waitForSyncJob(client, projectId, jobId, deadline);
    return {
      platform,
      jobId,
      status: job.status,
      failures: job.result?.failures ?? [],
      manualActions: job.result?.manualActions ?? [],
      ...(job.error ? { error: job.error } : {}),
    };
  } catch (error) {
    error.jobId ??= jobId;
    throw error;
  }
}

function invalidCatalog(file, errors) {
  return new KitError(
    "INVALID_CATALOG",
    `${shown(file)} has ${errors.length} problem${errors.length === 1 ? "" : "s"}. Fix them, or paste them into your AI chat with the file.`,
    { details: { errors } },
  );
}

async function planScreenshot(file, catalog, plan) {
  const current = plan.appleReviewScreenshot;
  const onIos = plan.changes.some((change) => change.platform === "IOS");
  const relative = catalog.apple?.reviewScreenshot;
  if (typeof relative !== "string" || !relative)
    return { action: current ? "keep" : onIos ? "missing" : "none" };
  const unreadable = (problem) => ({
    action: "unreadable",
    source: relative,
    problem,
  });
  if (!/\.(png|jpe?g)$/i.test(relative))
    return unreadable(`${relative} must be a PNG or JPEG file.`);
  if (file === "-")
    return unreadable(
      "A catalog read from stdin has no folder to take the screenshot from; save the file and pass its path, or remove apple.reviewScreenshot.",
    );
  // The file may come from an AI chat or a cloned repo, so it may only name a
  // screenshot in its own folder, never another file on this machine.
  let resolved;
  let content;
  try {
    const folder = await realpath(path.dirname(file));
    resolved = await realpath(path.resolve(folder, relative));
    const inside = path.relative(folder, resolved);
    if (
      !inside ||
      inside === ".." ||
      inside.startsWith(`..${path.sep}`) ||
      path.isAbsolute(inside)
    )
      return unreadable(
        `${relative} must be in the catalog file's folder or below it.`,
      );
    content = await readLocalFile(resolved, 10 * 1024 * 1024);
  } catch (error) {
    return unreadable(
      error.code === "INPUT_TOO_LARGE"
        ? `${relative} is larger than 10 MB.`
        : error.code === "ENOENT"
          ? `${relative} was not found. Save a screenshot of your purchase screen there.`
          : `${relative} could not be read as a file.`,
    );
  }
  const png = content.subarray(0, 8).equals(PNG_SIGNATURE);
  const jpeg = content.subarray(0, 3).equals(JPEG_SIGNATURE);
  if (!png && !jpeg)
    return unreadable(`${relative} is not a PNG or JPEG image.`);
  const digest = createHash("sha256").update(content);
  const hashes = [digest.copy().digest("base64"), digest.digest("hex")];
  return {
    action: hashes.includes(current?.sha256) ? "unchanged" : "upload",
    path: resolved,
    source: relative,
    content,
  };
}

// Shows each written price, so a micros slip such as 999000 reads as USD 1.00.
function withPrices(plan, catalog) {
  return {
    ...plan,
    changes: plan.changes.map((change) => {
      const product = catalog.products.find(
        (entry) =>
          entry?.productId === change.productId &&
          entry.platforms?.includes(change.platform),
      );
      if (change.action === "unchanged" || !product?.priceAmountMicros)
        return change;
      const amount = (product.priceAmountMicros / 1_000_000).toFixed(2);
      const period = product.billingPeriod ? ` / ${product.billingPeriod}` : "";
      return { ...change, price: `${product.currency} ${amount}${period}` };
    }),
  };
}

/** Human-readable plan and result; --json prints the data instead. */
export function renderCatalogApply(result) {
  const lines = [
    `Project ${result.projectName ? `${result.projectName} ` : ""}(${result.projectId}) · ${shown(result.file)}`,
    "",
  ];
  const symbol = { create: "+", update: "~", restore: "+", unchanged: "=" };
  const width = Math.max(
    10,
    ...result.plan.changes.map((change) => change.productId.length),
  );
  for (const change of result.plan.changes) {
    const detail =
      change.action === "update"
        ? `update: ${change.fields.join(", ")}`
        : change.action === "unchanged"
          ? change.pendingPush
            ? "unchanged, not pushed yet"
            : "unchanged"
          : change.action;
    lines.push(
      `  ${symbol[change.action]} ${change.productId.padEnd(width)}  ${change.platform.padEnd(7)}  ${detail}  ${change.price ?? ""}`.trimEnd(),
    );
  }
  // Rows waiting in IAPKit outside the file, and whether this run sends them.
  const others = result.push
    .filter(({ missing }) => missing.length === 0)
    .flatMap(({ others, approved }) =>
      others.map((row) => ({
        ...row,
        key: pendingKey(row),
        approved: approved.includes(pendingKey(row)),
      })),
    );
  const what = {
    create: "waiting in IAPKit to be created in the store",
    update: "waiting in IAPKit to be updated in the store",
    delete: "removed in IAPKit earlier, waiting to be deleted from the store",
    submit: "ready for review, waiting to be submitted to App Review",
  };
  const pending = new Set(
    others.map((row) => `${row.platform}:${row.productId}`),
  );
  for (const row of result.plan.notInCatalog)
    if (!pending.has(`${row.platform}:${row.productId}`))
      lines.push(
        `  · ${row.productId.padEnd(width)}  ${row.platform.padEnd(7)}  not in the file, kept`,
      );
  // Unapproved rows are marked !, approved ones - (deleted) or > (sent).
  for (const row of others)
    lines.push(
      row.approved
        ? `  ${row.action === "delete" ? "-" : ">"} ${row.productId.padEnd(width)}  ${row.platform.padEnd(7)}  ${approvedRow(row, result)} (--push-pending)`
        : `  ! ${row.productId.padEnd(width)}  ${row.platform.padEnd(7)}  not in the file, ${what[row.action]}; ${
            NAMEABLE_ID.test(row.productId)
              ? `not sent unless you approve it: --push-pending ${row.key}`
              : "not sent; push it from the dashboard"
          }`,
    );
  const listed = new Set(
    result.push.flatMap((store) => store.others.map(pendingKey)),
  );
  for (const key of result.pushPending)
    if (!listed.has(key))
      lines.push(`  ? ${key}  not waiting to be pushed, so not sent`);
  lines.push("");
  const screenshot = {
    upload: `App Review screenshot: ${result.screenshot.source} ${result.applied ? "uploaded" : "will be uploaded"}.`,
    unchanged: "App Review screenshot: unchanged.",
    keep: "App Review screenshot: keeping the uploaded one.",
    missing:
      'App Review screenshot: none. Add "apple": { "reviewScreenshot": "./iap-review.png" }; Apple reviews no in-app purchase without one.',
    unreadable: `App Review screenshot: ${result.screenshot.problem}`,
  }[result.screenshot.action];
  if (screenshot) lines.push(screenshot);
  for (const { platform, send, missing, approved, productIds } of result.push) {
    if (!send) continue;
    if (missing.length) {
      lines.push(missingSetup(platform, missing, result.applied));
      continue;
    }
    if (result.applied) continue;
    const rows = approved.map((key) => key.split(":"));
    const deleted = rows
      .filter(([action]) => action === "delete")
      .map(([, , id]) => id);
    const sent = rows
      .filter(([action]) => action !== "delete")
      .map(([, , id]) => id);
    const parts = [];
    if (productIds.length > sent.length)
      parts.push("the file's products will be pushed");
    if (sent.length)
      parts.push(
        `${count(sent.length, "waiting product")} will be sent too: ${sent.join(", ")}`,
      );
    if (deleted.length)
      parts.push(
        `${count(deleted.length, "product")} will be deleted: ${deleted.join(", ")}`,
      );
    lines.push(`${STORE[platform]}: ${joined(parts) || "will be pushed"}.`);
  }
  for (const job of result.jobs ?? []) {
    const store = STORE[job.platform];
    const id = job.jobId ? ` (job ${job.jobId})` : "";
    const check = job.jobId
      ? ` Check it with: openiap kit sync status --project ${result.projectId} --job-id ${job.jobId}`
      : "";
    // Neither has failed: say so, and how to find out how it ends.
    if (job.status === "running") {
      lines.push(
        `${store}: still running after ${result.timeout ?? 300}s${id}.${check}`,
      );
      continue;
    }
    if (job.status === "unknown") {
      lines.push(
        job.jobId
          ? `${store}: push status unknown (its status could not be read)${id}.${check}`
          : `${store}: push status unknown (the response was lost). Check for it with: openiap kit sync active --project ${result.projectId} --platform ${job.platform}`,
      );
      if (job.error) lines.push(`  ${job.error}`);
      continue;
    }
    lines.push(
      `${store}: push ${job.failures.length ? `finished with ${count(job.failures.length, "failure")}` : job.status}${id}.`,
    );
    for (const failure of job.failures)
      lines.push(`  ✗ ${failure.productId}: ${failure.reason}`);
    for (const action of job.manualActions)
      lines.push(`  ! ${action.productId}: ${action.message}`);
    if (job.error) lines.push(`  ✗ ${job.error}`);
  }
  lines.push("");
  if (!result.applied)
    lines.push(
      // --yes refuses an unreadable screenshot, so say what to fix first.
      result.screenshot.action === "unreadable"
        ? "Nothing was changed. Fix the App Review screenshot above, then run again with --yes."
        : result.push.some(({ send }) => send) ||
            result.screenshot.action === "upload"
          ? "Nothing was changed. Run again with --yes to apply."
          : "Everything is up to date.",
    );
  else lines.push("Saved in IAPKit.");
  return printable(`${lines.join("\n")}\n`);
}

const count = (n, noun) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const joined = (parts) =>
  parts.length <= 1
    ? (parts[0] ?? "")
    : `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`;

// What an approved waiting row does, and after --yes whether its push did it.
function approvedRow(row, result) {
  const store = row.platform === "IOS" ? "the App Store" : "Google Play";
  const done = {
    create: `created in ${store}`,
    update: `updated in ${store}`,
    delete: `DELETED from ${store}`,
    submit: "submitted to App Review",
  }[row.action];
  if (!result.applied) return `will be ${done}`;
  const job = result.jobs?.find((entry) => entry.platform === row.platform);
  return job?.status === "succeeded" &&
    !job.failures.some((failure) => failure.productId === row.productId)
    ? done.replace("DELETED", "deleted")
    : `was to be ${done}; see the ${STORE[row.platform]} push below`;
}

// Missing store setup in the dashboard's words, and where to add it.
function missingSetup(platform, missing, applied) {
  const names = missing.map((field) => SETUP_FIELDS[field] ?? field);
  const commands = [
    ...new Set(missing.map((field) => SETUP_COMMANDS[field]).filter(Boolean)),
  ].map((command) => `"${command}"`);
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
  return `${STORE[platform]}: ${applied ? "not pushed" : "will not be pushed"}; the project has no ${list}. Add ${missing.length === 1 ? "it" : "them"} in the project's Settings in the IAPKit dashboard${commands.length ? ` or with ${commands.join(" and ")}` : ""}, then run catalog apply again.`;
}

// Product IDs, titles and store messages reach the terminal; control characters
// could rewrite earlier lines of the preview.
export function printable(text) {
  return text.replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g, "?");
}

// Store state stays out of the file; `catalog pull` prints it on stderr.
export function renderCatalogStatus(status = []) {
  if (status.length === 0) return "";
  const width = Math.max(10, ...status.map((row) => row.productId.length));
  const lines = status.map(({ productId, platform, state, storeStatus }) => {
    const store = storeStatus
      ? ` · App Store: ${storeStatus.toLowerCase().replace(/_/g, " ")}`
      : "";
    return `  ${productId.padEnd(width)}  ${platform.padEnd(7)}  ${state}${store}`;
  });
  return printable(
    `Store status (as of the last sync):\n${lines.join("\n")}\n`,
  );
}

export function renderCatalogErrors(errors) {
  return printable(
    errors.map(({ path, message }) => `  ${path}: ${message}`).join("\n"),
  );
}
