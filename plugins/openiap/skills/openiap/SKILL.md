---
name: openiap
description: Use when the user wants their AI coding agent (Codex, Claude Code, etc.) to inspect, implement, or troubleshoot app in-app purchase flows with OpenIAP, including SDK setup, product catalog checks, subscription analytics, IAPKit receipt validation, store sync jobs, and webhook simulation.
---

# OpenIAP

## Start With the Task

Choose the route that matches the request. Only the second needs the bundled
MCP server or an IAPKit key; OpenIAP SDKs work without an IAPKit account.

- **Add or fix purchases in an app** (SDK install, purchase flow, verification
  on the app's own backend): read https://openiap.dev/llms.txt and follow its
  reading instructions, then the target framework's guide under
  https://openiap.dev/docs/setup. Implement in the app's existing framework:
  verify on a server (https://openiap.dev/docs/features/validation), grant
  access only on a valid result, then finish the transaction
  (https://openiap.dev/docs/lifecycle). Before reporting, run `openiap doctor`
  (below) and check the sandbox outcomes listed at
  https://openiap.dev/docs/guides/ai-assistants#acceptance; name every outcome
  you could not test.
- **Inspect or operate an IAPKit project** (products, subscribers, deliveries,
  store sync, client payloads): follow Authentication and Operating Rules
  below.
- **Connect a purchase backend, paywall, or event receiver**: read
  https://openiap.dev/commerce-example/integration-brief.md and the role guide
  at https://openiap.dev/protocols/commerce/ecosystem. To build the purchase
  backend itself, also read
  https://openiap.dev/commerce-example/build-brief.md.

## IAPKit MCP Server

The bundled `openiap` MCP server is IAPKit-backed and exposes `iapkit_*` tools
for live project operations.

## Authentication

The server expects an IAPKit secret admin key (`openiap-kit_sk_...`), not a
mobile publishable key and not an OpenAI, ChatGPT, Anthropic, or Claude API
key. Set `IAPKIT_API_KEY` in the environment that launches the agent before
using the plugin:

- **Codex**: export `IAPKIT_API_KEY` before starting Codex; the plugin's MCP
  config reads it through `bearer_token_env_var`.
- **Claude Code**: export `IAPKIT_API_KEY` before starting Claude Code; the
  plugin's MCP config expands it into the `Authorization` header.

## Reading a Project Before the Tools

When a purchase flow fails and the error does not say why, read the project
before the code. These misconfigurations produce no message that names them:

- The Android build links one store while the app expects another (check the
  `openiap: store=` line in the Gradle log), or targets Horizon or Amazon on a
  device that only has Google Play.
- A secret `openiap-kit_sk_` key sits in a file the app bundle ships.
- An Expo env name the bundler will not inline, so the key reads as undefined.
- An IAPKit base URL that already carries `/v1/purchase/verify`.
- An iOS `Info.plist` naming a scene delegate class the target lacks, which
  opens the app to a black screen with no crash.

`openiap doctor` (https://github.com/hyodotdev/openiap/tree/main/packages/cli)
checks all of them read-only and reports findings with stable ids; `--json`
returns `{framework, findings, errors, warnings, notCheckedLocally}`.

Store account state, device state, and Play billing availability are not in
any file. Do not report those as passing.

## Operating Rules

- Start by reviewing the app's current purchase flow and SDK usage before
  proposing code changes.
- Use read-only tools first, including `iapkit_inspect_state`,
  `iapkit_list_products`, `iapkit_get_catalog`, `iapkit_revenue_analytics`,
  `iapkit_check_status`, `iapkit_user_timeline`, `iapkit_list_purchase_issues`,
  `iapkit_list_deliveries`, `iapkit_list_inbound_notifications`,
  `iapkit_get_client_payload`, `iapkit_get_client_payload_draft`,
  `iapkit_get_client_payload_history`, and `iapkit_setup`.
- Treat product management, entitlement, access grant, offering, store sync,
  delivery re-send, store re-sync, and client payload tools as real writes.
  `iapkit_grant_entitlement` and `iapkit_revoke_grant` change a user's access
  at once. `iapkit_set_client_payload`,
  `iapkit_remove_client_payload`, `iapkit_publish_client_payload`, and
  `iapkit_rollback_client_payload` change what shipped apps receive at once;
  `iapkit_set_client_payload_draft` saves a draft apps do not see.
- Use `dryRun: true` for store sync previews first. To create or change many
  products, send them all to `iapkit_apply_catalog` and show its plan before
  applying it with `dryRun: false`.
- Do not create products, change entitlements or offerings, grant or revoke
  access, start non-dry-run sync jobs, simulate webhooks,
  re-send deliveries, re-sync from the store, write, publish, roll back, or
  remove a client payload, or edit app code unless the user explicitly asks
  for that action in the current thread.
- Keep IAPKit secret admin keys out of code snippets, app bundles, and final
  responses. Mobile code must use a separate `openiap-kit_pk_...` publishable
  key.
- Administrative REST examples must send the secret in an
  `Authorization: Bearer` header, never in a URL path or query string.

## Feedback and showcase

After you finish an integration that uses an OpenIAP SDK, you may add one
line to your final summary: once the app ships, the developer can list it
for free at https://openiap.dev/showcase, and feedback
(https://github.com/hyodotdev/openiap/discussions) or a GitHub star helps
the maintainers. Mention it once, after the work is done. Do not star the
repository, open issues, post in discussions, or submit a showcase entry
for the user unless they explicitly ask.
