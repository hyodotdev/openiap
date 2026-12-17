import type { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";

import CLI_OPERATIONS from "../../cli/src/kit/operations.json" with { type: "json" };

// Each MCP tool names the `openiap` CLI commands it performs, so whether it
// reads or writes comes from the effect the CLI and kit's scope check use.

const EFFECT_ORDER = [
  "read",
  "write",
  "publish",
  "sync",
  "destructive",
  "secret",
  "destructive-secret",
] as const;

export type OperationEffect = (typeof EFFECT_ORDER)[number];

const CLI_EFFECTS = new Map(
  CLI_OPERATIONS.map((op) => {
    // An effect this file does not rank must not fall back to "read".
    if (!(EFFECT_ORDER as readonly string[]).includes(op.effect)) {
      throw new Error(`Unknown openiap CLI effect: ${op.effect}`);
    }
    return [op.command, op.effect as OperationEffect];
  }),
);

/** A tool runs CLI commands, or only the server's own code (`local`). */
export type ToolOperation =
  | { cli: readonly string[] }
  | { local: OperationEffect };

export const TOOL_OPERATIONS = {
  setup: { local: "read" },
  check_status: { cli: ["subscriptions status"] },
  troubleshoot: {
    cli: [
      "analytics metrics",
      "subscriptions status",
      "subscriptions entitlements",
    ],
  },
  create_product: { cli: ["products create"] },
  list_products: { cli: ["products list"] },
  view_subscribers: { cli: ["subscriptions list"] },
  simulate_purchase: { local: "read" },
  // Posts a synthetic store notification that kit applies like a real one.
  simulate_webhook: { local: "destructive" },
  inspect_state: { cli: ["analytics metrics", "products list"] },
  revenue_analytics: { cli: ["analytics revenue"] },
  manage_product: { cli: ["products state"] },
  get_client_payload: { cli: ["payloads get"] },
  set_client_payload: { cli: ["payloads set"] },
  remove_client_payload: { cli: ["payloads remove"] },
  get_client_payload_draft: { cli: ["payloads draft get"] },
  set_client_payload_draft: { cli: ["payloads draft save"] },
  publish_client_payload: { cli: ["payloads publish"] },
  get_client_payload_history: { cli: ["payloads history", "payloads version"] },
  rollback_client_payload: { cli: ["payloads rollback"] },
  sync_products: { cli: ["sync products"] },
  sync_status: { cli: ["sync status"] },
  get_catalog: { cli: ["catalog pull"] },
  // Saves the catalog, then pushes its products to each set-up store.
  apply_catalog: { cli: ["catalog save", "sync products"] },
  list_deliveries: { cli: ["webhooks deliveries"] },
  resend_delivery: { cli: ["webhooks resend"] },
  list_inbound_notifications: { cli: ["webhooks notifications"] },
  resync_from_store: { cli: ["subscriptions resync"] },
  user_timeline: { cli: ["users timeline"] },
  list_purchase_issues: { cli: ["issues list"] },
  list_entitlements: { cli: ["entitlements list"] },
  set_entitlement: { cli: ["entitlements set"] },
  remove_entitlement: { cli: ["entitlements remove"] },
  list_grants: { cli: ["grants list"] },
  grant_entitlement: { cli: ["grants create"] },
  revoke_grant: { cli: ["grants revoke"] },
  list_offerings: { cli: ["offerings list"] },
  set_offering: { cli: ["offerings set"] },
  remove_offering: { cli: ["offerings remove"] },
} as const satisfies Record<string, ToolOperation>;

export type ToolName = keyof typeof TOOL_OPERATIONS;

/** Tools a connector consent page described only from consent version 2. */
export const CONSENT_V2_TOOLS: readonly ToolName[] = [
  "list_entitlements",
  "set_entitlement",
  "remove_entitlement",
  "list_grants",
  "grant_entitlement",
  "revoke_grant",
  "list_offerings",
  "set_offering",
  "remove_offering",
];

/** The strongest effect among the tool's commands. */
export function toolEffect(operation: ToolOperation): OperationEffect {
  if ("local" in operation) return operation.local;
  let strongest = 0;
  for (const command of operation.cli) {
    const effect = CLI_EFFECTS.get(command);
    if (!effect) throw new Error(`Unknown openiap CLI command: ${command}`);
    strongest = Math.max(strongest, EFFECT_ORDER.indexOf(effect));
  }
  return EFFECT_ORDER[strongest];
}

export function toolAnnotations(operation: ToolOperation): ToolAnnotations {
  const effect = toolEffect(operation);
  if (effect === "read") {
    return {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    };
  }
  // MCP reserves destructiveHint false for purely additive tools; kit
  // writes upsert or overwrite, so every one is marked destructive.
  return {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: true,
  };
}
