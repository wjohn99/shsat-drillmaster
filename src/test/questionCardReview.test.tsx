// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Question } from "@/types";

const ctx = vi.hoisted(() => ({
  role: "tutor" as "tutor" | "student" | "demo",
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    profile: { uid: "u1", role: ctx.role, email: "tutor@example.com", displayName: "Tutor" },
  }),
}));
vi.mock("@/contexts/QuestionReviewContext", () => ({
  useQuestionReviews: () => ({ states: new Map() }),
}));
vi.mock("@/contexts/QuestionReportsContext", () => ({
  useQuestionReports: () => ({ openQuestionIds: new Set() }),
}));

import { QuestionCard } from "@/components/question/QuestionCard";

const provisional: Question = {
  id: "MATH-GEO-011",
  subject: "MATH",
  module: "1",
  subtype: "MC4_A-D",
  reviewStatus: "provisional",
  stem: "A square has an area of 25.",
  choices: [{ id: "a", label: "A", text: "100", isCorrect: true }],
  tags: [],
};

afterEach(() => {
  cleanup();
  ctx.role = "tutor";
});

describe("QuestionCard review entry", () => {
  it("lets a tutor open a provisional question in review mode", () => {
    render(
      <MemoryRouter>
        <QuestionCard question={provisional} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Review" }).getAttribute("href")).toBe(
      "/question/MATH-GEO-011",
    );
    expect(screen.getByRole("link", { name: "Practice" }).getAttribute("href")).toBe(
      "/question/MATH-GEO-011?practice=true",
    );
  });

  it("keeps Practice as the only action for students", () => {
    ctx.role = "student";
    render(
      <MemoryRouter>
        <QuestionCard question={provisional} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("link", { name: "Review" })).toBeNull();
    expect(screen.getByRole("link", { name: "Practice" })).toBeTruthy();
  });
});
