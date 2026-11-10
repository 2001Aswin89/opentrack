import { describe, expect, it } from "vitest";

import { DEMO_USER_ID } from "./local-data";
import { setupLocal } from "./testing";

describe("S61-07 the browser store's members", () => {
  it("are its one person, the owner", async () => {
    const local = setupLocal();
    expect(await local.members.list()).toEqual([
      expect.objectContaining({ id: DEMO_USER_ID, role: "owner" }),
    ]);
  });
});
