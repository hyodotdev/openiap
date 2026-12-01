import { v, type Infer } from "convex/values";

// "member" is shown as Editor; the stored value predates the viewer role.
export const organizationRoleValidator = v.union(
  v.literal("owner"),
  v.literal("admin"),
  v.literal("member"),
  v.literal("viewer"),
);

export type OrganizationRole = Infer<typeof organizationRoleValidator>;

/** Owners and admins manage members, keys, store credentials and webhooks. */
export function isOrganizationAdmin(role: OrganizationRole): boolean {
  return role === "owner" || role === "admin";
}

/** Everyone but a viewer may create projects and change products. */
export function canEditProjects(role: OrganizationRole): boolean {
  return role !== "viewer";
}
