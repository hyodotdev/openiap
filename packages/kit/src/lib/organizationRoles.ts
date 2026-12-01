import type { OrganizationRole } from "../../convex/organizations/roles";

export type AssignableRole = Exclude<OrganizationRole, "owner">;

export const ORGANIZATION_ROLE_LABELS: Record<OrganizationRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Editor",
  viewer: "Viewer",
};

export const ASSIGNABLE_ROLE_OPTIONS: {
  value: AssignableRole;
  label: string;
}[] = [
  { value: "member", label: "Editor" },
  { value: "viewer", label: "Viewer" },
  { value: "admin", label: "Admin" },
];
