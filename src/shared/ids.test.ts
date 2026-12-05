import { describe, expect, it } from "vitest";

import { z } from "@/shared/zod";

import { uuidv7 } from "./ids";

describe("S0-06 uuidv7", () => {
  it("produces valid version 7 UUIDs", () => {
    const id = uuidv7();
    expect(z.uuid().safeParse(id).success).toBe(true);
    expect(id[14]).toBe("7");
  });

  it("is ordered by creation time", () => {
    const earlier = uuidv7(1_700_000_000_000);
    const later = uuidv7(1_700_000_000_001);
    expect(earlier < later).toBe(true);
  });

  it("does not repeat", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => uuidv7()));
    expect(ids.size).toBe(1000);
  });
});
