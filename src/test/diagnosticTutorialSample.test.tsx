// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";

const authState = vi.hoisted(() => ({
  profile: {
    uid: "demo-tutor",
    role: "demo" as "demo" | "tutor" | "student",
    displayName: "Demo",
    email: "demo@example.com",
    photoURL: null,
  },
  isDemoMode: false,
}));
const tutorial = vi.hoisted(() => ({ active: true, stepIndex: 1 }));

vi.mock("@/components/layout/Header", () => ({
  Header: () => <div>Header</div>,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    profile: authState.profile,
    isDemoMode: authState.isDemoMode,
  }),
}));

vi.mock("@/contexts/ViewAsStudentContext", () => ({
  useViewAsStudent: () => ({ viewAs: null }),
}));

vi.mock("@/contexts/DemoTutorialContext", () => ({
  useDemoTutorial: () => ({
    active: tutorial.active,
    stepIndex: tutorial.stepIndex,
    maybeAutoStart: vi.fn(),
  }),
}));

vi.mock("@/lib/diagnosticProgressService", () => ({
  fetchDiagnosticProgress: vi.fn(async () => null),
  saveDiagnosticProgress: vi.fn(async () => undefined),
  clearDiagnosticProgress: vi.fn(async () => undefined),
}));

vi.mock("@/lib/practiceSessionService", () => ({
  fetchPracticeSessionsForStudent: vi.fn(async () => []),
  resolveLinkedTutorUid: vi.fn(async () => null),
  savePracticeSession: vi.fn(async () => undefined),
}));

vi.mock("@/lib/workspaceService", () => ({
  fetchWorkspaceBoard: vi.fn(async () => null),
}));

import DiagnosticExam from "@/pages/DiagnosticExam";
import { buildDemoTutorialDiagnosticSession } from "@/lib/demoTutorial";

function OpenSampleResults() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate("/practice/diagnostic?sample=tutorial")}>
      Open sample results
    </button>
  );
}

function renderExam(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <OpenSampleResults />
      <Routes>
        <Route path="/practice/diagnostic" element={<DiagnosticExam />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeAll(() => {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  window.matchMedia = ((query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  authState.profile.role = "demo";
  authState.isDemoMode = false;
  tutorial.active = true;
  tutorial.stepIndex = 1;
});

describe("demo tutorial diagnostic sample", () => {
  it("shows the start page, then sample results, without leaving the diagnostic route", async () => {
    renderExam("/practice/diagnostic");
    expect(document.querySelector('[data-tour="diagnostic-intro"]')).toBeTruthy();
    expect(screen.getByRole("heading", { name: "NYC SHSAT Diagnostic" })).toBeTruthy();
    expect(screen.getByText("Exam rules")).toBeTruthy();
    expect(screen.queryByText("Form status")).toBeNull();
    expect(screen.queryByText(/held for review/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Open sample results" }));

    await waitFor(() => {
      expect(document.querySelector('[data-tour="diagnostic-results"]')).toBeTruthy();
    });
    expect(screen.getByText(/Sample sitting for a student who just finished/)).toBeTruthy();
    expect(screen.getByText("Diagnostic results · Sample diagnostic")).toBeTruthy();
    expect(screen.getByText("Summary and next steps")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Build worksheet" })).toBeTruthy();
    expect(screen.queryByText(/This sitting is saved as the first diagnostic/)).toBeNull();
    expect(screen.queryByText(/Official SHSAT scores are scaled by item difficulty/)).toBeNull();
    const session = buildDemoTutorialDiagnosticSession("demo-tutor");
    const ela = session.events.filter((event) => event.subject === "ELA");
    const math = session.events.filter((event) => event.subject === "MATH");
    const elaPct = Math.round((ela.filter((event) => event.correct).length / ela.length) * 100);
    const mathPct = Math.round((math.filter((event) => event.correct).length / math.length) * 100);
    expect(screen.getAllByText(`${elaPct}%`).length).toBeGreaterThan(0);
    expect(screen.getAllByText(`${mathPct}%`).length).toBeGreaterThan(0);
    expect(screen.getByText(`${session.correctCount}/${session.events.length}`)).toBeTruthy();
  });

  it("keeps the sample sitting off live student and tutor accounts", async () => {
    authState.profile.role = "student";
    tutorial.active = false;
    renderExam("/practice/diagnostic?sample=tutorial");
    await waitFor(() => {
      expect(document.querySelector('[data-tour="diagnostic-intro"]')).toBeTruthy();
    });
    expect(document.querySelector('[data-tour="diagnostic-results"]')).toBeNull();
  });
});
