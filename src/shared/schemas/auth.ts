import * as z from "zod/mini";

/**
 * Sign-in and first-run setup (HLD 9, LLD-backend 4.2; TEST-PLAN S58). The limits are here so the
 * forms and the server agree. A password needs only a length (NIST SP 800-63B): no rules about
 * kinds of characters, and long passphrases are welcome.
 */

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 200;
export const PERSON_NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;
export const WORKSPACE_NAME_MAX_LENGTH = 100;
const SETUP_TOKEN_MAX_LENGTH = 200;

/** Something, an @, something: deliverability is not checked (there is no email sending yet). */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+$/;
const email = z
  .string()
  .check(z.trim(), z.toLowerCase(), z.maxLength(EMAIL_MAX_LENGTH), z.regex(EMAIL_SHAPE));
const password = z
  .string()
  .check(z.minLength(PASSWORD_MIN_LENGTH), z.maxLength(PASSWORD_MAX_LENGTH));

export const SetupInputSchema = z.strictObject({
  setupToken: z.string().check(z.trim(), z.minLength(1), z.maxLength(SETUP_TOKEN_MAX_LENGTH)),
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(PERSON_NAME_MAX_LENGTH)),
  email,
  password,
  workspaceName: z.string().check(z.trim(), z.minLength(1), z.maxLength(WORKSPACE_NAME_MAX_LENGTH)),
});
export type SetupInput = z.input<typeof SetupInputSchema>;

/** Sign-in checks only that something was typed: the length rules are for new passwords. */
export const SignInInputSchema = z.strictObject({
  email: z.string().check(z.trim(), z.toLowerCase(), z.minLength(1), z.maxLength(EMAIL_MAX_LENGTH)),
  password: z.string().check(z.minLength(1), z.maxLength(PASSWORD_MAX_LENGTH)),
});
export type SignInInput = z.input<typeof SignInInputSchema>;

export const ChangePasswordInputSchema = z.strictObject({
  currentPassword: z.string().check(z.minLength(1), z.maxLength(PASSWORD_MAX_LENGTH)),
  newPassword: password,
});
export type ChangePasswordInput = z.input<typeof ChangePasswordInputSchema>;

export type SetupStatus = { needsSetup: boolean; requiresToken: boolean };
