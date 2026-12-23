import { assertCliScope } from "../cli/scope";
import { mutation } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { revokeMemberGrants } from "../oauth/grants";
import { SPONSOR_CTA_THRESHOLD } from "../plans";
import { createError, ErrorCode } from "../utils/errors";
import { organizationInviteRoleValidator } from "../utils/validation";
import { isOrganizationAdmin } from "./roles";
import { RESERVED_ORG_SLUGS } from "./reservedSlugs";

// Helper to generate URL-friendly slug
function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 50);
}

export const createOrganization = mutation({
  args: {
    name: v.string(),
    slug: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "admin");
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw createError(ErrorCode.NOT_AUTHENTICATED);
    }

    // Generate slug if not provided, or validate user-provided slug
    let slug = args.slug || generateSlug(args.name);

    // Validate slug format if user-provided
    if (args.slug) {
      // Ensure slug only contains lowercase letters, numbers, and hyphens
      slug = args.slug
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
      if (!slug) {
        slug = generateSlug(args.name);
      }
    }

    // A name with no Latin letters or digits leaves nothing for the URL.
    slug ||= `org-${Math.random().toString(36).slice(2, 8)}`;

    // A random suffix on collision or a reserved route path, not a slug-1,
    // slug-2 scan. The retry covers two concurrent creates drawing the same
    // suffix, since Convex has no unique indexes.
    const SLUG_RETRY_LIMIT = 5;
    let finalSlug = slug;
    let attempt = 0;
    while (attempt < SLUG_RETRY_LIMIT) {
      const taken =
        RESERVED_ORG_SLUGS.has(finalSlug) ||
        (await ctx.db
          .query("organizations")
          .withIndex("by_slug", (q) => q.eq("slug", finalSlug))
          .first()) !== null;
      if (!taken) {
        break;
      }
      const randomSuffix = Math.random().toString(36).slice(2, 8);
      finalSlug = `${slug}-${randomSuffix}`;
      attempt++;
    }
    if (attempt >= SLUG_RETRY_LIMIT) {
      throw createError(ErrorCode.SLUG_NOT_AVAILABLE);
    }

    const now = Date.now();

    // Create organization
    const organizationId = await ctx.db.insert("organizations", {
      name: args.name,
      slug: finalSlug,
      monthlyRequestCount: 0,
      // Display-only threshold that powers the dashboard's sponsor
      // CTA; the verification path does not enforce this value.
      monthlyRequestLimit: SPONSOR_CTA_THRESHOLD,
      createdAt: now,
      updatedAt: now,
    });

    // Add creator as owner
    await ctx.db.insert("organizationMembers", {
      organizationId,
      userId,
      role: "owner",
      joinedAt: now,
      updatedAt: now,
    });

    // Update user's current organization
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (profile) {
      await ctx.db.patch(profile._id, {
        currentOrganizationId: organizationId,
        updatedAt: now,
      });
    }

    return { organizationId, slug: finalSlug };
  },
});

export const updateOrganization = mutation({
  args: {
    organizationId: v.id("organizations"),
    name: v.optional(v.string()),
    // Retired billing options, accepted and ignored so published CLI builds
    // keep working.
    billingEmail: v.optional(v.string()),
    taxId: v.optional(v.union(v.string(), v.null())),
    taxIdType: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "admin");
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw createError(ErrorCode.NOT_AUTHENTICATED);
    }

    // Check if user is owner or admin
    const membership = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q.eq("organizationId", args.organizationId).eq("userId", userId),
      )
      .first();

    if (
      !membership ||
      (membership.role !== "owner" && membership.role !== "admin")
    ) {
      throw createError(ErrorCode.INSUFFICIENT_PERMISSIONS);
    }

    const updates: Partial<Doc<"organizations">> = {
      updatedAt: Date.now(),
    };

    if (args.name !== undefined) updates.name = args.name;

    await ctx.db.patch(args.organizationId, updates);
  },
});

export const inviteMember = mutation({
  args: {
    organizationId: v.id("organizations"),
    email: v.string(),
    role: organizationInviteRoleValidator,
  },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "admin");
    const userId = await getAuthUserId(ctx);
    if (!userId) throw createError(ErrorCode.NOT_AUTHENTICATED);
    const membership = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q.eq("organizationId", args.organizationId).eq("userId", userId),
      )
      .first();
    if (!membership || !["owner", "admin"].includes(membership.role))
      throw createError(ErrorCode.INSUFFICIENT_PERMISSIONS);
    const organization = await ctx.db.get(args.organizationId);
    if (!organization || organization.pendingDeletion)
      throw createError(ErrorCode.ORGANIZATION_NOT_FOUND);
    const invitedUser = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", args.email.trim()))
      .first();
    if (!invitedUser) throw createError(ErrorCode.USER_NOT_REGISTERED);
    const existingMembership = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q
          .eq("organizationId", args.organizationId)
          .eq("userId", invitedUser._id),
      )
      .first();
    if (existingMembership) throw createError(ErrorCode.USER_ALREADY_MEMBER);
    const pending = await ctx.db
      .query("organizationInvitations")
      .withIndex("by_org_and_user", (q) =>
        q
          .eq("organizationId", args.organizationId)
          .eq("userId", invitedUser._id),
      )
      .first();
    const now = Date.now();
    const invitation = {
      organizationId: args.organizationId,
      userId: invitedUser._id,
      invitedBy: userId,
      role: args.role,
      expiresAt: now + 7 * 24 * 60 * 60 * 1000,
      createdAt: now,
    };
    if (pending) await ctx.db.delete(pending._id);
    await ctx.db.insert("organizationInvitations", invitation);
  },
});

export const respondToInvitation = mutation({
  args: {
    invitationId: v.id("organizationInvitations"),
    accept: v.boolean(),
  },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "admin");
    const userId = await getAuthUserId(ctx);
    if (!userId) throw createError(ErrorCode.NOT_AUTHENTICATED);
    const invitation = await ctx.db.get(args.invitationId);
    if (!invitation || invitation.userId !== userId)
      throw createError(ErrorCode.NOT_AUTHORIZED);
    if (!args.accept) {
      await ctx.db.delete(invitation._id);
      return null;
    }
    if (invitation.expiresAt <= Date.now())
      throw createError(
        ErrorCode.INVALID_INPUT,
        "This invitation has expired.",
      );
    const organization = await ctx.db.get(invitation.organizationId);
    const inviter = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q
          .eq("organizationId", invitation.organizationId)
          .eq("userId", invitation.invitedBy),
      )
      .first();
    if (
      !organization ||
      organization.pendingDeletion ||
      !inviter ||
      !["owner", "admin"].includes(inviter.role)
    )
      throw createError(ErrorCode.NOT_AUTHORIZED);
    const membership = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q.eq("organizationId", invitation.organizationId).eq("userId", userId),
      )
      .first();
    if (!membership) {
      const now = Date.now();
      await ctx.db.insert("organizationMembers", {
        organizationId: invitation.organizationId,
        userId,
        role: invitation.role,
        joinedAt: now,
        updatedAt: now,
      });
    }
    await ctx.db.delete(invitation._id);
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (profile)
      await ctx.db.patch(profile._id, {
        currentOrganizationId: organization._id,
        updatedAt: Date.now(),
      });
    return { organizationId: organization._id, slug: organization.slug };
  },
});

export const cancelInvitation = mutation({
  args: { invitationId: v.id("organizationInvitations") },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "admin");
    const userId = await getAuthUserId(ctx);
    if (!userId) throw createError(ErrorCode.NOT_AUTHENTICATED);
    const invitation = await ctx.db.get(args.invitationId);
    if (!invitation) throw createError(ErrorCode.NOT_AUTHORIZED);
    const membership = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q.eq("organizationId", invitation.organizationId).eq("userId", userId),
      )
      .first();
    if (!membership || !["owner", "admin"].includes(membership.role))
      throw createError(ErrorCode.INSUFFICIENT_PERMISSIONS);
    await ctx.db.delete(invitation._id);
  },
});

export const removeMember = mutation({
  args: {
    organizationId: v.id("organizations"),
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "admin");
    const currentUserId = await getAuthUserId(ctx);
    if (!currentUserId) {
      throw createError(ErrorCode.NOT_AUTHENTICATED);
    }

    // Members may leave; removing someone else requires an owner or admin.
    const currentUserMembership = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q.eq("organizationId", args.organizationId).eq("userId", currentUserId),
      )
      .first();

    if (
      !currentUserMembership ||
      (currentUserId !== args.userId &&
        currentUserMembership.role !== "owner" &&
        currentUserMembership.role !== "admin")
    ) {
      throw createError(ErrorCode.INSUFFICIENT_PERMISSIONS);
    }

    // Get the membership to remove
    const membershipToRemove = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q.eq("organizationId", args.organizationId).eq("userId", args.userId),
      )
      .first();

    if (!membershipToRemove) {
      throw createError(ErrorCode.NOT_ORGANIZATION_MEMBER);
    }

    // Only an owner may remove an owner, and never the last one.
    if (membershipToRemove.role === "owner") {
      if (currentUserMembership.role !== "owner") {
        throw createError(ErrorCode.INSUFFICIENT_PERMISSIONS);
      }
      const owners = await ctx.db
        .query("organizationMembers")
        .withIndex("by_organization", (q) =>
          q.eq("organizationId", args.organizationId),
        )
        .filter((q) => q.eq(q.field("role"), "owner"))
        .collect();

      if (owners.length === 1) {
        throw createError(ErrorCode.CANNOT_REMOVE_OWNER);
      }
    }

    await ctx.db.delete(membershipToRemove._id);
    await revokeMemberGrants(ctx, args.userId, args.organizationId);
    if (currentUserId === args.userId) {
      const profile = await ctx.db
        .query("userProfiles")
        .withIndex("by_user", (q) => q.eq("userId", currentUserId))
        .first();
      if (profile?.currentOrganizationId === args.organizationId) {
        const next = await ctx.db
          .query("organizationMembers")
          .withIndex("by_user", (q) => q.eq("userId", currentUserId))
          .first();
        await ctx.db.patch(profile._id, {
          currentOrganizationId: next?.organizationId,
          updatedAt: Date.now(),
        });
      }
    }
  },
});

// Owners and admins change anyone's role but their own and an owner's.
export const updateMemberRole = mutation({
  args: {
    organizationId: v.id("organizations"),
    userId: v.id("users"),
    role: organizationInviteRoleValidator,
  },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "admin");
    const currentUserId = await getAuthUserId(ctx);
    if (!currentUserId) throw createError(ErrorCode.NOT_AUTHENTICATED);
    if (currentUserId === args.userId)
      throw createError(ErrorCode.CANNOT_UPDATE_OWN_ROLE);
    const currentUserMembership = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q.eq("organizationId", args.organizationId).eq("userId", currentUserId),
      )
      .first();
    if (
      !currentUserMembership ||
      !isOrganizationAdmin(currentUserMembership.role)
    )
      throw createError(ErrorCode.INSUFFICIENT_PERMISSIONS);
    const target = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q.eq("organizationId", args.organizationId).eq("userId", args.userId),
      )
      .first();
    if (!target) throw createError(ErrorCode.NOT_ORGANIZATION_MEMBER);
    if (target.role === "owner")
      throw createError(ErrorCode.INSUFFICIENT_PERMISSIONS);
    if (target.role === args.role) return;
    await ctx.db.patch(target._id, { role: args.role, updatedAt: Date.now() });
    // Connectors this member approved act with admin rights.
    if (!isOrganizationAdmin(args.role))
      await revokeMemberGrants(ctx, args.userId, args.organizationId);
  },
});

export const switchOrganization = mutation({
  args: {
    organizationId: v.id("organizations"),
  },
  handler: async (ctx, args) => {
    await assertCliScope(ctx, "admin");
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw createError(ErrorCode.NOT_AUTHENTICATED);
    }

    // Check if user is a member
    const membership = await ctx.db
      .query("organizationMembers")
      .withIndex("by_org_and_user", (q) =>
        q.eq("organizationId", args.organizationId).eq("userId", userId),
      )
      .first();

    if (!membership) {
      throw createError(ErrorCode.NOT_ORGANIZATION_MEMBER);
    }

    // Update user's current organization
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (profile && profile.currentOrganizationId !== args.organizationId) {
      await ctx.db.patch(profile._id, {
        currentOrganizationId: args.organizationId,
        updatedAt: Date.now(),
      });
    }
  },
});
