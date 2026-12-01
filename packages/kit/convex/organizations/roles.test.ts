import { describe, expect, it } from "vitest";

import type { Id } from "../_generated/dataModel";
import { create as registeredCreateApiKey } from "../apiKeys/mutation";
import { canManage as registeredCanManageDestinations } from "../commerce/destinations";
import { enqueueProductSync as registeredEnqueueSync } from "../products/jobs";
import {
  saveProductClientPayloadDraft as registeredSaveDraft,
  upsertProduct as registeredUpsertProduct,
} from "../products/mutation";
import { canReadRawStoreEvidence } from "../projects/helpers";
import { getProjectByApiKey as registeredGetProjectByApiKey } from "../projects/internal";
import {
  createProject as registeredCreateProject,
  updateProject as registeredUpdateProject,
} from "../projects/mutation";
import { MemoryDb, memoryCtx, seedProject } from "../test.memoryDb";
import { testableFunction } from "../test.setup";
import { SESSION_PROJECT_PREFIX } from "../utils/helpers";
import { updateMemberRole as registeredUpdateMemberRole } from "./mutation";
import type { OrganizationRole } from "./roles";

const createApiKey = testableFunction(registeredCreateApiKey);
const canManageDestinations = testableFunction(registeredCanManageDestinations);
const enqueueSync = testableFunction(registeredEnqueueSync);
const saveDraft = testableFunction(registeredSaveDraft);
const upsertProduct = testableFunction(registeredUpsertProduct);
const createProject = testableFunction(registeredCreateProject);
const updateProject = testableFunction(registeredUpdateProject);
const updateMemberRole = testableFunction(registeredUpdateMemberRole);
const getProjectByApiKey = testableFunction(registeredGetProjectByApiKey);

const ORG_ID = "organizations_1" as Id<"organizations">;
const PROJECT_ID = "projects_1" as Id<"projects">;

function signedIn(role: OrganizationRole) {
  const db = new MemoryDb();
  seedProject(db, role);
  return { db, ctx: memoryCtx(db, "users_1") };
}

const PRODUCT = {
  projectId: PROJECT_ID,
  productId: "premium",
  platform: "IOS" as const,
  type: "NonConsumable" as const,
  title: "Premium",
};

describe("viewer role", () => {
  it("changes nothing in a project", async () => {
    const { db, ctx } = signedIn("viewer");

    await expect(upsertProduct._handler(ctx, PRODUCT)).rejects.toThrow(
      "Viewers cannot change products",
    );
    await expect(
      saveDraft._handler(ctx, {
        projectId: PROJECT_ID,
        platform: "IOS",
        productId: "premium",
        format: "json",
        body: "{}",
      }),
    ).rejects.toThrow("Viewers cannot change client payloads");
    await expect(
      enqueueSync._handler(ctx, { projectId: PROJECT_ID, platform: "IOS" }),
    ).rejects.toThrow("Viewers cannot sync products");
    await expect(
      updateProject._handler(ctx, { projectId: PROJECT_ID, name: "Renamed" }),
    ).rejects.toThrow("INSUFFICIENT_PERMISSIONS");
    await expect(
      createProject._handler(ctx, { organizationId: ORG_ID, name: "New" }),
    ).rejects.toThrow("INSUFFICIENT_PERMISSIONS");

    expect(db.rows("products")).toHaveLength(0);
    expect(db.rows("productSyncJobs")).toHaveLength(0);
    expect(db.rows("projects")).toHaveLength(1);
  });

  // Admin checks used to deny only "member", which a new role would pass.
  it("gets no admin access", async () => {
    const { db, ctx } = signedIn("viewer");

    await expect(
      createApiKey._handler(ctx, {
        projectId: PROJECT_ID,
        name: "Server",
        keyType: "secret",
      }),
    ).rejects.toThrow("INSUFFICIENT_PERMISSIONS");
    await expect(
      canManageDestinations._handler(ctx, { projectId: PROJECT_ID }),
    ).resolves.toBe(false);
    expect(canReadRawStoreEvidence("viewer")).toBe(false);
    expect(db.rows("apiKeys")).toHaveLength(0);
  });

  // `openiap kit purchases verify --project` reaches verify with a session key.
  it("cannot verify purchases from a CLI session", async () => {
    const viewer = signedIn("viewer");
    const editor = signedIn("member");
    const args = { apiKey: `${SESSION_PROJECT_PREFIX}${PROJECT_ID}` };

    await expect(getProjectByApiKey._handler(viewer.ctx, args)).rejects.toThrow(
      "Viewers cannot verify purchases",
    );
    await expect(
      getProjectByApiKey._handler(editor.ctx, args),
    ).resolves.toMatchObject({ _id: PROJECT_ID });
  });

  it("leaves editors able to change products", async () => {
    const { db, ctx } = signedIn("member");

    await upsertProduct._handler(ctx, PRODUCT);

    expect(db.rows("products")).toHaveLength(1);
  });
});

describe("updateMemberRole", () => {
  function seedOrg(callerRole: OrganizationRole) {
    const db = new MemoryDb();
    db.seed("organizations", { _id: "organizations_1" });
    for (const [userId, role] of [
      ["users_1", callerRole],
      ["users_owner", "owner"],
      ["users_admin", "admin"],
      ["users_editor", "member"],
    ] as const)
      db.seed("organizationMembers", {
        organizationId: "organizations_1",
        userId,
        role,
      });
    const roleOf = (userId: string) =>
      db.rows("organizationMembers").find((row) => row.userId === userId)?.role;
    return { db, ctx: memoryCtx(db, "users_1"), roleOf };
  }

  const change = (userId: string, role: "admin" | "member" | "viewer") => ({
    organizationId: ORG_ID,
    userId: userId as Id<"users">,
    role,
  });

  it("lets an admin make an editor a viewer", async () => {
    const { ctx, roleOf } = seedOrg("admin");

    await updateMemberRole._handler(ctx, change("users_editor", "viewer"));

    expect(roleOf("users_editor")).toBe("viewer");
  });

  it("refuses the caller's own role, an owner's, and a non-admin caller", async () => {
    const admin = seedOrg("admin");
    await expect(
      updateMemberRole._handler(admin.ctx, change("users_1", "viewer")),
    ).rejects.toThrow("CANNOT_UPDATE_OWN_ROLE");
    await expect(
      updateMemberRole._handler(admin.ctx, change("users_owner", "viewer")),
    ).rejects.toThrow("INSUFFICIENT_PERMISSIONS");
    expect(admin.roleOf("users_owner")).toBe("owner");

    const editor = seedOrg("member");
    await expect(
      updateMemberRole._handler(editor.ctx, change("users_editor", "admin")),
    ).rejects.toThrow("INSUFFICIENT_PERMISSIONS");
    expect(editor.roleOf("users_editor")).toBe("member");
  });

  it("ends the connectors a demoted admin approved", async () => {
    const { db, ctx } = seedOrg("owner");
    db.seed("oauthGrants", {
      userId: "users_admin",
      organizationId: "organizations_1",
      projectId: "projects_1",
    });

    await updateMemberRole._handler(ctx, change("users_admin", "member"));

    expect(db.rows("oauthGrants")).toHaveLength(0);
  });
});
