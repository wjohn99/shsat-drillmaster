// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SHSAT_DIAGNOSTIC_SPEC } from "@/data/shsatDiagnosticForm";
import type { DiagnosticExamSave } from "@/lib/diagnosticExamStorage";

const authState = vi.hoisted(() => ({
  profile: {
    uid: "user-1",
    role: "student" as "demo" | "tutor" | "student",
    displayName: "Student",
    email: "student@example.com",
    photoURL: null,
    diagnosticAssigned: true,
  },
}));

vi.mock("@/components/layout/Header", () => ({
  Header: () => <div>Header</div>,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    profile: authState.profile,
    isDemoMode: false,
  }),
}));

vi.mock("@/contexts/ViewAsStudentContext", () => ({
  useViewAsStudent: () => ({ viewAs: null }),
}));

vi.mock("@/contexts/DemoTutorialContext", () => ({
  useDemoTutorial: () => ({
    active: false,
    stepIndex: 0,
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
  fetchWorkspaceBoard: vi.fn(async () => ({ diagnosticAssigned: true })),
}));

import DiagnosticExam from "@/pages/DiagnosticExam";
import { persistDiagnosticSave } from "@/lib/diagnosticExamStorage";
import { fetchDiagnosticProgress } from "@/lib/diagnosticProgressService";

function pausedSave(): DiagnosticExamSave {
  const now = Date.now();
  return {
    specId: SHSAT_DIAGNOSTIC_SPEC.id,
    startedAt: now - 60_000,
    deadlineAt: now + 60 * 60 * 1000,
    paused: true,
    remainingSeconds: 3500,
    updatedAt: now,
    firstSection: "ELA",
    sectionIndex: 0,
    unitIndex: 0,
    questionIndexInUnit: 0,
    answers: {},
    flagged: [],
    lockedUnitKeys: [],
    eliminated: {},
    notepad: "",
    scratchPad: "",
    clockHidden: false,
    events: [],
  };
}

function renderExam() {
  return render(
    <MemoryRouter initialEntries={["/practice/diagnostic"]}>
      <Routes>
        <Route path="/practice/diagnostic" element={<DiagnosticExam />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  authState.profile.role = "student";
  authState.profile.uid = "user-1";
  vi.mocked(fetchDiagnosticProgress).mockResolvedValue(null);
});

describe("diagnostic pause and start over", () => {
  it("hides pause and start over for a student sitting", async () => {
    const save = pausedSave();
    persistDiagnosticSave("user-1", save);
    vi.mocked(fetchDiagnosticProgress).mockResolvedValue(save);
    renderExam();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Resume diagnostic" })).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: "Pause timer" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Start over and erase answers" })).toBeNull();
    expect(screen.getByText("Sitting in progress")).toBeTruthy();
  });

  it("hides pause and start over for a demo account", async () => {
    authState.profile.role = "demo";
    const save = pausedSave();
    persistDiagnosticSave("user-1", save);
    vi.mocked(fetchDiagnosticProgress).mockResolvedValue(save);
    renderExam();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Resume diagnostic" })).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: "Pause timer" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Start over and erase answers" })).toBeNull();
  });

  it("keeps pause and start over for a live tutor", async () => {
    authState.profile.role = "tutor";
    const save = pausedSave();
    persistDiagnosticSave("user-1", save);
    vi.mocked(fetchDiagnosticProgress).mockResolvedValue(save);
    renderExam();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Resume diagnostic" })).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Start over and erase answers" })).toBeTruthy();
  });
});
