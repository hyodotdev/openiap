import { Hono } from "hono";
import { describeRoute, resolver } from "hono-openapi";

import { api } from "@/convex";
import { client } from "../../convex";
import { subscriptionRouteError } from "../v2/subscriptions";
import { offeringsResponseSchema } from "../v2/route-schemas";
import { apiKeyMiddleware } from "./middleware";
import { multiAxisRateLimitMiddleware } from "./rate-limit";

// Apps read the project's offerings with the publishable key they ship;
// writes are secret-key routes under /v2/offerings.
const offerings = new Hono<{ Variables: { apiKey: string } }>();

offerings.get(
  "/",
  describeRoute({
    operationId: "listOfferings",
    description:
      "Read the project's offerings: named lists of packages, each naming the iOS and Android product to sell. `current` is the offering an app shows by default. Publishable or secret key.",
    responses: {
      200: {
        description: "Offerings",
        content: {
          "application/json": { schema: resolver(offeringsResponseSchema) },
        },
      },
    },
  }),
  apiKeyMiddleware,
  multiAxisRateLimitMiddleware(),
  async (c) => {
    c.header("Cache-Control", "private, no-store");
    c.header("Vary", "Authorization");
    try {
      return c.json(
        await client.query(api.offerings.query.listOfferings, {
          apiKey: c.var.apiKey,
        }),
      );
    } catch (error) {
      return subscriptionRouteError(
        c,
        error,
        "OFFERINGS_LOOKUP_FAILED",
        "Offerings lookup failed",
      );
    }
  },
);

export { offerings as offeringsRoutes };
