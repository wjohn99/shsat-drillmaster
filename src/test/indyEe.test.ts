import { describe, expect, it } from "vitest";
import { isEeAnswerCorrect, normalizeEeInput } from "@/lib/indyEe";
import type { EeSpec } from "@/types";

const spec = (acceptableAnswers: string[]) => ({ acceptableAnswers }) as unknown as EeSpec;

describe("typed answer matching", () => {
  it("ignores spaces inside expressions", () => {
    expect(isEeAnswerCorrect(spec(["2x+1"]), "2x + 1")).toBe(true);
    expect(isEeAnswerCorrect(spec(["2x + 1"]), " 2x+1 ")).toBe(true);
  });

  it("treats <= and >= like the symbols", () => {
    expect(isEeAnswerCorrect(spec(["x≤5"]), "x <= 5")).toBe(true);
    expect(isEeAnswerCorrect(spec(["x >= -2"]), "x≥−2")).toBe(true);
  });

  it("keeps numeric tolerance, $, commas and percent handling", () => {
    expect(isEeAnswerCorrect(spec(["15"]), "15.0")).toBe(true);
    expect(isEeAnswerCorrect(spec(["1200"]), "$1,200")).toBe(true);
    expect(isEeAnswerCorrect(spec(["25"]), "25%")).toBe(true);
    expect(isEeAnswerCorrect(spec(["−3"]), "-3")).toBe(true);
  });

  it("still rejects wrong or empty answers", () => {
    expect(isEeAnswerCorrect(spec(["2x+1"]), "2x-1")).toBe(false);
    expect(isEeAnswerCorrect(spec(["x≤5"]), "x<5")).toBe(false);
    expect(isEeAnswerCorrect(spec(["60"]), "   ")).toBe(false);
  });

  it("normalizes input", () => {
    expect(normalizeEeInput(" $1, 200 ")).toBe("1200");
  });
});
