import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { KitError } from "./client.mjs";
import { readLocalFile } from "./files.mjs";
import { uploadFile } from "./upload.mjs";
import { waitForSyncJob } from "./sync.mjs";
import { commandSchema, schemaErrors } from "./schema.mjs";

export const DEFAULT_CATALOG_FILE = "openiap.catalog.json";
const PLATFORMS = ["IOS", "Android"];
const STORE = { IOS: "App Store", Android: "Google Play" };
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
  let catalog;
  try {
    catalog = JSON.parse(
      (await readLocalFile(file, 512 * 1024)).toString("utf8"),
    );
  } catch (error) {
    if (error.code) throw error;
    throw new KitError("INVALID_INPUT", `${file} is not valid JSON.`);
  }
  const unknown = Object.keys(catalog ?? {}).filter(
    (key) => !["project", "apple", "products"].includes(key),
  );
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog))
    throw new KitError("INVALID_INPUT", `${file} must contain a JSON object.`);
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
  const catalog = await readCatalog(file);
  const projectId = args.projectId ?? catalog.project;
  if (typeof projectId !== "string" || !projectId)
    throw new KitError(
      "INVALID_INPUT",
      `Set "project" in ${file} or pass --project.`,
    );
  const run = (confirmed, dryRun) =>
    client.run(
      "catalog save",
      { projectId, products: catalog.products, dryRun },
      confirmed,
    );

  const plan = withPrices(await run(false, true), catalog);
  if (plan.errors.length) throw invalidCatalog(file, plan.errors);

  const screenshot = await planScreenshot(file, catalog, plan);
  if (screenshot.action === "unreadable" && options.yes)
    throw new KitError(
      "INVALID_INPUT",
      `Nothing was changed. ${screenshot.problem}`,
    );
  const push = planPushes(plan, screenshot, catalog, options.pushPending);
  const result = { file, projectId, plan, screenshot, push, applied: false };
  if (!options.yes) return result;

  if (screenshot.action === "upload") {
    const project = await client.run("projects get", { projectId });
    try {
      await uploadFile(
        client,
        { organizationId: project.organizationId, projectId },
        screenshot.path,
        "apple_iap_review_screenshot",
      );
    } catch (error) {
      if (
        !["INSUFFICIENT_SCOPE", "INSUFFICIENT_PERMISSIONS"].includes(error.code)
      )
        throw error;
      throw new KitError(
        error.code,
        "Nothing was changed. Uploading the App Review screenshot takes an organization owner or admin with an admin login (openiap kit login). Remove apple.reviewScreenshot to save the products without it.",
      );
    }
  }
  const saved = await run(true, false);
  if (!saved.applied)
    throw new KitError(
      "INVALID_CATALOG",
      "The catalog changed on the server while it was applied. Run catalog apply again.",
      { details: { errors: saved.errors } },
    );
  const pushes = planPushes(saved, screenshot, catalog, options.pushPending);
  const timeout = Number(options.timeout ?? 300);
  const jobs = await Promise.all(
    pushes
      .filter(({ missing }) => missing.length === 0)
      .map(({ platform, productIds }) =>
        pushStore(client, { projectId, platform, productIds }, timeout).catch(
          (error) => ({
            platform,
            ...(error.jobId ? { jobId: error.jobId } : {}),
            status: error.code === "WAIT_TIMEOUT" ? "running" : "not started",
            failures: [],
            manualActions: [],
            error: error.message,
            code: error.code,
          }),
        ),
      ),
  );
  const done = {
    ...result,
    plan: withPrices(saved, catalog),
    push: pushes,
    applied: true,
    jobs,
  };
  const refused = jobs.find((job) => AUTH_ERRORS.includes(job.code));
  if (refused)
    throw new KitError(
      refused.code,
      `The catalog was saved, but the ${STORE[refused.platform]} push was refused: ${refused.error}`,
      { details: done, summary: renderCatalogApply(done) },
    );
  if (jobs.some((job) => job.status !== "succeeded" || job.failures.length))
    throw new KitError(
      "JOB_FAILED",
      "The catalog was saved, but a store push did not finish cleanly.",
      { details: done, summary: renderCatalogApply(done) },
    );
  if (pushes.some(({ missing }) => missing.length))
    throw new KitError(
      "STORE_SETUP_MISSING",
      "The catalog was saved, but a store is not set up, so it was not pushed.",
      { details: done, summary: renderCatalogApply(done) },
    );
  return done;
}

// The stores to push. A push sends only the file's products, which the server
// enforces when it selects rows; --push-pending also sends every product
// already waiting in IAPKit, which the plan lists in alsoPushed.
function planPushes(plan, screenshot, catalog, pushPending) {
  return PLATFORMS.filter(
    (platform) =>
      plan.changes.some(
        (change) => change.platform === platform && change.pendingPush,
      ) ||
      (platform === "IOS" && screenshot.action === "upload"),
  ).map((platform) => ({
    platform,
    missing: plan.storeSetupMissing[platform],
    others: plan.alsoPushed.filter(
      (row) =>
        row.platform === platform &&
        (!row.withNewScreenshot || screenshot.action === "upload"),
    ),
    sendsOthers: Boolean(pushPending),
    productIds: pushPending
      ? undefined
      : catalog.products
          .filter((product) => product.platforms.includes(platform))
          .map((product) => product.productId),
  }));
}

async function pushStore(client, scope, timeout) {
  const { projectId, platform } = scope;
  const enqueue = () =>
    client.run(
      "sync products",
      { ...scope, direction: "push", dryRun: false },
      true,
    );
  let { jobId, deduped } = await enqueue();
  // A push already running may have read its rows before this save.
  if (deduped) {
    await waitForSyncJob(client, projectId, jobId, timeout);
    ({ jobId } = await enqueue());
  }
  const job = await waitForSyncJob(client, projectId, jobId, timeout);
  return {
    platform,
    jobId,
    status: job.status,
    failures: job.result?.failures ?? [],
    manualActions: job.result?.manualActions ?? [],
    ...(job.error ? { error: job.error } : {}),
  };
}

function invalidCatalog(file, errors) {
  return new KitError(
    "INVALID_CATALOG",
    `${file} has ${errors.length} problem${errors.length === 1 ? "" : "s"}. Fix them, or paste them into your AI chat with the file.`,
    { details: { errors } },
  );
}

async function planScreenshot(file, catalog, plan) {
  const current = plan.appleReviewScreenshot;
  const onIos = plan.changes.some((change) => change.platform === "IOS");
  const relative = catalog.apple?.reviewScreenshot;
  if (typeof relative !== "string" || !relative)
    return { action: current ? "keep" : onIos ? "missing" : "none" };
  const resolved = path.resolve(path.dirname(file), relative);
  const unreadable = (problem) => ({
    action: "unreadable",
    source: relative,
    problem,
  });
  if (!/\.(png|jpe?g)$/i.test(relative))
    return unreadable(`${relative} must be a PNG or JPEG file.`);
  let content;
  try {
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
  const digest = createHash("sha256").update(content);
  const hashes = [digest.copy().digest("base64"), digest.digest("hex")];
  return {
    action: hashes.includes(current?.sha256) ? "unchanged" : "upload",
    path: resolved,
    source: relative,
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
  const lines = [`Project ${result.projectId} · ${result.file}`, ""];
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
  // A push sends every row waiting in IAPKit, not only the file's.
  const others = result.push
    .filter(({ missing }) => missing.length === 0)
    .flatMap(({ others }) => others);
  const what = {
    create: "waiting in IAPKit to be created in the store",
    update: "waiting in IAPKit to be updated in the store",
    delete: "removed in IAPKit earlier, waiting to be deleted from the store",
    submit: "ready for review, waiting to be submitted to App Review",
  };
  const sends = result.push.some(({ sendsOthers }) => sendsOthers);
  const pending = new Set(
    others.map((row) => `${row.platform}:${row.productId}`),
  );
  for (const row of result.plan.notInCatalog)
    if (!pending.has(`${row.platform}:${row.productId}`))
      lines.push(
        `  · ${row.productId.padEnd(width)}  ${row.platform.padEnd(7)}  not in the file, kept`,
      );
  for (const row of others)
    lines.push(
      `  ! ${row.productId.padEnd(width)}  ${row.platform.padEnd(7)}  not in the file, ${what[row.action]}; ${sends ? "sent with this push" : "not sent without --push-pending"}`,
    );
  lines.push("");
  const screenshot = {
    upload: `Apple review screenshot: ${result.screenshot.source} ${result.applied ? "uploaded" : "will be uploaded"}.`,
    unchanged: "Apple review screenshot: unchanged.",
    keep: "Apple review screenshot: keeping the uploaded one.",
    missing:
      'Apple review screenshot: none. Add "apple": { "reviewScreenshot": "./iap-review.png" }; Apple reviews no in-app purchase without one.',
    unreadable: `Apple review screenshot: ${result.screenshot.problem}`,
  }[result.screenshot.action];
  if (screenshot) lines.push(screenshot);
  for (const { platform, missing, others, sendsOthers } of result.push) {
    if (missing.length)
      lines.push(
        `${STORE[platform]}: ${result.applied ? "not pushed" : "will not be pushed"}, the project is missing ${missing.join(", ")}. Add them, then run catalog apply again.`,
      );
    else if (!result.applied)
      lines.push(
        `${STORE[platform]}: ${sendsOthers && others.length ? "the file's products and those marked ! will be pushed" : "the file's products will be pushed"}.`,
      );
  }
  for (const job of result.jobs ?? []) {
    lines.push(
      `${STORE[job.platform]}: push ${job.failures.length ? `finished with ${job.failures.length} failure${job.failures.length === 1 ? "" : "s"}` : job.status}${job.jobId ? ` (job ${job.jobId})` : ""}.`,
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
      result.push.length || result.screenshot.action === "upload"
        ? "Nothing was changed. Run again with --yes to apply."
        : "Everything is up to date.",
    );
  else lines.push("Saved in IAPKit.");
  return `${lines.join("\n")}\n`;
}

export function renderCatalogErrors(errors) {
  return errors.map(({ path, message }) => `  ${path}: ${message}`).join("\n");
}
