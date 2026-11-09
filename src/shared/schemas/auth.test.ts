import { describe, expect, it } from "vitest";

import { isAppError } from "../errors";
import { parseOrThrow } from "../validation";

import { ChangePasswordInputSchema, SetupInputSchema, SignInInputSchema } from "./auth";

/** The input rules setup, sign-in and a new password share with their forms (TEST-PLAN S58-04). */

const setup = {
  setupToken: " token-from-the-log ",
  name: " Asha Menon ",
  email: "  Owner@Example.COM ",
  password: "a long enough passphrase",
  workspaceName: " Malabar Bakes ",
};

const fieldsOf = (run: () => unknown): string[] => {
  try {
    run();
  } catch (error) {
    if (isAppError(error)) return error.fieldErrors.map((field) => field.path);
    throw error;
  }
  return [];
};

describe("S58-04 setup and sign-in input", () => {
  it("trims names and tokens and lower-cases the email; the password is kept as typed", () => {
    expect(parseOrThrow(SetupInputSchema, setup)).toEqual({
      setupToken: "token-from-the-log",
      name: "Asha Menon",
      email: "owner@example.com",
      password: "a long enough passphrase",
      workspaceName: "Malabar Bakes",
    });
  });

  it("names each missing or wrong field", () => {
    expect(fieldsOf(() => parseOrThrow(SetupInputSchema, {})).sort()).toEqual([
      "email",
      "name",
      "password",
      "setupToken",
      "workspaceName",
    ]);
    expect(fieldsOf(() => parseOrThrow(SetupInputSchema, { ...setup, password: "short" }))).toEqual(
      ["password"],
    );
    expect(
      fieldsOf(() => parseOrThrow(SetupInputSchema, { ...setup, email: "no-at-sign" })),
    ).toEqual(["email"]);
    expect(fieldsOf(() => parseOrThrow(SetupInputSchema, { ...setup, extra: 1 }))).not.toEqual([]);
  });

  it("asks only that something was typed to sign in, and needs 10 characters for a new password", () => {
    expect(parseOrThrow(SignInInputSchema, { email: " A@B.C ", password: "x" })).toEqual({
      email: "a@b.c",
      password: "x",
    });
    expect(
      fieldsOf(() =>
        parseOrThrow(ChangePasswordInputSchema, {
          currentPassword: "old",
          newPassword: "123456789",
        }),
      ),
    ).toEqual(["newPassword"]);
  });
});
