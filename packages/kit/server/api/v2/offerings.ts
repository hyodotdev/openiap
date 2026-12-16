import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";

import { api } from "@/convex";
import { client } from "../../convex";
import {
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
} from "../v1/middleware";
import {
  multiAxisRateLimitMiddleware,
  sourceRateLimitMiddleware,
} from "../v1/rate-limit";
import {
  entitlementRemovedResponseSchemaV2,
  offeringSchema,
} from "./route-schemas";
import { optionalString, readObject } from "./entitlements";
import {
  commonErrorResponses,
  invalidInput,
  secretAdminSecurity,
  subscriptionRouteError,
} from "./subscriptions";

const offerings = new Hono<{
  Variables: { apiKey: string; apiKeyHash?: string };
}>();

offerings.use(
  "*",
  sourceRateLimitMiddleware(),
  apiKeyMiddleware,
  secretAdminApiKeyMiddleware,
  multiAxisRateLimitMiddleware(),
);

type OfferingPackage = { identifier: string; ios?: string; android?: string };

const PACKAGE_KEYS = ["identifier", "ios", "android"];

function isPackage(value: unknown): value is OfferingPackage {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const pkg = value as Record<string, unknown>;
  return (
    typeof pkg.identifier === "string" &&
    Object.keys(pkg).every((key) => PACKAGE_KEYS.includes(key)) &&
    ["ios", "android"].every(
      (key) => pkg[key] === undefined || typeof pkg[key] === "string",
    )
  );
}

const identifierParam = {
  in: "path" as const,
  name: "identifier",
  required: true,
  schema: { type: "string" as const, maxLength: 64 },
};

offerings.put(
  "/:identifier",
  describeRoute({
    operationId: "setOfferingV2",
    description:
      "Create or replace an offering. Each package names the iOS and/or Android product to sell. `current: true` makes it the default apps read; the first offering is current until another is chosen.",
    security: secretAdminSecurity,
    parameters: [identifierParam],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["packages"],
            properties: {
              packages: {
                type: "array",
                minItems: 1,
                maxItems: 20,
                items: {
                  type: "object",
                  required: ["identifier"],
                  properties: {
                    identifier: { type: "string", maxLength: 64 },
                    ios: { type: "string", maxLength: 256 },
                    android: { type: "string", maxLength: 256 },
                  },
                  additionalProperties: false,
                },
              },
              description: { type: "string", maxLength: 500 },
              current: { type: "boolean" },
            },
            additionalProperties: false,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Saved offering",
        content: { "application/json": { schema: resolver(offeringSchema) } },
      },
      ...commonErrorResponses,
    },
  }),
  async (c) => {
    const body = await readObject(c);
    if (body instanceof Response) return body;
    const description = optionalString(body.description);
    if (!Array.isArray(body.packages) || !body.packages.every(isPackage)) {
      return invalidInput(
        c,
        "packages must be objects with a string identifier and optional ios and android product ids",
      );
    }
    if (description === false) {
      return invalidInput(c, "description must be a string");
    }
    if (body.current !== undefined && typeof body.current !== "boolean") {
      return invalidInput(c, "current must be a boolean");
    }
    const { current } = body;
    try {
      return c.json(
        await client.mutation(api.offerings.mutation.setOffering, {
          apiKey: c.var.apiKey,
          identifier: c.req.param("identifier"),
          packages: body.packages,
          ...(description === undefined ? {} : { description }),
          ...(current === undefined ? {} : { current }),
        }),
      );
    } catch (error) {
      return subscriptionRouteError(
        c,
        error,
        "OFFERING_SAVE_FAILED",
        "The offering could not be saved",
      );
    }
  },
);

offerings.delete(
  "/:identifier",
  describeRoute({
    operationId: "removeOfferingV2",
    description: "Remove an offering. Apps stop seeing it on their next read.",
    security: secretAdminSecurity,
    parameters: [identifierParam],
    responses: {
      200: {
        description: "Removed",
        content: {
          "application/json": {
            schema: resolver(entitlementRemovedResponseSchemaV2),
          },
        },
      },
      ...commonErrorResponses,
    },
  }),
  async (c) => {
    try {
      const { removed } = await client.mutation(
        api.offerings.mutation.removeOffering,
        {
          apiKey: c.var.apiKey,
          identifier: c.req.param("identifier"),
        },
      );
      if (!removed) {
        return c.json(
          { errors: [{ code: "NOT_FOUND", message: "Offering not found" }] },
          404,
        );
      }
      return c.json({ removed: true });
    } catch (error) {
      return subscriptionRouteError(
        c,
        error,
        "OFFERING_REMOVE_FAILED",
        "The offering could not be removed",
      );
    }
  },
);

export { offerings as offeringRoutesV2 };
