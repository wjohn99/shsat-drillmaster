import { Timestamp } from "firebase/firestore";
import { assembleDiagnosticExam, diagnosticExamQuestions } from "@/lib/shsatDiagnostic";
import type { Question } from "@/types";
import type { PracticeSessionRecord } from "@/types/practiceSession";
import type { SessionAnalyticsEvent } from "@/types/sessionAnalytics";
import { assignToStudentNavState, type WorksheetsLocationState } from "@/types/worksheetsNavigation";

export type DemoTutorialReveal = "roadmap" | "session-card";

export interface DemoTutorialStep {
  id: string;
  /** A path, or "first-sample-board" for the first sample student. */
  route: string;
  /**
   * When set, the address must use this query. Empty string means no query.
   * Omit to ignore the query.
   */
  search?: string;
  target: string;
  title: string;
  body: string;
  /** Control to click on the current screen before this step's page opens. */
  via?: string;
  /** Used when `via` is off-screen, such as the desktop nav on a phone. */
  navFallback?: string;
  reveal?: DemoTutorialReveal;
  worksheetsBuild?: boolean;
}

export const FIRST_SAMPLE_BOARD = "first-sample-board";

export const DEMO_TUTORIAL_DISMISS_CARD = "drillmaster:demo-tutorial-dismiss-card";

export const DEMO_TUTORIAL_ALGEBRA_TAGS = ["ALG-LIN", "ALG-EXP"];

export const DEMO_TUTORIAL_WORKSHEET_QUESTION_COUNT = 10;

export const DEMO_TUTORIAL_WORKSHEET_TITLE =
  "Worksheet: Linear Equations & Inequalities, Expressions & Manipulations";

/** Demo-visible revising item with a solution, choice notes, a trap, and skill tags. */
export const DEMO_TUTORIAL_QUESTION_ID = "ELA-REB-002";

const TUTORIAL_QUESTION = `/question/${DEMO_TUTORIAL_QUESTION_ID}`;

/** Query that opens the sample diagnostic sitting used in the onboarding tour. */
export const DEMO_TUTORIAL_DIAGNOSTIC_SAMPLE_SEARCH = "sample=tutorial";

/** Typical first-sitting scores for the sample results step. */
export const DEMO_TUTORIAL_SAMPLE_ELA_CORRECT = 14;
export const DEMO_TUTORIAL_SAMPLE_MATH_CORRECT = 28;

export const DEMO_TUTORIAL_STEPS: DemoTutorialStep[] = [
  {
    id: "open-diagnostic",
    route: "/dashboard",
    target: "nav-practice",
    title: "Start with the diagnostic",
    body: "The diagnostic comes first. It shows where a student stands before you choose practice.",
  },
  {
    id: "diagnostic-start",
    route: "/practice/diagnostic",
    search: "",
    target: "diagnostic-intro",
    via: "nav-practice",
    title: "The SHSAT diagnostic",
    body: "Students take this full form once. Open it here to see the same start page they see.",
  },
  {
    id: "diagnostic-results",
    route: "/practice/diagnostic",
    search: DEMO_TUTORIAL_DIAGNOSTIC_SAMPLE_SEARCH,
    target: "diagnostic-results",
    title: "What you get after the diagnostic",
    body: "This sample sitting shows a summary of strengths, weak skills, and the next worksheet to build. The charts and item review sit below.",
  },
  {
    id: "open-bank",
    route: "/dashboard",
    target: "nav-question-bank",
    title: "Then open the question bank",
    body: "After the diagnostic, Question Bank is where you choose a subject, module, and skill.",
  },
  {
    id: "choose-skill",
    route: "/question-bank",
    target: "bank-filters",
    via: "nav-question-bank",
    title: "Choose the module and the skill",
    body: "Filter by subject, module, then skill. That is how you pick practice for the adaptive test. A prebuilt worksheet, or one you build, starts from these same skills.",
  },
  {
    id: "practice-question",
    route: TUTORIAL_QUESTION,
    search: "practice=true",
    target: "question-practice",
    title: "A student answers the question",
    body: "Subject and module sit on the item. Highlight is there for the sentences. The questions are written by tutors, in the style of the test.",
  },
  {
    id: "how-to-solve",
    route: TUTORIAL_QUESTION,
    search: "",
    target: "how-to-solve",
    title: "The correct answer, explained",
    body: "After they submit, How to solve it walks the item step by step. The correct choice is explained just under that.",
  },
  {
    id: "why-wrong",
    route: TUTORIAL_QUESTION,
    search: "",
    target: "why-wrong",
    title: "Why the other choices are wrong",
    body: "Each wrong choice gets one line on why it does not work. The student's pick is marked.",
  },
  {
    id: "common-trap",
    route: TUTORIAL_QUESTION,
    search: "",
    target: "common-trap",
    title: "The common trap",
    body: "The trap names the mistake students make on this skill, so you know what to teach next.",
  },
  {
    id: "next-topics",
    route: TUTORIAL_QUESTION,
    search: "",
    target: "skill-to-improve",
    title: "Topics for the next session",
    body: "After a missed question, tutors see the skill to practice next. Tap Build worksheet and the builder opens with that skill already chosen. Students never see this.",
  },
  {
    id: "question-notes",
    route: TUTORIAL_QUESTION,
    search: "",
    target: "question-notes",
    title: "Notes stay on the question",
    body: "My Notes is for what you want to remember about this item before the next session. Type a note, or draw the work on the scratch pad.",
  },
  {
    id: "prebuilt-or-own",
    route: "/worksheets",
    target: "worksheet-presets",
    via: "nav-worksheets",
    title: "Send a prebuilt set, or build your own",
    body: "Worksheets is where practice goes to a student. Browse a pre-set that is ready to assign, or build one from the skills you choose.",
  },
  {
    id: "build-worksheet",
    route: "/worksheets",
    target: "worksheet-skills",
    via: "assign-worksheet",
    title: "Create your own",
    body: "Assign to student opens the builder. Pick the skills from the lesson, then set how many questions to send. In the demo the students are samples. With a real class, this is the same screen.",
  },
];

/** Query the step requires, or null when any query is fine. */
export function tutorialSearch(step: DemoTutorialStep): string | null {
  if (step.search === undefined) return null;
  if (step.search === "") return "";
  return step.search.startsWith("?") ? step.search : `?${step.search}`;
}

/** Which worksheets screen this step highlights. Null when the step is not on Worksheets. */
export function tutorialWorksheetSurface(
  step?: DemoTutorialStep | null,
): "home" | "build" | null {
  if (!step || step.route !== "/worksheets") return null;
  return step.target === "worksheet-skills" ? "build" : "home";
}

export function isTutorialStepLocation(
  pathname: string,
  search: string,
  step: DemoTutorialStep | undefined,
  sampleBoardPath: string | null,
): boolean {
  if (!step) return false;
  const route = step.route === FIRST_SAMPLE_BOARD ? sampleBoardPath : step.route;
  if (!route || pathname !== route) return false;
  const want = tutorialSearch(step);
  if (want === null) return true;
  return search === want;
}

export function tutorialOpensRoadmap(step?: DemoTutorialStep | null): boolean {
  if (!step) return false;
  return (
    step.reveal === "roadmap" ||
    step.target === "student-roadmap" ||
    step.target === "view-diagnostic" ||
    step.target === "assign-next-worksheet"
  );
}

export function tutorialOpensSessionCard(step?: DemoTutorialStep | null): boolean {
  if (!step) return false;
  return (
    step.reveal === "session-card" ||
    step.target === "session-2-card" ||
    step.target === "assigned-worksheet"
  );
}

export function tutorialPreparesAssignedWorksheet(step?: DemoTutorialStep | null): boolean {
  return Boolean(step?.worksheetsBuild);
}

export function tutorialShowsAssignedWorksheet(step?: DemoTutorialStep | null): boolean {
  return step?.id === "worksheet-ready";
}

export function isDemoTutorialSessionCardTitle(title: string): boolean {
  return /session\s*2/i.test(title);
}

export function pickDemoTutorialAlgebraQuestionIds(
  questions: { id: string; tags?: { code: string }[] }[],
  count = DEMO_TUTORIAL_WORKSHEET_QUESTION_COUNT,
): string[] {
  const tagged = questions.filter((question) =>
    question.tags?.some((tag) => DEMO_TUTORIAL_ALGEBRA_TAGS.includes(tag.code)),
  );
  const pool = tagged.length > 0 ? tagged : questions;
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const question of pool) {
    if (!question.id || seen.has(question.id)) continue;
    seen.add(question.id);
    ids.push(question.id);
    if (ids.length >= count) break;
  }
  return ids;
}

export function worksheetsStateForTutorial(
  studentUid: string,
  returnTo: string,
): WorksheetsLocationState {
  return assignToStudentNavState(studentUid, {
    returnTo,
    suggestedTagCodes: DEMO_TUTORIAL_ALGEBRA_TAGS,
  });
}

function correctIndexes(count: number, want: number): Set<number> {
  const picked = new Set<number>();
  const target = Math.min(Math.max(want, 0), count);
  for (let index = 0; index < target; index += 1) {
    picked.add(Math.floor((index * count) / target));
  }
  let cursor = 0;
  while (picked.size < target && cursor < count) {
    picked.add(cursor);
    cursor += 1;
  }
  return picked;
}

function sampleChoiceAnswer(question: Question, wantCorrect: boolean): string | undefined {
  const choices = question.choices;
  if (!choices?.length) return undefined;
  if (wantCorrect) return choices.find((choice) => choice.isCorrect)?.id;
  return choices.find((choice) => !choice.isCorrect)?.id;
}

function sampleEventsFor(
  questions: Question[],
  correctCount: number,
): SessionAnalyticsEvent[] {
  const correct = correctIndexes(questions.length, correctCount);
  return questions.map((question, index) => {
    const isCorrect = correct.has(index);
    const answer = sampleChoiceAnswer(question, isCorrect);
    return {
      questionId: question.id,
      subject: question.subject,
      module: question.module,
      correct: isCorrect,
      elapsedSeconds: 42 + (index % 6) * 9,
      tags: question.tags.map((tag) => tag.code),
      contentVersion: question.contentVersion ?? 1,
      ...(answer ? { answer } : {}),
    };
  });
}

/** A finished diagnostic with beginner-level scores, for the onboarding tour. */
export function buildDemoTutorialDiagnosticSession(userId: string): PracticeSessionRecord {
  const exam = assembleDiagnosticExam();
  const ela = sampleEventsFor(exam.ela.questions, DEMO_TUTORIAL_SAMPLE_ELA_CORRECT);
  const math = sampleEventsFor(exam.math.questions, DEMO_TUTORIAL_SAMPLE_MATH_CORRECT);
  const events = [...ela, ...math];
  const correctCount = events.filter((event) => event.correct).length;
  const questions = diagnosticExamQuestions(exam);
  return {
    id: "demo-tutorial-sample-diagnostic",
    userId,
    sessionType: "diagnostic",
    assignmentId: null,
    tutorUid: null,
    title: "Sample diagnostic",
    tagCodes: [...new Set(events.flatMap((event) => event.tags))],
    questionIds: questions.map((question) => question.id),
    questionsAnswered: events.length,
    correctCount,
    accuracyPct: events.length === 0 ? 0 : Math.round((correctCount / events.length) * 100),
    totalTimeSeconds: Number(events.reduce((sum, event) => sum + event.elapsedSeconds, 0).toFixed(1)),
    events,
    completedAt: Timestamp.fromMillis(Date.UTC(2026, 9, 2, 16, 0)),
    endedReason: "submit",
    attemptNumber: 1,
    isBaseline: true,
  };
}

export function isDemoTutorialDiagnosticSample(search: string): boolean {
  const query = search.startsWith("?") ? search.slice(1) : search;
  return new URLSearchParams(query).get("sample") === "tutorial";
}

function storageKey(uid: string): string {
  return `drillmaster.demoTutorialComplete:${uid}`;
}

export function isDemoTutorialComplete(uid: string): boolean {
  try {
    return localStorage.getItem(storageKey(uid)) === "1";
  } catch {
    return false;
  }
}

export function markDemoTutorialComplete(uid: string): void {
  try {
    localStorage.setItem(storageKey(uid), "1");
  } catch {
    // Private mode can block storage. The tour can still be replayed this session.
  }
}
