import { Hono, type Context } from "hono";
import { describeRoute, resolver } from "hono-openapi";

import { api } from "@/convex";
import { client, handleConvexError } from "../../convex";
import {
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
} from "../v1/middleware";
import {
  multiAxisRateLimitMiddleware,
  sourceRateLimitMiddleware,
} from "../v1/rate-limit";
import {
  JsonBodyTooLargeError,
  readJsonBodyWithLimit,
} from "../v1/request-body";
import {
  apiErrorResponseSchemaV2,
  entitlementGroupSchemaV2,
  entitlementGroupsResponseSchemaV2,
  entitlementRemovedResponseSchemaV2,
  promotionalGrantSchemaV2,
  promotionalGrantsResponseSchemaV2,
} from "./route-schemas";
import {
  commonErrorResponses,
  invalidInput,
  secretAdminSecurity,
  subscriptionRouteError,
  userIdParameter,
  validateUserId,
} from "./subscriptions";

// Entitlements a project defines over its products, and promotional grants
// that give one user an entitlement without a purchase. Secret key only.

const entitlements = new Hono<{
  Variables: { apiKey: string; apiKeyHash?: string };
}>();
// Covers the documented maximum in the worst encoding: 100 product ids of
// 256 characters JSON-escaped at 6 bytes each, plus a description.
const MAX_BODY_BYTES = 192 * 1024;

entitlements.use(
  "*",
  sourceRateLimitMiddleware(),
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  multiAxisRateLimitMiddleware(),
);

const json = (schema: Parameters<typeof resolver>[0]) => ({
  "application/json": { schema: resolver(schema) },
});
const notFound = {
  404: { description: "Not found", content: json(apiErrorResponseSchemaV2) },
};
const pathParam = (name: string) => ({
  in: "path" as const,
  name,
  required: true,
  schema: { type: "string" as const, maxLength: 256 },
});

export async function readObject(
  c: Context,
): Promise<Record<string, unknown> | Response> {
  let body: unknown;
  try {
    body = await readJsonBodyWithLimit(
      c.req.raw,
      MAX_BODY_BYTES,
      "Request body is too large",
    );
  } catch (error) {
    if (error instanceof JsonBodyTooLargeError) {
      return c.json(
        {
          errors: [
            { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large" },
          ],
        },
        413,
      );
    }
    return invalidInput(c, "Body is not JSON");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return invalidInput(c, "Body must be a JSON object");
  }
  return body as Record<string, unknown>;
}

// A grant for an undefined entitlement is a missing resource, not bad input.
function entitlementRouteError(
  c: Context,
  error: unknown,
  code: string,
  fallbackMessage: string,
): Response {
  const convexError = handleConvexError(error);
  if (convexError?.code === "NOT_FOUND") {
    return c.json({ errors: [convexError] }, 404);
  }
  return subscriptionRouteError(c, error, code, fallbackMessage);
}

export function optionalString(value: unknown): string | undefined | false {
  if (value === undefined) return undefined;
  return typeof value === "string" ? value : false;
}

entitlements.get(
  "/grants",
  describeRoute({
    operationId: "listPromotionalGrantsV2",
    description:
      "List one user's promotional grants: `active` holds every grant giving access now, and `grants` the full history newest first, one page at a time. Pass nextCursor as cursor for the next page.",
    security: secretAdminSecurity,
    parameters: [
      userIdParameter,
      {
        in: "query" as const,
        name: "cursor",
        required: false,
        schema: { type: "string" as const, maxLength: 4096 },
      },
    ],
    responses: {
      200: {
        description: "Grants",
        content: json(promotionalGrantsResponseSchemaV2),
      },
      ...commonErrorResponses,
    },
  }),
  async (c) => {
    const userId = validateUserId(c);
    if (typeof userId !== "string") return userId;
    const cursor = c.req.query("cursor");
    if (cursor !== undefined && (cursor === "" || cursor.length > 4096)) {
      return invalidInput(c, "cursor is invalid");
    }
    try {
      return c.json(
        await client.query(api.entitlements.query.listPromotionalGrants, {
          apiKey: c.var.apiKey,
          userId,
          ...(cursor === undefined ? {} : { cursor }),
        }),
      );
    } catch (error) {
      return subscriptionRouteError(
        c,
        error,
        "GRANTS_LIST_FAILED",
        "Grant lookup failed",
      );
    }
  },
);

entitlements.post(
  "/grants",
  describeRoute({
    operationId: "grantEntitlementV2",
    description:
      "Give a user a defined entitlement until expiresAt (epoch ms) without a purchase. It appears in the user's entitlements and emits no webhook.",
    security: secretAdminSecurity,
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["userId", "entitlement", "expiresAt"],
            properties: {
              userId: { type: "string", minLength: 1, maxLength: 256 },
              entitlement: { type: "string", minLength: 1, maxLength: 64 },
              expiresAt: { type: "integer" },
              reason: { type: "string", maxLength: 500 },
              requestId: {
                type: "string",
                minLength: 1,
                maxLength: 128,
                description:
                  "Your id for this request. A retry with the same id returns the grant already made, even if it was revoked since.",
              },
            },
            additionalProperties: false,
          },
        },
      },
    },
    responses: {
      ...notFound,
      201: {
        description: "Grant created",
        content: json(promotionalGrantSchemaV2),
      },
      ...commonErrorResponses,
    },
  }),
  async (c) => {
    const body = await readObject(c);
    if (body instanceof Response) return body;
    const reason = optionalString(body.reason);
    const requestId = optionalString(body.requestId);
    if (
      typeof body.userId !== "string" ||
      typeof body.entitlement !== "string" ||
      typeof body.expiresAt !== "number" ||
      reason === false ||
      requestId === false
    ) {
      return invalidInput(
        c,
        "userId and entitlement must be strings, expiresAt a number, and reason a string when present",
      );
    }
    try {
      const grant = await client.mutation(
        api.entitlements.mutation.grantEntitlement,
        {
          apiKey: c.var.apiKey,
          userId: body.userId,
          entitlement: body.entitlement,
          expiresAt: body.expiresAt,
          ...(reason === undefined ? {} : { reason }),
          ...(requestId === undefined ? {} : { requestId }),
        },
      );
      return c.json(grant, 201);
    } catch (error) {
      return entitlementRouteError(
        c,
        error,
        "GRANT_FAILED",
        "The grant could not be created",
      );
    }
  },
);

entitlements.delete(
  "/grants/:grantId",
  describeRoute({
    operationId: "revokePromotionalGrantV2",
    description:
      "Revoke a promotional grant: access ends now. Revoking an inactive grant returns it unchanged.",
    security: secretAdminSecurity,
    parameters: [pathParam("grantId")],
    responses: {
      200: {
        description: "Revoked grant",
        content: json(promotionalGrantSchemaV2),
      },
      ...notFound,
      ...commonErrorResponses,
    },
  }),
  async (c) => {
    const grantId = c.req.param("grantId");
    if (!grantId || grantId.length > 256) {
      return invalidInput(c, "grantId is invalid");
    }
    try {
      const grant = await client.mutation(
        api.entitlements.mutation.revokePromotionalGrant,
        { apiKey: c.var.apiKey, grantId },
      );
      if (!grant) {
        return c.json(
          { errors: [{ code: "NOT_FOUND", message: "Grant not found" }] },
          404,
        );
      }
      return c.json(grant);
    } catch (error) {
      return subscriptionRouteError(
        c,
        error,
        "GRANT_REVOKE_FAILED",
        "The grant could not be revoked",
      );
    }
  },
);

entitlements.get(
  "",
  describeRoute({
    operationId: "listEntitlementsV2",
    description:
      "List the project's entitlements and the products each covers.",
    security: secretAdminSecurity,
    responses: {
      200: {
        description: "Entitlements",
        content: json(entitlementGroupsResponseSchemaV2),
      },
      ...commonErrorResponses,
    },
  }),
  async (c) => {
    try {
      return c.json(
        await client.query(api.entitlements.query.listEntitlementGroups, {
          apiKey: c.var.apiKey,
        }),
      );
    } catch (error) {
      return subscriptionRouteError(
        c,
        error,
        "ENTITLEMENTS_LIST_FAILED",
        "Entitlement lookup failed",
      );
    }
  },
);

entitlements.put(
  "/:identifier",
  describeRoute({
    operationId: "setEntitlementV2",
    description:
      "Create or replace an entitlement. A user holds it while a subscription to any listed product is active, or while a grant covers it.",
    security: secretAdminSecurity,
    parameters: [pathParam("identifier")],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["productIds"],
            properties: {
              productIds: {
                type: "array",
                items: { type: "string", minLength: 1, maxLength: 256 },
                minItems: 1,
                maxItems: 100,
              },
              description: { type: "string", maxLength: 500 },
            },
            additionalProperties: false,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Saved entitlement",
        content: json(entitlementGroupSchemaV2),
      },
      ...commonErrorResponses,
    },
  }),
  async (c) => {
    const body = await readObject(c);
    if (body instanceof Response) return body;
    const description = optionalString(body.description);
    if (
      !Array.isArray(body.productIds) ||
      !body.productIds.every((id) => typeof id === "string") ||
      description === false
    ) {
      return invalidInput(
        c,
        "productIds must be an array of strings, and description a string when present",
      );
    }
    try {
      return c.json(
        await client.mutation(api.entitlements.mutation.setEntitlementGroup, {
          apiKey: c.var.apiKey,
          identifier: c.req.param("identifier"),
          productIds: body.productIds,
          ...(description === undefined ? {} : { description }),
        }),
      );
    } catch (error) {
      return subscriptionRouteError(
        c,
        error,
        "ENTITLEMENT_SAVE_FAILED",
        "The entitlement could not be saved",
      );
    }
  },
);

entitlements.delete(
  "/:identifier",
  describeRoute({
    operationId: "removeEntitlementV2",
    description:
      "Remove an entitlement definition. Existing grants keep their identifier until they expire or are revoked.",
    security: secretAdminSecurity,
    parameters: [pathParam("identifier")],
    responses: {
      200: {
        description: "Removed",
        content: json(entitlementRemovedResponseSchemaV2),
      },
      ...notFound,
      ...commonErrorResponses,
    },
  }),
  async (c) => {
    try {
      const { removed } = await client.mutation(
        api.entitlements.mutation.removeEntitlementGroup,
        { apiKey: c.var.apiKey, identifier: c.req.param("identifier") },
      );
      if (!removed) {
        return c.json(
          { errors: [{ code: "NOT_FOUND", message: "Entitlement not found" }] },
          404,
        );
      }
      return c.json({ removed: true });
    } catch (error) {
      return subscriptionRouteError(
        c,
        error,
        "ENTITLEMENT_REMOVE_FAILED",
        "The entitlement could not be removed",
      );
    }
  },
);

export { entitlements as entitlementRoutesV2 };
