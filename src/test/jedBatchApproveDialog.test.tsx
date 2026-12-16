// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Question } from "@/types";

const auth = vi.hoisted(() => ({
  profile: { uid: "u1", role: "tutor", email: "jed@steppreptutoring.com", displayName: "Jed" } as {
    uid: string;
    role: string;
    email: string;
    displayName: string;
  } | null,
}));
const reviews = vi.hoisted(() => ({
  jedBatchApprove: vi.fn(),
}));

function q(id: string, partial: Partial<Question> = {}): Question {
  return {
    id,
    subject: "MATH",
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

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ profile: auth.profile }),
}));
vi.mock("@/contexts/QuestionReviewContext", () => ({
  useQuestionReviews: () => ({ states: new Map(), jedBatchApprove: reviews.jedBatchApprove }),
}));
vi.mock("@/data/questionCatalog", () => ({
  loadFullPracticeCatalog: () => ({
    questions: [q("MATH-ALG-010"), q("MATH-GEO-003"), q("MATH-NUM-001", { reviewStatus: undefined })],
  }),
  loadDiagnosticQuestionCatalog: () => ({
    questions: [q("MATH-GEO-003", { stem: "Diagnostic copy", contentVersion: 2 })],
  }),
}));

import { JedBatchApproveDialog } from "@/components/bank/JedBatchApproveDialog";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("JedBatchApproveDialog", () => {
  it("is hidden from other tutors and from students", () => {
    auth.profile = { uid: "t", role: "tutor", email: "tutor@steppreptutoring.com", displayName: "T" };
    const { container } = render(<JedBatchApproveDialog />);
    expect(container.textContent).toBe("");

    auth.profile = { uid: "s", role: "student", email: "jed@steppreptutoring.com", displayName: "S" };
    const second = render(<JedBatchApproveDialog />);
    expect(second.container.textContent).toBe("");
  });

  it("previews pasted IDs and approves only after Confirm", async () => {
    auth.profile = { uid: "u1", role: "tutor", email: "jed@steppreptutoring.com", displayName: "Jed" };
    reviews.jedBatchApprove.mockResolvedValue({
      approvedIds: ["MATH-ALG-010", "MATH-GEO-003"],
      failures: [],
    });
    render(<JedBatchApproveDialog />);

    fireEvent.click(screen.getByRole("button", { name: /Batch approve/ }));
    fireEvent.change(screen.getByLabelText("Question IDs"), {
      target: { value: "MATH-ALG-010, math-geo-003\nMATH-NUM-001 NOPE-1" },
    });

    expect(screen.getAllByText("MATH-GEO-003")).toHaveLength(2);
    expect(screen.getByText("Diagnostic")).toBeTruthy();
    expect(screen.getByText("Already final")).toBeTruthy();
    expect(screen.getByText("Not found: NOPE-1")).toBeTruthy();
    expect(reviews.jedBatchApprove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm: approve 3 items" }));
    await waitFor(() => expect(screen.getByText("Approved 2 questions.")).toBeTruthy());
    expect(reviews.jedBatchApprove).toHaveBeenCalledTimes(1);
    const writes = reviews.jedBatchApprove.mock.calls[0][0];
    expect(writes.map((w: { questionId: string }) => w.questionId)).toEqual([
      "MATH-ALG-010",
      "MATH-GEO-003",
    ]);
    expect(writes[1].fingerprints).toHaveLength(2);
  });
});
