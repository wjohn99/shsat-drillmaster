import { describe, expect, it } from "vitest";
import { filterQuestions } from "@/lib/questionFilters";
import type { Question } from "@/types";

const questions = [
  { id: "MATH-ALG-015", subject: "MATH", module: "1", subtype: "MC4_A-D", stem: "If 3x − 5 = y", tags: [], createdAt: "2026-01-01" },
  { id: "ELA-REB-111", subject: "ELA", module: "1", subtype: "MC4_A-D", stem: "Read this sentence.", tags: [], createdAt: "2026-01-01" },
] as Question[];

describe("question bank search", () => {
  it("finds a question by its id, ignoring case", () => {
    expect(filterQuestions({ searchQuery: "MATH-ALG-015" }, questions).map((q) => q.id)).toEqual(["MATH-ALG-015"]);
    expect(filterQuestions({ searchQuery: "reb-111" }, questions).map((q) => q.id)).toEqual(["ELA-REB-111"]);
  });

  it("still searches question text", () => {
    expect(filterQuestions({ searchQuery: "read this" }, questions).map((q) => q.id)).toEqual(["ELA-REB-111"]);
  });
});
