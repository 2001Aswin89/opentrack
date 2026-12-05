import { describe, expect, it } from "vitest";

import { ACTIONS, can, PERMISSIONS } from "./permissions";

describe("S61-01 the permission table", () => {
  it("matches HLD section 9, and changes only on purpose", () => {
    expect(PERMISSIONS).toMatchInlineSnapshot(`
      {
        "admin": [
          "workspace.read",
          "project.manage",
          "status.manage",
          "task.write",
          "label.manage",
          "comment.write",
          "comment.moderate",
          "export.run",
          "member.read",
          "member.manage",
        ],
        "guest": [],
        "member": [
          "workspace.read",
          "task.write",
          "label.manage",
          "comment.write",
          "member.read",
        ],
        "owner": [
          "workspace.read",
          "project.manage",
          "status.manage",
          "task.write",
          "label.manage",
          "comment.write",
          "comment.moderate",
          "export.run",
          "member.read",
          "member.manage",
        ],
      }
    `);
  });

  it("lets the owner do everything and a guest nothing", () => {
    for (const action of ACTIONS) {
      expect(can("owner", action)).toBe(true);
      expect(can("guest", action)).toBe(false);
    }
  });

  it("keeps members to tasks, labels and comments", () => {
    expect(can("member", "task.write")).toBe(true);
    expect(can("member", "comment.write")).toBe(true);
    for (const action of [
      "project.manage",
      "status.manage",
      "export.run",
      "member.manage",
      "comment.moderate",
    ] as const) {
      expect(can("member", action)).toBe(false);
    }
  });
});
