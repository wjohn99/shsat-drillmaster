import { describe, expect, it } from "vitest";
import { loadDiagnosticQuestionCatalog, loadRevisedBank } from "@/data/questionCatalog";
import { LEGACY_REVISION_FINGERPRINTS } from "@/lib/legacyApprovalBaseline";
import { questionContentFingerprint } from "@/lib/questionFingerprint";
import {
  applyJedApprovalsToQuestions,
  isJedApprovalStale,
  isJedApprovalValid,
  needsJedApproval,
  needsTutorReview,
  nextReviewQueueQuestion,
  reviewQueueCount,
} from "@/lib/reviewStatus";
import type { Question } from "@/types";
import type { QuestionReviewState } from "@/types/questionReview";

const APPROVED_AT = Date.parse("2026-11-01T12:00:00Z");

function question(partial: Partial<Question> = {}): Question {
  return {
    id: "MATH-GEO-003",
    subject: "MATH",
    module: "1",
    subtype: "MC4_A-D",
    reviewStatus: "provisional",
    contentVersion: 1,
    stem: "Bank stem",
    choices: [
      { id: "a", label: "A", text: "1", isCorrect: true },
      { id: "b", label: "B", text: "2", isCorrect: false },
    ],
    tags: [],
    createdAt: "2026-09-01T12:00:00Z",
    ...partial,
  };
}

function state(partial: Partial<QuestionReviewState> = {}): QuestionReviewState {
  return {
    questionId: "MATH-GEO-003",
    reviewerUids: [],
    awaitingJedApproval: false,
    jedApproved: true,
    jedApprovedAtMs: APPROVED_AT,
    jedApprovedFingerprints: [],
    entries: [],
    updatedAtMs: APPROVED_AT,
    ...partial,
  };
}

describe("Jed approval validity", () => {
  it("is never valid without jedApproved", () => {
    const q = question();
    expect(isJedApprovalValid(q, undefined)).toBe(false);
    expect(
      isJedApprovalValid(
        q,
        state({ jedApproved: false, jedApprovedFingerprints: [questionContentFingerprint(q)] }),
      ),
    ).toBe(false);
  });

  it("covers exactly the fingerprinted content", () => {
    const approved = question();
    const s = state({ jedApprovedFingerprints: [questionContentFingerprint(approved)] });
    expect(isJedApprovalValid(approved, s)).toBe(true);
    // A feedback-only change keeps the fingerprint.
    expect(
      isJedApprovalValid(question({ contentVersion: 2, solutionExplanation: "New" }), s),
    ).toBe(true);
    // A changed stem, even on an original, is not covered once fingerprints exist.
    const rewritten = question({ contentVersion: 2, stem: "Rewritten stem" });
    expect(isJedApprovalValid(rewritten, s)).toBe(false);
    expect(isJedApprovalStale(rewritten, s)).toBe(true);
  });

  it("covers the bank and the diagnostic copy of one ID separately", () => {
    const bank = question();
    const diagnostic = question({ stem: "Diagnostic stem", contentVersion: 2 });
    const bankOnly = state({ jedApprovedFingerprints: [questionContentFingerprint(bank)] });
    expect(isJedApprovalValid(bank, bankOnly)).toBe(true);
    expect(isJedApprovalValid(diagnostic, bankOnly)).toBe(false);

    const both = state({
      jedApprovedFingerprints: [
        questionContentFingerprint(bank),
        questionContentFingerprint(diagnostic),
      ],
    });
    expect(isJedApprovalValid(bank, both)).toBe(true);
    expect(isJedApprovalValid(diagnostic, both)).toBe(true);
  });

  it("keeps a legacy approval valid for an original", () => {
    expect(isJedApprovalValid(question({ contentVersion: 1 }), state())).toBe(true);
    expect(isJedApprovalValid(question({ contentVersion: undefined }), state())).toBe(true);
    // Even with no recorded approval time.
    expect(isJedApprovalValid(question(), state({ jedApprovedAtMs: undefined }))).toBe(true);
  });

  it("keeps a legacy approval for a served revision dated before the approval", () => {
    const revision = loadRevisedBank().questions.find((q) => (q.contentVersion ?? 1) > 1)!;
    expect(LEGACY_REVISION_FINGERPRINTS.has(questionContentFingerprint(revision))).toBe(true);
    expect(Date.parse(revision.createdAt)).toBeLessThan(APPROVED_AT);
    expect(isJedApprovalValid(revision, state({ questionId: revision.id }))).toBe(true);
  });

  it("drops a legacy approval for a revision dated after the approval", () => {
    const revision = loadRevisedBank().questions.find((q) => (q.contentVersion ?? 1) > 1)!;
    const earlyApproval = state({
      questionId: revision.id,
      jedApprovedAtMs: Date.parse(revision.createdAt) - 1000,
    });
    expect(isJedApprovalValid(revision, earlyApproval)).toBe(false);
    expect(isJedApprovalValid(revision, state({ jedApprovedAtMs: undefined }))).toBe(false);
  });

  it("drops a legacy approval for a new rewrite even when its createdAt was copied from the original", () => {
    const rewrite = question({
      contentVersion: 2,
      stem: "A rewrite added after fingerprints shipped",
      createdAt: "2026-09-01T12:00:00Z",
    });
    expect(isJedApprovalValid(rewrite, state())).toBe(false);
    expect(isJedApprovalStale(rewrite, state())).toBe(true);
  });

  it("applies the legacy rule to diagnostic revisions too", () => {
    const diagnosticRevision = loadDiagnosticQuestionCatalog().questions.find(
      (q) => (q.contentVersion ?? 1) > 1,
    )!;
    expect(
      isJedApprovalValid(diagnosticRevision, state({ questionId: diagnosticRevision.id })),
    ).toBe(true);
  });

  it("keeps a kept legacy approval after Jed re-approves a newer version", () => {
    const original = question();
    const rewrite = question({ contentVersion: 2, stem: "New stem" });
    const s = state({
      jedApprovedAtMs: Date.parse("2026-12-20T12:00:00Z"),
      jedLegacyApprovedAtMs: APPROVED_AT,
      jedApprovedFingerprints: [questionContentFingerprint(rewrite)],
    });
    expect(isJedApprovalValid(rewrite, s)).toBe(true);
    expect(isJedApprovalValid(original, s)).toBe(true);
    // The re-approval time does not extend the legacy approval to other revisions.
    const other = question({ contentVersion: 3, stem: "Third stem" });
    expect(isJedApprovalValid(other, s)).toBe(false);
  });
});

describe("review status with content-aware approvals", () => {
  it("removes the Provisional tag only when the approval covers the served content", () => {
    const approved = question({ id: "A" });
    const changed = question({ id: "B", contentVersion: 2, stem: "Changed" });
    const states = new Map([
      ["A", state({ questionId: "A", jedApprovedFingerprints: [questionContentFingerprint(approved)] })],
      ["B", state({ questionId: "B", jedApprovedFingerprints: ["f1-00000000"] })],
    ]);
    const [a, b] = applyJedApprovalsToQuestions([approved, changed], states);
    expect(a.reviewStatus).toBe("final");
    expect(b.reviewStatus).toBe("provisional");
  });

  it("sends a stale approval back to tutor review, then to Jed after a new tutor review", () => {
    const changed = question({ contentVersion: 2, stem: "Changed" });
    const stale = state({ reviewerUids: ["t1"], jedApprovedFingerprints: ["f1-00000000"] });
    expect(needsJedApproval(changed, stale)).toBe(false);
    expect(needsTutorReview(changed, stale)).toBe(true);

    const reviewedAgain = { ...stale, awaitingJedApproval: true };
    expect(needsJedApproval(changed, reviewedAgain)).toBe(true);
    expect(needsTutorReview(changed, reviewedAgain)).toBe(false);
  });

  it("never asks Jed about content his approval covers", () => {
    const q = question();
    const s = state({
      awaitingJedApproval: true,
      reviewerUids: ["t1"],
      jedApprovedFingerprints: [questionContentFingerprint(q)],
    });
    expect(needsJedApproval(q, s)).toBe(false);
    expect(needsTutorReview(q, s)).toBe(false);
  });

  it("keeps the old behavior for questions Jed never approved", () => {
    const q = question();
    const reviewed = state({ jedApproved: false, jedApprovedAtMs: undefined, reviewerUids: ["t1"], awaitingJedApproval: true });
    expect(needsJedApproval(q, reviewed)).toBe(true);
    expect(needsTutorReview(q, undefined)).toBe(true);
  });
});

describe("review queue walk", () => {
  const first = question({ id: "Q1" });
  const second = question({ id: "Q2" });
  const third = question({ id: "Q3" });
  const reviewed = state({
    questionId: "Q2",
    jedApproved: false,
    jedApprovedAtMs: undefined,
    reviewerUids: ["t1"],
    awaitingJedApproval: true,
  });

  it("returns the next unreviewed question and wraps around", () => {
    const questions = [first, second, third];
    const states = new Map([["Q2", reviewed]]);
    expect(nextReviewQueueQuestion(questions, states, "Q1", "tutor")?.id).toBe("Q3");
    expect(nextReviewQueueQuestion(questions, states, "Q3", "tutor")?.id).toBe("Q1");
    expect(reviewQueueCount(questions, states, "tutor", "Q1")).toBe(1);
  });

  it("walks Jed's awaiting queue separately from tutor review", () => {
    const questions = [first, second, third];
    const states = new Map([["Q2", reviewed]]);
    expect(nextReviewQueueQuestion(questions, states, "Q1", "jed")?.id).toBe("Q2");
    expect(nextReviewQueueQuestion(questions, states, "Q2", "jed")).toBeUndefined();
    expect(reviewQueueCount(questions, states, "jed")).toBe(1);
  });
});
