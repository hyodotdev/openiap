#!/usr/bin/env node
// Submits a stable godot-iap release to Godot Asset Library entry 4627 through
// the Asset Library REST API, so the release no longer depends on a browser
// session. Moderators still approve the edit before the listing changes.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  isPrereleaseVersion,
  validateVersion,
} from "../release-branch-policy.mjs";

export const ASSET_ID = "4627";
export const API = "https://godotengine.org/asset-library/api";
const USAGE = "Usage: submit-godot-asset.mjs --version <stable version>";
const PENDING = new Set(["new", "in_review"]);

export const releaseUrls = (version) => ({
  download_commit: `https://github.com/hyodotdev/openiap/releases/download/godot-iap-${version}/godot-iap-${version}.zip`,
  browse_url: `https://github.com/hyodotdev/openiap/tree/godot-iap-${version}/libraries/godot-iap`,
});

const editUrl = (id) =>
  `https://godotengine.org/asset-library/asset/edit/${id}`;

async function request(fetchImpl, path, body) {
  const response = await fetchImpl(`${API}${path}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  // A success with an unreadable body fails too, so no check passes on `{}`.
  const data = await response.json().catch(() => undefined);
  if (!response.ok || !data || data.error)
    throw new Error(
      `${body ? "POST" : "GET"} ${path} failed: ${data?.error ?? `HTTP ${response.status}`}`,
    );
  return data;
}

// Reads an edit back and throws unless it is pending with this release's values.
async function verifyEdit(fetchImpl, id, version) {
  const edit = await request(fetchImpl, `/asset/edit/${id}`);
  const mismatched = Object.entries({
    version_string: version,
    ...releaseUrls(version),
  })
    .filter(([field, expected]) => edit[field] !== expected)
    .map(([field]) => field);
  if (mismatched.length > 0 || !PENDING.has(edit.status))
    throw new Error(
      `Edit ${id} is ${edit.status} with unexpected ${mismatched.join(", ") || "status"}: ${editUrl(id)}`,
    );
}

export async function submitGodotAsset(
  { version, username, password },
  { fetchImpl = fetch, warn = console.warn } = {},
) {
  // Moderators reject a second edit for the same version, so check both the
  // accepted listing and the pending edits first; a rerun then finds its edit.
  const listed = await request(fetchImpl, `/asset/${ASSET_ID}`);
  if (listed.version_string === version) return { status: "listed" };
  const pending = await request(
    fetchImpl,
    `/asset/edit?asset=${ASSET_ID}&status[new]=1&status[in_review]=1`,
  );
  if (!Array.isArray(pending.result))
    throw new Error("GET /asset/edit returned no edit list");
  const existing = pending.result.find(
    (edit) => edit.version_string === version,
  );
  if (existing) {
    await verifyEdit(fetchImpl, existing.edit_id, version);
    return { status: "pending", editId: existing.edit_id };
  }

  if (!username || !password)
    throw new Error(
      "GODOT_ASSET_LIBRARY_USERNAME and GODOT_ASSET_LIBRARY_PASSWORD are not set in the release environment",
    );
  const { token } = await request(fetchImpl, "/login", { username, password });
  if (!token) throw new Error("POST /login returned no token");
  try {
    // Omitted fields stay as they are; only the version and URLs change.
    const { id } = await request(fetchImpl, `/asset/${ASSET_ID}`, {
      token,
      version_string: version,
      download_provider: "Custom",
      ...releaseUrls(version),
    });
    if (!id) throw new Error(`POST /asset/${ASSET_ID} returned no edit id`);
    await verifyEdit(fetchImpl, id, version);
    return { status: "submitted", editId: id };
  } finally {
    // The error names only the path, so the token never reaches the log.
    await request(fetchImpl, "/logout", { token }).catch((error) =>
      warn(`Warning: ${error.message}; the session may stay active.`),
    );
  }
}

export async function main(args, env = process.env, options) {
  const { values } = parseArgs({
    args,
    options: { version: { type: "string" } },
  });
  if (!values.version) throw new Error(USAGE);
  const version = validateVersion(values.version, "godot-iap version");
  if (isPrereleaseVersion(version))
    throw new Error(
      `${version} is a prerelease; only stable releases go to the Asset Library`,
    );
  const result = await submitGodotAsset(
    {
      version,
      username: env.GODOT_ASSET_LIBRARY_USERNAME,
      password: env.GODOT_ASSET_LIBRARY_PASSWORD,
    },
    options,
  );
  if (result.status === "listed")
    return `Asset Library ${ASSET_ID} already lists ${version}.`;
  const verb = result.status === "pending" ? "already has" : "submitted";
  return `Asset Library ${ASSET_ID} ${verb} edit ${result.editId} for ${version}, pending moderator approval: ${editUrl(result.editId)}`;
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  console.log(await main(process.argv.slice(2)));
}
