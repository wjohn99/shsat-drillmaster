import { describe, expect, it } from "vitest";
import type { Passage, Question } from "@/types";
import type { QuestionReviewState } from "@/types/questionReview";
import { questionContentFingerprint } from "@/lib/approvalFingerprint";
import { isApprovalCurrent, withStaleApprovalsWithdrawn } from "@/lib/reviewStatus";
import {
  APPROVAL_BASELINE_FINGERPRINTS,
  currentQuestionFingerprints,
} from "@/data/approvalFingerprints";

const question = {
  id: "MATH-T-001",
  subject: "MATH",
  module: "M1",
  subtype: "MC",
  reviewStatus: "provisional",
  stem: "What is 2 + 2?",
  choices: [
    { id: "a", text: "3", isCorrect: false },
    { id: "b", text: "4", isCorrect: true },
  ],
  solutionExplanation: "Add.",
  tags: [{ code: "NUM-INT", label: "Integers" }],
  createdAt: "2026-12-01",
} as unknown as Question;

const passage = { id: "P1", title: "T", body: "Body", questions: [] } as Passage;

function approved(overrides: Partial<QuestionReviewState> = {}): QuestionReviewState {
  return {
    questionId: question.id,
    reviewerUids: ["tutor1"],
    awaitingJedApproval: false,
    jedApproved: true,
    jedApprovedAtMs: 1,
    entries: [],
    updatedAtMs: 1,
    ...overrides,
  };
}

describe("questionContentFingerprint", () => {
  const base = questionContentFingerprint(question);

  it("ignores tags, module, timing and key order", () => {
    const retagged = {
      ...question,
      tags: [],
      module: "M2",
      timeToSolve: 90,
      contentVersion: 3,
    } as unknown as Question;
    expect(questionContentFingerprint(retagged)).toBe(base);
    const reordered = Object.fromEntries(Object.entries(question).reverse()) as unknown as Question;
    expect(questionContentFingerprint(reordered)).toBe(base);
  });

  it("changes when the stem, a choice, the key or the explanation changes", () => {
    expect(questionContentFingerprint({ ...question, stem: "What is 2 + 3?" })).not.toBe(base);
    expect(
      questionContentFingerprint({
        ...question,
        choices: [question.choices![0], { ...question.choices![1], isCorrect: false }],
      }),
    ).not.toBe(base);
    expect(questionContentFingerprint({ ...question, solutionExplanation: "Sum." })).not.toBe(base);
  });

  it("changes when the linked passage changes", () => {
    const linked = { ...question, passageId: "P1" };
    expect(questionContentFingerprint(linked, passage)).not.toBe(
      questionContentFingerprint(linked, { ...passage, body: "Body, revised" }),
    );
  });
});

describe("isApprovalCurrent", () => {
  it("keeps an approval whose stored fingerprint matches", () => {
    expect(isApprovalCurrent(approved({ jedApprovedFingerprint: "v1:a" }), "v1:a", "v1:z")).toBe(true);
  });

  it("withdraws an approval whose stored fingerprint differs", () => {
    expect(isApprovalCurrent(approved({ jedApprovedFingerprint: "v1:a" }), "v1:b", "v1:b")).toBe(false);
  });

  it("checks older approvals against the baseline snapshot", () => {
    expect(isApprovalCurrent(approved(), "v1:a", "v1:a")).toBe(true);
    expect(isApprovalCurrent(approved(), "v1:b", "v1:a")).toBe(false);
  });

  it("keeps an older approval with nothing to compare", () => {
    expect(isApprovalCurrent(approved(), "v1:a", undefined)).toBe(true);
    expect(isApprovalCurrent(approved(), undefined, "v1:a")).toBe(true);
  });

  it("is false when not approved", () => {
    expect(isApprovalCurrent(approved({ jedApproved: false }), "v1:a", "v1:a")).toBe(false);
  });
});

describe("withStaleApprovalsWithdrawn", () => {
  it("returns stale approvals to Jed's queue and leaves current ones alone", () => {
    const states = new Map([
      ["A", approved({ questionId: "A", jedApprovedFingerprint: "v1:old" })],
      ["B", approved({ questionId: "B", jedApprovedFingerprint: "v1:b" })],
    ]);
    const current = new Map([
      ["A", "v1:new"],
      ["B", "v1:b"],
    ]);
    const next = withStaleApprovalsWithdrawn(states, current, {});
    expect(next.get("A")).toMatchObject({
      jedApproved: false,
      approvalStale: true,
      awaitingJedApproval: true,
    });
    expect(next.get("B")).toBe(states.get("B"));
  });

  it("returns the same map when nothing is stale", () => {
    const states = new Map([["B", approved({ questionId: "B", jedApprovedFingerprint: "v1:b" })]]);
    expect(withStaleApprovalsWithdrawn(states, new Map([["B", "v1:b"]]), {})).toBe(states);
  });
});

describe("approval baseline", () => {
  it("covers the practice bank it was taken from", () => {
    const current = currentQuestionFingerprints();
    expect(current.size).toBeGreaterThan(300);
    const baselineIds = Object.keys(APPROVAL_BASELINE_FINGERPRINTS);
    expect(baselineIds.length).toBeGreaterThan(300);
    const shared = baselineIds.filter((id) => current.has(id));
    expect(shared.length).toBeGreaterThan(300);
  });
});
