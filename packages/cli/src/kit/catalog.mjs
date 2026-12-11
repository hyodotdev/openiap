import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { KitError } from "./client.mjs";
import { readLocalFile } from "./files.mjs";
import { uploadFile } from "./upload.mjs";
import { waitForSyncJob } from "./sync.mjs";

export const DEFAULT_CATALOG_FILE = "openiap.catalog.json";
const PLATFORMS = ["IOS", "Android"];
const STORE = { IOS: "App Store", Android: "Google Play" };

export async function catalogPrompt() {
  return {
    prompt: await readFile(
      new URL("./catalog-prompt.md", import.meta.url),
      "utf8",
    ),
  };
}

async function readCatalog(file) {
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
  if (!Array.isArray(catalog.products))
    throw new KitError("INVALID_INPUT", `${file} needs a products array.`);
  if (
    catalog.apple !== undefined &&
    (typeof catalog.apple !== "object" ||
      Object.keys(catalog.apple).some((key) => key !== "reviewScreenshot"))
  )
    throw new KitError(
      "INVALID_INPUT",
      "apple may only contain reviewScreenshot.",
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
  if (plan.errors.length)
    throw new KitError(
      "INVALID_CATALOG",
      `${file} has ${plan.errors.length} problem${plan.errors.length === 1 ? "" : "s"}. Fix them, or paste them into your AI chat with the file.`,
      { details: { errors: plan.errors } },
    );

  const screenshot = await planScreenshot(file, catalog, plan);
  const push = PLATFORMS.filter(
    (platform) =>
      plan.changes.some(
        (change) => change.platform === platform && change.pendingPush,
      ) ||
      (platform === "IOS" && screenshot.action === "upload"),
  ).map((platform) => ({
    platform,
    missing: plan.storeSetupMissing[platform],
  }));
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
  const jobs = await Promise.all(
    push
      .filter(({ missing }) => missing.length === 0)
      .map(async ({ platform }) => {
        const { jobId } = await client.run(
          "sync products",
          { projectId, platform, direction: "push", dryRun: false },
          true,
        );
        const job = await waitForSyncJob(
          client,
          projectId,
          jobId,
          Number(options.timeout ?? 300),
        );
        return {
          platform,
          jobId,
          status: job.status,
          failures: job.result?.failures ?? [],
          manualActions: job.result?.manualActions ?? [],
          ...(job.error ? { error: job.error } : {}),
        };
      }),
  );
  const done = {
    ...result,
    plan: withPrices(saved, catalog),
    applied: true,
    jobs,
  };
  if (jobs.some((job) => job.status !== "succeeded" || job.failures.length))
    throw new KitError(
      "JOB_FAILED",
      "The catalog was saved, but a store push did not finish cleanly.",
      { details: done, summary: renderCatalogApply(done) },
    );
  if (push.some(({ missing }) => missing.length))
    throw new KitError(
      "STORE_SETUP_MISSING",
      "The catalog was saved, but a store is not set up, so it was not pushed.",
      { details: done, summary: renderCatalogApply(done) },
    );
  return done;
}

async function planScreenshot(file, catalog, plan) {
  const current = plan.appleReviewScreenshot;
  const onIos = plan.changes.some((change) => change.platform === "IOS");
  const relative = catalog.apple?.reviewScreenshot;
  if (typeof relative !== "string" || !relative)
    return { action: current ? "keep" : onIos ? "missing" : "none" };
  const resolved = path.resolve(path.dirname(file), relative);
  const content = await readLocalFile(resolved, 10 * 1024 * 1024);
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
  for (const row of result.plan.notInCatalog)
    lines.push(
      `  · ${row.productId.padEnd(width)}  ${row.platform.padEnd(7)}  not in the file, kept`,
    );
  lines.push("");
  const screenshot = {
    upload: `Apple review screenshot: ${result.screenshot.source} ${result.applied ? "uploaded" : "will be uploaded"}.`,
    unchanged: "Apple review screenshot: unchanged.",
    keep: "Apple review screenshot: keeping the uploaded one.",
    missing:
      'Apple review screenshot: none. Add "apple": { "reviewScreenshot": "./iap-review.png" }; Apple reviews no in-app purchase without one.',
  }[result.screenshot.action];
  if (screenshot) lines.push(screenshot);
  for (const { platform, missing } of result.push) {
    if (missing.length)
      lines.push(
        `${STORE[platform]}: ${result.applied ? "not pushed" : "will not be pushed"}, the project is missing ${missing.join(", ")}. Add them, then run catalog apply again.`,
      );
    else if (!result.applied)
      lines.push(`${STORE[platform]}: changes will be pushed.`);
  }
  for (const job of result.jobs ?? []) {
    lines.push(
      `${STORE[job.platform]}: push ${job.status} (job ${job.jobId}).`,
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
