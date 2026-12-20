import { describe, expect, it } from "vitest";
import type { DndSpec } from "@/types";
import { isDndPlacementCorrect, isDndZonePlacementOk } from "@/lib/indyDnd";

const base: DndSpec = {
  pool: [
    { id: "q1", text: "one" },
    { id: "q2", text: "two" },
    { id: "q3", text: "three" },
    { id: "q4", text: "four" },
  ],
  zones: [{ id: "z1" }, { id: "z2" }, { id: "z3" }, { id: "z4" }],
  correctMapping: { z1: "q2", z2: "q4", z3: "q1", z4: "q3" },
};
const grouped: DndSpec = { ...base, zoneGroups: [["z1", "z2"], ["z3", "z4"]] };

describe("INDY-DND zone groups", () => {
  it("accepts either order inside a group", () => {
    expect(isDndPlacementCorrect(grouped, { z1: "q2", z2: "q4", z3: "q1", z4: "q3" })).toBe(true);
    expect(isDndPlacementCorrect(grouped, { z1: "q4", z2: "q2", z3: "q3", z4: "q1" })).toBe(true);
  });

  it("still requires order without groups", () => {
    expect(isDndPlacementCorrect(base, { z1: "q4", z2: "q2", z3: "q1", z4: "q3" })).toBe(false);
  });

  it("rejects an item placed in the wrong group", () => {
    expect(isDndPlacementCorrect(grouped, { z1: "q1", z2: "q4", z3: "q2", z4: "q3" })).toBe(false);
  });

  it("rejects an empty zone", () => {
    expect(isDndPlacementCorrect(grouped, { z1: "q2", z2: null, z3: "q1", z4: "q3" })).toBe(false);
  });

  it("marks each zone for feedback", () => {
    const p = { z1: "q4", z2: "q2", z3: "q2", z4: "q3" };
    expect(isDndZonePlacementOk(grouped, p, "z1")).toBe(true);
    expect(isDndZonePlacementOk(grouped, p, "z3")).toBe(false);
    expect(isDndZonePlacementOk(grouped, p, "z4")).toBe(true);
  });
});
