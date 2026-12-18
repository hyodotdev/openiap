import assert from "node:assert/strict";
import test from "node:test";
import { API, ASSET_ID, main, releaseUrls } from "./submit-godot-asset.mjs";

const VERSION = "4.6.3";
const CREDENTIALS = {
  GODOT_ASSET_LIBRARY_USERNAME: "maintainer",
  GODOT_ASSET_LIBRARY_PASSWORD: "secret",
};
const PENDING_LIST = `/asset/edit?asset=${ASSET_ID}&status[new]=1&status[in_review]=1`;

// A fake Asset Library. `routes` maps "METHOD path" to a JSON body, a Response,
// or a function of the request body; any other request is a 404.
function fakeLibrary(routes) {
  const requests = [];
  const fetchImpl = async (url, init) => {
    const path = url.slice(API.length);
    const body = init.body ? JSON.parse(init.body) : undefined;
    requests.push({ method: init.method, path, body });
    const route = routes[`${init.method} ${path}`];
    if (route === undefined)
      return new Response(JSON.stringify({ error: "Not found" }), {
        status: 404,
      });
    const data = typeof route === "function" ? route(body) : route;
    if (data instanceof Response) return data;
    return new Response(JSON.stringify(data), { status: 200 });
  };
  const warnings = [];
  const warn = (message) => warnings.push(message);
  return { requests, warnings, options: { fetchImpl, warn } };
}

const pendingEdit = (overrides = {}) => ({
  status: "new",
  version_string: VERSION,
  ...releaseUrls(VERSION),
  ...overrides,
});

const submittable = (overrides = {}) => ({
  [`GET /asset/${ASSET_ID}`]: { version_string: "4.6.2" },
  [`GET ${PENDING_LIST}`]: { result: [] },
  "POST /login": { authenticated: true, token: "t0ken" },
  [`POST /asset/${ASSET_ID}`]: { id: "9001" },
  "GET /asset/edit/9001": pendingEdit(),
  "POST /logout": { authenticated: false, token: "" },
  ...overrides,
});

test("submits only the version and release URLs, then logs out", async () => {
  const library = fakeLibrary(submittable());
  const message = await main(
    ["--version", VERSION],
    CREDENTIALS,
    library.options,
  );
  assert.match(message, /submitted edit 9001 for 4\.6\.3/);
  assert.match(message, /asset-library\/asset\/edit\/9001$/);
  const submit = library.requests.find(
    (r) => r.method === "POST" && r.path === `/asset/${ASSET_ID}`,
  );
  assert.deepEqual(submit.body, {
    token: "t0ken",
    version_string: VERSION,
    download_provider: "Custom",
    download_commit:
      "https://github.com/hyodotdev/openiap/releases/download/godot-iap-4.6.3/godot-iap-4.6.3.zip",
    browse_url:
      "https://github.com/hyodotdev/openiap/tree/godot-iap-4.6.3/libraries/godot-iap",
  });
  assert.deepEqual(library.requests.at(-1), {
    method: "POST",
    path: "/logout",
    body: { token: "t0ken" },
  });
  assert.deepEqual(library.warnings, []);
});

test("does nothing when the listing already shows the version", async () => {
  const library = fakeLibrary(
    submittable({ [`GET /asset/${ASSET_ID}`]: { version_string: VERSION } }),
  );
  assert.equal(
    await main(["--version", VERSION], {}, library.options),
    `Asset Library ${ASSET_ID} already lists ${VERSION}.`,
  );
  assert.equal(library.requests.length, 1);
});

const withPendingEdit = (edit) =>
  submittable({
    [`GET ${PENDING_LIST}`]: {
      result: [{ edit_id: "8800", version_string: VERSION }],
    },
    "GET /asset/edit/8800": edit,
  });

test("reports a matching pending edit instead of submitting again", async () => {
  const library = fakeLibrary(withPendingEdit(pendingEdit()));
  assert.match(
    await main(["--version", VERSION], {}, library.options),
    /already has edit 8800 for 4\.6\.3/,
  );
  assert.ok(!library.requests.some((r) => r.path === "/login"));
});

test("fails a retry whose pending edit has the wrong URLs", async () => {
  const library = fakeLibrary(
    withPendingEdit(pendingEdit({ download_commit: "https://example.com" })),
  );
  await assert.rejects(
    main(["--version", VERSION], CREDENTIALS, library.options),
    /Edit 8800 is new with unexpected download_commit/,
  );
  assert.ok(!library.requests.some((r) => r.path === "/login"));
});

test("stops when the pending-edit list is unreadable", async () => {
  const library = fakeLibrary(
    submittable({
      [`GET ${PENDING_LIST}`]: () => new Response("<html>", { status: 200 }),
    }),
  );
  await assert.rejects(
    main(["--version", VERSION], CREDENTIALS, library.options),
    /GET \/asset\/edit\?asset=4627.* failed: HTTP 200/,
  );
  assert.ok(!library.requests.some((r) => r.method === "POST"));
});

test("fails before logging in when the credentials are missing", async () => {
  const library = fakeLibrary(submittable());
  await assert.rejects(
    main(["--version", VERSION], {}, library.options),
    /GODOT_ASSET_LIBRARY_USERNAME and GODOT_ASSET_LIBRARY_PASSWORD are not set/,
  );
  assert.ok(!library.requests.some((r) => r.path === "/login"));
});

test("surfaces a rejected login", async () => {
  const library = fakeLibrary(
    submittable({ "POST /login": { error: "Invalid username or password" } }),
  );
  await assert.rejects(
    main(["--version", VERSION], CREDENTIALS, library.options),
    /POST \/login failed: Invalid username or password/,
  );
});

test("fails and still logs out when the stored edit does not match", async () => {
  const library = fakeLibrary(
    submittable({
      "GET /asset/edit/9001": pendingEdit({
        browse_url: "https://example.com",
      }),
    }),
  );
  await assert.rejects(
    main(["--version", VERSION], CREDENTIALS, library.options),
    /Edit 9001 is new with unexpected browse_url/,
  );
  assert.equal(library.requests.at(-1).path, "/logout");
});

test("warns without the token when logout fails after a submission", async () => {
  const library = fakeLibrary(
    submittable({ "POST /logout": { error: "Server error" } }),
  );
  assert.match(
    await main(["--version", VERSION], CREDENTIALS, library.options),
    /submitted edit 9001/,
  );
  assert.deepEqual(library.warnings, [
    "Warning: POST /logout failed: Server error; the session may stay active.",
  ]);
});

test("refuses prerelease and malformed versions", async () => {
  const library = fakeLibrary(submittable());
  await assert.rejects(
    main(["--version", "4.7.0-rc.1"], CREDENTIALS, library.options),
    /is a prerelease/,
  );
  await assert.rejects(
    main(["--version", "latest"], CREDENTIALS, library.options),
    /Invalid/,
  );
  await assert.rejects(main([], CREDENTIALS, library.options), /Usage/);
  assert.equal(library.requests.length, 0);
});
