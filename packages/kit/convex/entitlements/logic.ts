import { ConvexError } from "convex/values";

import type { Doc } from "../_generated/dataModel";

export const MAX_PRODUCT_ID_LENGTH = 256;
export const MAX_ENTITLEMENT_GROUPS = 50;
export const MAX_ENTITLEMENT_PRODUCTS = 100;
export const MAX_ACTIVE_GRANTS_PER_USER = 50;
export const MAX_GRANT_REASON_LENGTH = 500;
export const MAX_REQUEST_ID_LENGTH = 128;
export const MAX_ENTITLEMENT_DESCRIPTION_LENGTH = 500;
// Long enough for "lifetime" access, short enough to stay a real date.
export const MAX_GRANT_DURATION_MS = 100 * 365 * 24 * 60 * 60 * 1000;

const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function invalidInput(message: string): never {
  throw new ConvexError({ code: "INVALID_INPUT", message });
}

export function isValidEntitlementIdentifier(identifier: string): boolean {
  return IDENTIFIER_PATTERN.test(identifier);
}

export function grantActive(
  grant: Pick<Doc<"promotionalGrants">, "expiresAt" | "revokedAt">,
  now: number,
): boolean {
  return grant.revokedAt === undefined && now < grant.expiresAt;
}

/**
 * Entitlement identifiers a user holds: every group with an active product,
 * plus every active grant. Sorted so responses are stable.
 */
export function heldEntitlements(
  groups: ReadonlyArray<
    Pick<Doc<"entitlementGroups">, "identifier" | "productIds">
  >,
  activeProductIds: ReadonlySet<string>,
  grants: ReadonlyArray<
    Pick<Doc<"promotionalGrants">, "entitlement" | "expiresAt" | "revokedAt">
  >,
  now: number,
): string[] {
  const held = new Set<string>();
  for (const group of groups) {
    if (group.productIds.some((id) => activeProductIds.has(id))) {
      held.add(group.identifier);
    }
  }
  for (const grant of grants) {
    if (grantActive(grant, now)) held.add(grant.entitlement);
  }
  return [...held].sort();
}
