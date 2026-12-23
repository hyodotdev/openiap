import { useState, useEffect } from "react";
import { useMutation, useQuery } from "convex/react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "@/convex";
import type { Id } from "@/convex";
import { toast } from "sonner";
import { CustomDropdown } from "../../../components/CustomDropdown";
import { ButtonPrimary } from "@/components/ButtonPrimary";
import { OrganizationPendingInvitations } from "@/components/OrganizationPendingInvitations";
import { ErrorCode } from "../../../../convex/utils/errors";
import { appErrorCode } from "@/lib/appError";
import {
  ASSIGNABLE_ROLE_OPTIONS,
  ORGANIZATION_ROLE_LABELS,
  type AssignableRole,
} from "@/lib/organizationRoles";
import type { OrganizationRole } from "../../../../convex/organizations/roles";
import {
  Building2,
  Users,
  Plus,
  Crown,
  Shield,
  User,
  Eye,
  Trash2,
  Save,
} from "lucide-react";

type OrganizationMember = {
  userId: Id<"users">;
  email: string | null;
  name: string | null;
  role: OrganizationRole;
  joinedAt?: number | null;
};

export default function OrganizationSettings() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const navigate = useNavigate();
  const loggedInUser = useQuery(api.auth.loggedInUser);
  const currentOrg = useQuery(
    api.organizations.query.getOrganizationBySlug,
    orgSlug ? { slug: orgSlug } : "skip",
  );
  const membersQuery = useQuery(
    api.organizations.query.getOrganizationMembers,
    currentOrg ? { organizationId: currentOrg._id } : "skip",
  ) as OrganizationMember[] | undefined;
  const members = membersQuery ?? [];

  const updateOrganization = useMutation(
    api.organizations.mutation.updateOrganization,
  );
  const inviteMember = useMutation(api.organizations.mutation.inviteMember);
  const removeMember = useMutation(api.organizations.mutation.removeMember);
  const updateMemberRole = useMutation(
    api.organizations.mutation.updateMemberRole,
  );
  const [isEditing, setIsEditing] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<AssignableRole>("member");
  const [isInviting, setIsInviting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Initialize form when organization loads
  const currentOrgId = currentOrg?._id;
  const currentOrgName = currentOrg?.name;
  useEffect(() => {
    if (currentOrgId && currentOrgName !== undefined) {
      setOrgName(currentOrgName);
    }
  }, [currentOrgId, currentOrgName]);

  const handleUpdateOrganization = async () => {
    if (!currentOrg) return;

    setIsSaving(true);
    try {
      await updateOrganization({
        organizationId: currentOrg._id,
        name: orgName.trim() || undefined,
      });
      toast.success("Organization updated successfully");
      setIsEditing(false);
    } catch {
      toast.error("Failed to update organization");
    } finally {
      setIsSaving(false);
    }
  };

  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !inviteEmail.trim() ||
      !currentOrg ||
      !validateEmail(inviteEmail.trim())
    )
      return;

    setIsInviting(true);
    try {
      await inviteMember({
        organizationId: currentOrg._id,
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      toast.success("Invitation sent. They must accept before joining.");
      setInviteEmail("");
      setInviteRole("member");
    } catch (error: unknown) {
      switch (appErrorCode(error)) {
        case ErrorCode.USER_NOT_REGISTERED:
          toast.error(
            "No IAPKit account for that email. Ask them to sign up at kit.openiap.dev, then invite them again.",
          );
          break;
        case ErrorCode.USER_ALREADY_MEMBER:
          toast.error("This user is already a member of this organization.");
          break;
        case ErrorCode.INSUFFICIENT_PERMISSIONS:
          toast.error("You don't have permission to perform this action.");
          break;
        default:
          toast.error("Failed to invite member");
      }
    } finally {
      setIsInviting(false);
    }
  };

  const handleRemoveMember = async (userId: Id<"users">, userName: string) => {
    if (!currentOrg) return;

    const leaving = userId === loggedInUser?._id;
    if (
      !confirm(
        leaving
          ? `Leave ${currentOrg.name}?`
          : `Are you sure you want to remove ${userName} from the organization?`,
      )
    ) {
      return;
    }

    try {
      await removeMember({
        organizationId: currentOrg._id,
        userId,
      });
      toast.success(
        leaving ? "You left the organization" : "Member removed successfully",
      );
      if (leaving) void navigate("/", { replace: true });
    } catch (error: unknown) {
      switch (appErrorCode(error)) {
        case ErrorCode.INSUFFICIENT_PERMISSIONS:
          toast.error("You don't have permission to perform this action.");
          break;
        case ErrorCode.CANNOT_REMOVE_OWNER:
          toast.error("Cannot remove the last owner of the organization.");
          break;
        default:
          toast.error("Failed to remove member");
      }
    }
  };

  const handleRoleChange = async (
    userId: Id<"users">,
    role: AssignableRole,
  ) => {
    if (!currentOrg) return;
    try {
      await updateMemberRole({ organizationId: currentOrg._id, userId, role });
      toast.success(`Role changed to ${ORGANIZATION_ROLE_LABELS[role]}`);
    } catch (error: unknown) {
      toast.error(
        appErrorCode(error) === ErrorCode.INSUFFICIENT_PERMISSIONS
          ? "You don't have permission to perform this action."
          : "Failed to change role",
      );
    }
  };

  if (!currentOrg) {
    return (
      <div className="container max-w-4xl mx-auto py-8">
        <div className="text-center py-16">
          <p className="text-muted-foreground">{"No organization selected"}</p>
        </div>
      </div>
    );
  }

  const canEdit = currentOrg.role === "owner" || currentOrg.role === "admin";
  const lastOwner =
    currentOrg.role === "owner" &&
    members.filter((member) => member.role === "owner").length <= 1;

  return (
    <div className="container max-w-4xl mx-auto py-8">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 bg-primary/10 rounded flex items-center justify-center">
          <Building2 className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h1 className="text-3xl font-bold">{"Organization Settings"}</h1>
          <p className="text-muted-foreground">
            {"Manage your organization and team members"}
          </p>
        </div>
      </div>

      {/* Organization Details */}
      <div className="bg-card rounded border border-border p-6 mb-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">{"Organization Details"}</h2>
          {canEdit && !isEditing && (
            <button
              onClick={() => setIsEditing(true)}
              className="px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-colors"
            >
              {"Edit"}
            </button>
          )}
        </div>

        {isEditing ? (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">
                {"Organization Name"}
              </label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full px-3 py-2 bg-background border border-border rounded focus:outline-none focus:ring-2 focus:ring-primary/20"
                placeholder={"Example Inc."}
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <ButtonPrimary
                type="button"
                onClick={() => {
                  void handleUpdateOrganization();
                }}
                loading={isSaving}
                disabled={isSaving}
              >
                {isSaving ? (
                  "Saving..."
                ) : (
                  <>
                    {"Save Changes"}
                    <Save className="w-4 h-4" />
                  </>
                )}
              </ButtonPrimary>
              <button
                onClick={() => {
                  setIsEditing(false);
                  setOrgName(currentOrg.name);
                }}
                className="btn-ghost"
              >
                {"Cancel"}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="text-sm text-muted-foreground">{"Name"}</p>
              <p className="font-medium">{currentOrg.name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{"URL"}</p>
              <p>
                <a
                  href={`https://kit.openiap.dev/${currentOrg.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link"
                >
                  kit.openiap.dev/{currentOrg.slug}
                </a>
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{"Your Role"}</p>
              <div className="flex items-center gap-2">
                <RoleBadge role={currentOrg.role} className="font-medium" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Team Members */}
      <div className="bg-card rounded border border-border p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5" />
            <h2 className="text-lg font-semibold">{"Team Members"}</h2>
            <span className="text-sm text-muted-foreground">
              ({members.length})
            </span>
          </div>
        </div>

        {loggedInUser ? (
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="btn-secondary"
              disabled={lastOwner}
              onClick={() =>
                void handleRemoveMember(loggedInUser._id, "yourself")
              }
            >
              Leave organization
            </button>
            {lastOwner ? (
              <p className="text-sm text-muted-foreground">
                Another owner must remain before you can leave.
              </p>
            ) : null}
          </div>
        ) : null}

        {canEdit ? (
          <OrganizationPendingInvitations organizationId={currentOrg._id} />
        ) : null}

        {/* Invite Form */}
        {canEdit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleInviteMember(e);
            }}
            className="mb-6 p-4 bg-muted rounded border border-border"
          >
            <h3 className="font-medium mb-1">{"Invite New Member"}</h3>
            <p className="text-sm text-muted-foreground mb-3">
              {
                "Invite an existing IAPKit account by email. They choose Accept or Decline in their dashboard; access starts only after acceptance. Invitations expire after seven days."
              }
            </p>
            <div className="flex flex-wrap gap-3">
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="min-w-0 flex-1 px-3 py-2 bg-background border border-border rounded focus:outline-none focus:ring-2 focus:ring-primary/20"
                placeholder={"member@example.com"}
                required
              />
              <CustomDropdown
                value={inviteRole}
                onChange={(value) => setInviteRole(value as AssignableRole)}
                options={ASSIGNABLE_ROLE_OPTIONS}
              />
              <button
                type="submit"
                disabled={
                  isInviting ||
                  !inviteEmail.trim() ||
                  !validateEmail(inviteEmail.trim())
                }
                className="btn-primary"
              >
                {isInviting ? (
                  "Inviting..."
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    {"Invite"}
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Members List */}
        <div className="space-y-3">
          {members.map((member) => {
            const nameInitial =
              member.name && member.name.trim().length > 0
                ? member.name.trim().charAt(0).toUpperCase()
                : null;
            const fallbackInitial =
              !nameInitial && member.email && member.email.trim().length > 0
                ? member.email.trim().charAt(0).toUpperCase()
                : null;
            const displayInitial = nameInitial || fallbackInitial;

            return (
              <div
                key={member.userId}
                className="contained-action-card p-3 bg-card rounded border border-border hover:bg-muted/50 transition-colors"
              >
                <div className="contained-action-card__content gap-3">
                  <div className="w-10 h-10 shrink-0 bg-muted rounded-full flex items-center justify-center">
                    {displayInitial ? (
                      <span className="text-sm font-semibold text-primary">
                        {displayInitial}
                      </span>
                    ) : (
                      <User className="w-5 h-5" />
                    )}
                  </div>
                  <div className="contained-action-card__text">
                    <p className="font-medium">
                      {member.name || "Unknown User"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {member.email || "No email"}
                    </p>
                  </div>
                </div>
                <div className="contained-action-card__actions gap-3">
                  {canEdit &&
                  member.role !== "owner" &&
                  member.userId !== loggedInUser?._id ? (
                    <CustomDropdown
                      value={member.role}
                      onChange={(value) => {
                        void handleRoleChange(
                          member.userId,
                          value as AssignableRole,
                        );
                      }}
                      options={ASSIGNABLE_ROLE_OPTIONS}
                    />
                  ) : (
                    <RoleBadge role={member.role} className="text-sm" />
                  )}
                  {canEdit && member.role !== "owner" && (
                    <button
                      onClick={() => {
                        void handleRemoveMember(
                          member.userId,
                          member.name || "Unknown User",
                        );
                      }}
                      className="p-1 hover:bg-muted rounded transition-colors text-destructive"
                      title={"Remove member"}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const ROLE_ICONS: Record<OrganizationRole, typeof User> = {
  owner: Crown,
  admin: Shield,
  member: User,
  viewer: Eye,
};

function RoleBadge({
  role,
  className,
}: {
  role: OrganizationRole;
  className: string;
}) {
  const Icon = ROLE_ICONS[role];
  return (
    <span className="flex items-center gap-1">
      <Icon
        className={`w-4 h-4 ${
          role === "owner"
            ? "text-amber-500"
            : role === "admin"
              ? "text-blue-500"
              : "text-muted-foreground"
        }`}
      />
      <span className={className}>{ORGANIZATION_ROLE_LABELS[role]}</span>
    </span>
  );
}
