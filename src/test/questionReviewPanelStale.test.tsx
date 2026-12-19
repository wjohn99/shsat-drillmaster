// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { questionContentFingerprint } from "@/lib/questionFingerprint";
import type { Question } from "@/types";
import type { QuestionReviewState } from "@/types/questionReview";

const ctx = vi.hoisted(() => ({
  states: new Map(),
  questions: [] as Question[],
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
vi.mock("@/contexts/QuestionsContext", () => ({
  useQuestions: () => ({ questions: ctx.questions }),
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
const nextProvisional: Question = { ...original, id: "MATH-ALG-011", stem: "Next stem" };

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

function renderPanel(question: Question, queueNav = false) {
  return render(
    <MemoryRouter>
      <QuestionReviewPanel question={question} queueNav={queueNav} />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  ctx.questions = [];
  ctx.states = new Map();
});

describe("QuestionReviewPanel after a content change", () => {
  it("shows Final for the approved content", () => {
    ctx.states = new Map([[original.id, approvedState()]]);
    renderPanel(original);
    expect(screen.getByText("Final")).toBeTruthy();
    expect(screen.queryByText(/changed since Jed approved it/)).toBeNull();
  });

  it("tells Jed the content changed and re-approves this version", () => {
    ctx.email = "jed@steppreptutoring.com";
    ctx.states = new Map([[original.id, approvedState()]]);
    renderPanel(rewrite);
    expect(screen.getByText(/This question changed since Jed approved it/)).toBeTruthy();
    expect(screen.queryByText("Final")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Approve this version" }));
    expect(ctx.jedFinalApprove).toHaveBeenCalledWith(rewrite);
  });

  it("shows other tutors the change and reopens their review form", () => {
    ctx.email = "tutor@steppreptutoring.com";
    ctx.states = new Map([[original.id, approvedState()]]);
    renderPanel(rewrite);
    expect(screen.getByText(/This question changed since Jed approved it/)).toBeTruthy();
    expect(screen.getByText("Needs a tutor review")).toBeTruthy();
    expect(screen.getByRole("button", { name: "No issues" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve this version" })).toBeNull();
  });

  it("keeps the suggested edits box and drops the comments box", () => {
    ctx.email = "tutor@steppreptutoring.com";
    ctx.states = new Map();
    renderPanel(original);
    expect(screen.queryByLabelText("Comments")).toBeNull();
    expect(screen.getByLabelText("Suggested edits")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Suggested edits"), {
      target: { value: "Fix the key." },
    });
    expect(screen.getByRole("button", { name: "No issues" })).toHaveProperty(
      "disabled",
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "Send edits" }));
    expect(ctx.saveTutorReview).toHaveBeenCalledWith({
      questionId: original.id,
      comment: "",
      suggestedEdits: "Fix the key.",
    });
  });

  it("sends a no-issues review to Jed with empty suggested edits", () => {
    ctx.email = "tutor@steppreptutoring.com";
    ctx.states = new Map();
    renderPanel(original);
    fireEvent.click(screen.getByRole("button", { name: "No issues" }));
    expect(ctx.saveTutorReview).toHaveBeenCalledWith({
      questionId: original.id,
      comment: "",
      suggestedEdits: "",
    });
  });

  it("links to the next question that still needs a tutor review", () => {
    ctx.email = "tutor@steppreptutoring.com";
    ctx.states = new Map();
    ctx.questions = [original, nextProvisional];
    renderPanel(original, true);
    const next = screen.getByRole("link", { name: "Next question needing review" });
    expect(next.getAttribute("href")).toBe("/question/MATH-ALG-011");
  });
});
