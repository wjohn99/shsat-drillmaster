// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { questionContentFingerprint } from "@/lib/questionFingerprint";
import type { Question } from "@/types";
import type { QuestionReviewState } from "@/types/questionReview";

const ctx = vi.hoisted(() => ({
  states: new Map(),
  saveTutorReview: vi.fn().mockResolvedValue(undefined),
  jedFinalApprove: vi.fn().mockResolvedValue(undefined),
  email: "jed@steppreptutoring.com",
}));

vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    profile: { uid: "u1", role: "tutor", email: ctx.email, displayName: "Someone" },
  }),
}));
vi.mock("@/contexts/QuestionReviewContext", () => ({
  useQuestionReviews: () => ({
    states: ctx.states,
    saveTutorReview: ctx.saveTutorReview,
    jedFinalApprove: ctx.jedFinalApprove,
    watchQuestion: () => () => undefined,
  }),
}));

import { QuestionReviewPanel } from "@/components/question/QuestionReviewPanel";

const original: Question = {
  id: "MATH-ALG-010",
  subject: "MATH",
  module: "1",
  subtype: "MC4_A-D",
  reviewStatus: "provisional",
  contentVersion: 1,
  stem: "Original stem",
  choices: [{ id: "a", label: "A", text: "1", isCorrect: true }],
  tags: [],
  createdAt: "2026-09-01T12:00:00Z",
};
const rewrite: Question = { ...original, contentVersion: 2, stem: "Rewritten stem" };

function approvedState(): QuestionReviewState {
  return {
    questionId: original.id,
    reviewerUids: ["t1"],
    awaitingJedApproval: false,
    jedApproved: true,
    jedApprovedAtMs: Date.parse("2026-11-01T12:00:00Z"),
    jedApprovedFingerprints: [questionContentFingerprint(original)],
    entries: [],
    updatedAtMs: 0,
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("QuestionReviewPanel after a content change", () => {
  it("shows Final for the approved content", () => {
    ctx.states = new Map([[original.id, approvedState()]]);
    render(<QuestionReviewPanel question={original} />);
    expect(screen.getByText("Final")).toBeTruthy();
    expect(screen.queryByText(/changed since Jed approved it/)).toBeNull();
  });

  it("tells Jed the content changed and re-approves this version", () => {
    ctx.email = "jed@steppreptutoring.com";
    ctx.states = new Map([[original.id, approvedState()]]);
    render(<QuestionReviewPanel question={rewrite} />);
    expect(screen.getByText(/This question changed since Jed approved it/)).toBeTruthy();
    expect(screen.queryByText("Final")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Approve this version" }));
    expect(ctx.jedFinalApprove).toHaveBeenCalledWith(rewrite);
  });

  it("shows other tutors the change and reopens their review form", () => {
    ctx.email = "tutor@steppreptutoring.com";
    ctx.states = new Map([[original.id, approvedState()]]);
    render(<QuestionReviewPanel question={rewrite} />);
    expect(screen.getByText(/This question changed since Jed approved it/)).toBeTruthy();
    expect(screen.getByText("Needs a tutor review")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save my review" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve this version" })).toBeNull();
  });

  it("keeps the suggested edits box and drops the comments box", () => {
    ctx.email = "tutor@steppreptutoring.com";
    ctx.states = new Map();
    render(<QuestionReviewPanel question={original} />);
    expect(screen.queryByLabelText("Comments")).toBeNull();
    expect(screen.getByLabelText("Suggested edits")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Suggested edits"), {
      target: { value: "Fix the key." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save my review" }));
    expect(ctx.saveTutorReview).toHaveBeenCalledWith({
      questionId: original.id,
      comment: "",
      suggestedEdits: "Fix the key.",
    });
  });
});
