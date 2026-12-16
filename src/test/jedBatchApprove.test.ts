import { describe, expect, it } from "vitest";
import {
  batchApproveWrites,
  buildBatchApprovePreview,
  parseQuestionIdList,
} from "@/lib/jedBatchApprove";
import { questionContentFingerprint } from "@/lib/questionFingerprint";
import type { Question } from "@/types";
import type { QuestionReviewState } from "@/types/questionReview";

function question(id: string, partial: Partial<Question> = {}): Question {
  return {
    id,
    subject: id.startsWith("ELA") ? "ELA" : "MATH",
    module: "1",
    subtype: "MC4_A-D",
    reviewStatus: "provisional",
    contentVersion: 1,
    stem: `${id} stem`,
    choices: [{ id: "a", label: "A", text: "1", isCorrect: true }],
    tags: [],
    createdAt: "2026-09-01T12:00:00Z",
    ...partial,
  };
}

function approved(q: Question): QuestionReviewState {
  return {
    questionId: q.id,
    reviewerUids: [],
    awaitingJedApproval: false,
    jedApproved: true,
    jedApprovedAtMs: Date.parse("2026-12-01T00:00:00Z"),
    jedApprovedFingerprints: [questionContentFingerprint(q)],
    entries: [],
    updatedAtMs: 0,
  };
}

describe("parseQuestionIdList", () => {
  it("splits on commas, spaces, semicolons and new lines, uppercases and dedupes in order", () => {
    expect(
      parseQuestionIdList(" MATH-ALG-010, math-geo-003\nELA-RC-012;MATH-ALG-010\t\t'ELA-RE-001' ,, "),
    ).toEqual(["MATH-ALG-010", "MATH-GEO-003", "ELA-RC-012", "ELA-RE-001"]);
    expect(parseQuestionIdList("   \n , ")).toEqual([]);
  });
});

describe("buildBatchApprovePreview", () => {
  const bankShared = question("MATH-GEO-003");
  const diagShared = question("MATH-GEO-003", { stem: "Diagnostic copy", contentVersion: 2 });
  const bankOnly = question("MATH-ALG-010");
  const finalItem = question("MATH-NUM-001", { reviewStatus: undefined });
  const alreadyApproved = question("ELA-RC-012");
  const stale = question("ELA-RE-001", { contentVersion: 2, stem: "Rewritten" });
  const catalogs = {
    bank: [bankShared, bankOnly, finalItem, alreadyApproved, stale],
    diagnostic: [diagShared],
  };
  const states = new Map<string, QuestionReviewState>([
    [alreadyApproved.id, approved(alreadyApproved)],
    [stale.id, { ...approved(stale), jedApprovedFingerprints: ["f1-00000000"] }],
  ]);

  const preview = buildBatchApprovePreview(
    parseQuestionIdList("math-geo-003 MATH-ALG-010 MATH-NUM-001 ELA-RC-012 ELA-RE-001 MATH-XYZ-999"),
    catalogs,
    states,
  );

  it("lists each served copy with its track, subject and status", () => {
    expect(
      preview.items.map((item) => [item.questionId, item.track, item.subject, item.status]),
    ).toEqual([
      ["MATH-GEO-003", "bank", "MATH", "provisional"],
      ["MATH-GEO-003", "diagnostic", "MATH", "provisional"],
      ["MATH-ALG-010", "bank", "MATH", "provisional"],
      ["MATH-NUM-001", "bank", "MATH", "final"],
      ["ELA-RC-012", "bank", "ELA", "approved"],
      ["ELA-RE-001", "bank", "ELA", "provisional"],
    ]);
    expect(preview.items.find((item) => item.questionId === "ELA-RE-001")?.changedSinceApproval).toBe(true);
    expect(preview.items.find((item) => item.questionId === "MATH-ALG-010")?.changedSinceApproval).toBe(false);
  });

  it("lists IDs that are not in either track", () => {
    expect(preview.notFound).toEqual(["MATH-XYZ-999"]);
  });

  it("writes provisional copies only, one doc per ID with each copy's fingerprint", () => {
    expect(batchApproveWrites(preview)).toEqual([
      {
        questionId: "MATH-GEO-003",
        fingerprints: [questionContentFingerprint(bankShared), questionContentFingerprint(diagShared)],
      },
      { questionId: "MATH-ALG-010", fingerprints: [questionContentFingerprint(bankOnly)] },
      { questionId: "ELA-RE-001", fingerprints: [questionContentFingerprint(stale)] },
    ]);
  });
});
