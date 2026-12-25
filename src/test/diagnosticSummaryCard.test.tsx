// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { DiagnosticSummaryCard } from "@/components/diagnostic/DiagnosticSummaryCard";
import { buildDiagnosticSummary } from "@/lib/diagnosticSummary";
import type { SessionAnalyticsEvent } from "@/types/sessionAnalytics";

const events: SessionAnalyticsEvent[] = [
  {
    questionId: "re1",
    subject: "ELA",
    module: "1",
    correct: false,
    elapsedSeconds: 40,
    tags: ["RE-PRO", "INDY-MCQ"],
    answer: "A",
  },
  {
    questionId: "re2",
    subject: "ELA",
    module: "1",
    correct: true,
    elapsedSeconds: 35,
    tags: ["RE-SVA", "INDY-MCQ"],
    answer: "B",
  },
  {
    questionId: "m1",
    subject: "MATH",
    module: "1",
    correct: false,
    elapsedSeconds: 55,
    tags: ["ALG-LIN", "INDY-MCQ"],
    answer: "C",
  },
  {
    questionId: "m2",
    subject: "MATH",
    module: "1",
    correct: true,
    elapsedSeconds: 48,
    tags: ["ALG-LIN", "INDY-MCQ"],
    answer: "D",
  },
];

function WorksheetLanding() {
  const location = useLocation();
  return <pre>{JSON.stringify(location.state)}</pre>;
}

describe("DiagnosticSummaryCard", () => {
  afterEach(() => {
    cleanup();
  });

  it("lets a tutor build a worksheet from the recommended skills", () => {
    const summary = buildDiagnosticSummary({ events, audience: "tutor" });
    expect(summary).not.toBeNull();
    render(
      <MemoryRouter>
        <Routes>
          <Route
            path="/"
            element={
              <DiagnosticSummaryCard
                summary={summary!}
                audience="tutor"
                worksheetStudentUid="student-1"
                worksheetReturnTo="/practice/diagnostic"
              />
            }
          />
          <Route path="/worksheets" element={<WorksheetLanding />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Summary and next steps")).toBeTruthy();
    expect(screen.getByText("Revising & Editing")).toBeTruthy();
    expect(screen.getAllByText("1/2").length).toBeGreaterThan(0);
    expect(screen.getByText("Teach these skills")).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Build worksheet" }));
    expect(screen.getByText(/"assignToStudentUid":"student-1"/)).toBeTruthy();
    expect(screen.getByText(/"openTutorBuild":true/)).toBeTruthy();
    expect(screen.getByText(/"suggestedTagCodes":/)).toBeTruthy();
    expect(screen.getByText(/"returnTo":"\/practice\/diagnostic"/)).toBeTruthy();
  });

  it("lets a student open practice with the same recommended skills", () => {
    const summary = buildDiagnosticSummary({ events, audience: "student" });
    render(
      <MemoryRouter>
        <Routes>
          <Route
            path="/"
            element={
              <DiagnosticSummaryCard
                summary={summary!}
                audience="student"
                worksheetReturnTo="/practice/diagnostic"
                practiceMissedHref="/practice-set?questionIds=re1,m1"
                practiceMissedLabel="Practice 2 missed questions"
              />
            }
          />
          <Route path="/worksheets" element={<WorksheetLanding />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByRole("link", { name: "Build worksheet" })).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Practice these skills" }));
    expect(screen.getByText(/"openStudentBuild":true/)).toBeTruthy();
    expect(screen.getByText(/"suggestedTagCodes":/)).toBeTruthy();
  });

  it("hides action buttons for a parent", () => {
    const summary = buildDiagnosticSummary({ events, audience: "parent", studentName: "Avery Chen" });
    render(
      <MemoryRouter>
        <DiagnosticSummaryCard summary={summary!} audience="parent" showActions={false} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Avery Chen missed/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Build worksheet" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Practice these skills" })).toBeNull();
  });
});
