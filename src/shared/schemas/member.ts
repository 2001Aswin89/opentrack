import * as z from "zod/mini";

import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PERSON_NAME_MAX_LENGTH,
} from "./auth";

/**
 * Members and invitations (HLD 9, LLD-backend 4.9; TEST-PLAN S61). Roles are per workspace; the
 * guest role is reserved and not given out in v0.1.
 */

export const ROLES = ["owner", "admin", "member", "guest"] as const;
export type Role = (typeof ROLES)[number];

/** The roles an invite link or a role change can give; there is one owner. */
export const ASSIGNABLE_ROLES = ["admin", "member"] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const MemberSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Null where the data source keeps none (the demo's one person). */
  email: z.nullable(z.string()),
  role: z.enum(ROLES),
  joinedAt: z.string(),
});
export type Member = z.infer<typeof MemberSchema>;

export const InvitationSchema = z.object({
  id: z.string(),
  role: z.enum(ASSIGNABLE_ROLES),
  createdAt: z.string(),
  expiresAt: z.string(),
  /** Who made it, if they are still a member. */
  createdBy: z.nullable(z.object({ id: z.string(), name: z.string() })),
});
export type Invitation = z.infer<typeof InvitationSchema>;

/** What a link is for, shown before joining. */
export type InvitationStatus = { workspaceName: string; role: AssignableRole };

export const CreateInvitationInputSchema = z.strictObject({ role: z.enum(ASSIGNABLE_ROLES) });
export type CreateInvitationInput = z.input<typeof CreateInvitationInputSchema>;

export const UpdateMemberInputSchema = z.strictObject({ role: z.enum(ASSIGNABLE_ROLES) });
export type UpdateMemberInput = z.input<typeof UpdateMemberInputSchema>;

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+$/;

export const AcceptInvitationInputSchema = z.strictObject({
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(PERSON_NAME_MAX_LENGTH)),
  email: z
    .string()
    .check(z.trim(), z.toLowerCase(), z.maxLength(EMAIL_MAX_LENGTH), z.regex(EMAIL_SHAPE)),
  password: z.string().check(z.minLength(PASSWORD_MIN_LENGTH), z.maxLength(PASSWORD_MAX_LENGTH)),
});
export type AcceptInvitationInput = z.input<typeof AcceptInvitationInputSchema>;
