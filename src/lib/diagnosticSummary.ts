import { getTagLabel, isFormatTagCode, tagCategoryForCode } from "@/data/taggingScheme";
import {
  computeDiagnosticModuleBreakdown,
  computeDiagnosticStrands,
  diagnosticStrandForEvent,
  type DiagnosticStrandId,
  type DiagnosticStrandStat,
} from "@/lib/diagnosticReport";
import type { DiagnosticEndReason } from "@/types/practiceSession";
import type { SessionAnalyticsEvent } from "@/types/sessionAnalytics";

export type DiagnosticSummaryAudience = "tutor" | "student" | "parent";

export type DiagnosticCategoryStatus = "strength" | "solid" | "watch" | "priority";

export interface DiagnosticSkillInsight {
  code: string;
  label: string;
  strandId: DiagnosticStrandId;
  n: number;
  correct: number;
  missed: number;
  accuracyPct: number;
  avgTimeSeconds: number;
}

export interface DiagnosticCategoryInsight {
  id: DiagnosticStrandId;
  label: string;
  group: "ELA" | "MATH";
  correct: number;
  total: number;
  accuracyPct: number;
  avgTimeSeconds: number;
  slow: boolean;
  rushed: boolean;
  status: DiagnosticCategoryStatus;
  weakSkills: DiagnosticSkillInsight[];
  sentence: string;
}

export interface DiagnosticSummary {
  overallCorrect: number;
  overallTotal: number;
  overallAccuracyPct: number;
  elaCorrect: number;
  elaTotal: number;
  elaAccuracyPct: number | null;
  mathCorrect: number;
  mathTotal: number;
  mathAccuracyPct: number | null;
  unanswered: number;
  headline: string;
  notes: string[];
  categories: DiagnosticCategoryInsight[];
  recommendedSkills: DiagnosticSkillInsight[];
  recommendedTagCodes: string[];
  nextSteps: string[];
}

export interface DiagnosticSummaryInput {
  events: SessionAnalyticsEvent[];
  audience: DiagnosticSummaryAudience;
  endedReason?: DiagnosticEndReason;
  studentName?: string;
}

const STATUS_LABEL: Record<DiagnosticCategoryStatus, string> = {
  strength: "Strength",
  solid: "Solid",
  watch: "Watch",
  priority: "Priority",
};

const CATEGORY_PROSE_LABEL: Record<DiagnosticStrandId, string> = {
  rc: "Reading Comprehension",
  re: "Revising & Editing",
  num: "Number",
  alg: "Algebra",
  geo: "Geometry",
  dat: "Data",
  app: "Applied math",
};

export function diagnosticCategoryProseLabel(id: DiagnosticStrandId): string {
  return CATEGORY_PROSE_LABEL[id];
}

export function diagnosticCategoryStatusLabel(status: DiagnosticCategoryStatus): string {
  return STATUS_LABEL[status];
}

export function diagnosticSummaryAudience(input: {
  role?: string | null;
  viewAsStudent?: boolean;
}): DiagnosticSummaryAudience {
  if (input.viewAsStudent || input.role === "student") return "student";
  if (input.role === "parent") return "parent";
  if (input.role === "tutor" || input.role === "demo") return "tutor";
  return "student";
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function joinList(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function pct(correct: number, total: number): number | null {
  return total ? Math.round((correct / total) * 100) : null;
}

function skillPhrase(skill: DiagnosticSkillInsight): string {
  if (skill.n === 1) {
    return skill.correct === 1 ? skill.label : `${skill.label}, missed the 1 item`;
  }
  return `${skill.label}, ${skill.correct} of ${skill.n}`;
}

function categoryStatus(correct: number, total: number): DiagnosticCategoryStatus {
  if (total <= 0) return "watch";
  if (correct === total) return "strength";
  const accuracy = (correct / total) * 100;
  if (total < 3) {
    return accuracy < 50 ? "priority" : "watch";
  }
  if (accuracy >= 90) return "strength";
  if (accuracy >= 75) return "solid";
  if (accuracy >= 60) return "watch";
  return "priority";
}

function contentTags(event: SessionAnalyticsEvent): string[] {
  return event.tags.filter((tag) => !isFormatTagCode(tag));
}

function skillStatsForStrand(
  strandId: DiagnosticStrandId,
  events: SessionAnalyticsEvent[],
): DiagnosticSkillInsight[] {
  const buckets = new Map<string, { n: number; correct: number; timeSum: number }>();
  for (const event of events) {
    for (const code of contentTags(event)) {
      if (tagCategoryForCode(code) !== strandId) continue;
      const cur = buckets.get(code) ?? { n: 0, correct: 0, timeSum: 0 };
      cur.n += 1;
      cur.correct += event.correct ? 1 : 0;
      cur.timeSum += Number(event.elapsedSeconds) || 0;
      buckets.set(code, cur);
    }
  }
  return [...buckets.entries()]
    .map(([code, value]) => ({
      code,
      label: getTagLabel(code),
      strandId,
      n: value.n,
      correct: value.correct,
      missed: value.n - value.correct,
      accuracyPct: value.n ? Math.round((value.correct / value.n) * 100) : 0,
      avgTimeSeconds: value.n ? value.timeSum / value.n : 0,
    }))
    .sort(
      (a, b) =>
        a.accuracyPct - b.accuracyPct || b.missed - a.missed || b.n - a.n || a.label.localeCompare(b.label),
    );
}

function paceFlags(
  avgTimeSeconds: number,
  total: number,
  accuracyPct: number,
  peerAvg: number,
): { slow: boolean; rushed: boolean } {
  if (total < 4 || peerAvg <= 0 || avgTimeSeconds <= 0) return { slow: false, rushed: false };
  const slow = avgTimeSeconds >= 60 && avgTimeSeconds >= peerAvg * 1.3 && avgTimeSeconds >= peerAvg + 15;
  const rushed =
    accuracyPct < 60 && avgTimeSeconds <= 25 && avgTimeSeconds <= peerAvg * 0.6 && avgTimeSeconds <= peerAvg - 10;
  return { slow, rushed };
}

function categorySentence(category: Omit<DiagnosticCategoryInsight, "sentence">): string {
  const parts = [`${category.label}: ${category.correct} of ${category.total} correct.`];
  if (category.status === "strength" && !category.slow) {
    parts.push("This is a strength.");
  } else if (category.status === "priority") {
    parts.push("Start here.");
  } else if (category.status === "watch") {
    parts.push("This needs a short review.");
  }
  if (category.slow) {
    parts.push(
      category.accuracyPct >= 70
        ? "Accuracy is fine, but this area was slower than the other areas in the same section."
        : "This area was also slower than the other areas in the same section.",
    );
  }
  if (category.rushed) {
    parts.push("Answers came quickly, and accuracy was low. Slow down and check the work.");
  }
  if (
    category.weakSkills.length > 0 &&
    (category.status === "watch" || category.status === "priority")
  ) {
    parts.push(`Weaker skills: ${category.weakSkills.map(skillPhrase).join("; ")}.`);
  }
  return parts.join(" ");
}

function pickRecommendedSkills(categories: DiagnosticCategoryInsight[]): DiagnosticSkillInsight[] {
  const picked: DiagnosticSkillInsight[] = [];
  const used = new Set<string>();
  const takenByCategory = new Map<DiagnosticStrandId, number>();
  const pool = [...categories]
    .filter((category) => category.weakSkills.length > 0)
    .sort((a, b) => a.accuracyPct - b.accuracyPct || b.total - a.total);

  const takeOne = (category: DiagnosticCategoryInsight) => {
    if (picked.length >= 5) return;
    if ((takenByCategory.get(category.id) ?? 0) >= 2) return;
    const skill = category.weakSkills.find((row) => !used.has(row.code) && row.missed > 0);
    if (!skill) return;
    used.add(skill.code);
    takenByCategory.set(category.id, (takenByCategory.get(category.id) ?? 0) + 1);
    picked.push(skill);
  };

  for (const category of pool) takeOne(category);
  for (const category of pool) takeOne(category);
  return picked;
}

function missWord(count: number): string {
  return count === 1 ? "1 miss" : `${count} misses`;
}

function buildHeadline(input: {
  audience: DiagnosticSummaryAudience;
  studentName?: string;
  overallTotal: number;
  elaCorrect: number;
  elaTotal: number;
  mathCorrect: number;
  mathTotal: number;
  categories: DiagnosticCategoryInsight[];
  missed: number;
}): string {
  if (input.missed === 0) {
    if (input.audience === "student") return "Every question was correct.";
    if (input.studentName) return `${input.studentName} got every question correct.`;
    return "Every question was correct.";
  }

  const lowest = [...input.categories].sort(
    (a, b) => a.accuracyPct - b.accuracyPct || b.total - a.total,
  )[0];
  const elaMissed = input.elaTotal - input.elaCorrect;
  const mathMissed = input.mathTotal - input.mathCorrect;
  const who =
    input.audience === "student"
      ? `You missed ${input.missed} of ${input.overallTotal}.`
      : input.studentName
        ? `${input.studentName} missed ${input.missed} of ${input.overallTotal}.`
        : `${input.missed} of ${input.overallTotal} missed.`;
  const lowestLine = lowest
    ? ` Lowest area: ${diagnosticCategoryProseLabel(lowest.id)}, ${lowest.correct} of ${lowest.total}.`
    : "";
  const sectionBits = [
    input.elaTotal > 0 ? `ELA ${missWord(elaMissed)}` : "",
    input.mathTotal > 0 ? `Math ${missWord(mathMissed)}` : "",
  ].filter(Boolean);
  const sectionLine = sectionBits.length > 0 ? ` ${sectionBits.join(". ")}.` : "";
  return `${who}${lowestLine}${sectionLine}`;
}

function buildNextSteps(input: {
  audience: DiagnosticSummaryAudience;
  recommendedSkills: DiagnosticSkillInsight[];
  priorities: DiagnosticCategoryInsight[];
  watches: DiagnosticCategoryInsight[];
  slowStrengths: DiagnosticCategoryInsight[];
  unanswered: number;
  missed: number;
}): string[] {
  const skills = input.recommendedSkills.map((skill) => skill.label);
  const skillText = skills.length > 0 ? joinList(skills) : "";
  const steps: string[] = [];

  if (input.audience === "tutor") {
    if (skillText) {
      steps.push("Build a worksheet on the skills below.");
    } else if (input.missed > 0) {
      steps.push("Review the missed items with the student and name the skill on each miss.");
    } else {
      steps.push("Keep the strong areas warm with a short mixed set.");
    }
    if (input.unanswered > 0) {
      steps.push("Check pacing. Unanswered items were scored incorrect.");
    }
    if (input.slowStrengths.length > 0) {
      steps.push(
        `Add timed practice on ${joinList(input.slowStrengths.map((row) => diagnosticCategoryProseLabel(row.id)))}.`,
      );
    }
    if (input.missed > 0) {
      steps.push("Go through the misses in the item review before assigning new work.");
    }
  } else if (input.audience === "student") {
    if (skillText) {
      steps.push("Practice the skills below next.");
    } else if (input.missed > 0) {
      steps.push("Review the questions you missed and read each explanation.");
    } else {
      steps.push("Keep a short mixed practice set so the strong areas stay sharp.");
    }
    if (input.missed > 0) {
      steps.push("Then review the missed questions and read why the correct answer works.");
    }
    if (input.unanswered > 0) {
      steps.push("Leave time to finish every question. Unanswered items count as incorrect.");
    }
    if (input.slowStrengths.length > 0) {
      steps.push(
        `You were accurate on ${joinList(input.slowStrengths.map((row) => diagnosticCategoryProseLabel(row.id)))}, but slower there. Try a few of those items with a timer.`,
      );
    }
  } else {
    if (input.priorities.length > 0 || input.watches.length > 0) {
      const focus = [...input.priorities, ...input.watches];
      steps.push(
        `Ask the tutor to start with ${joinList(focus.slice(0, 2).map((row) => diagnosticCategoryProseLabel(row.id)))}.`,
      );
    }
    if (skillText) {
      steps.push("The next topics are listed below.");
    } else if (input.missed > 0) {
      steps.push("Ask the tutor to review the missed questions together.");
    } else {
      steps.push("The next step is a short mixed review to keep the strong areas warm.");
    }
    if (input.unanswered > 0) {
      steps.push("Some questions were left unanswered when time ran out. Pacing is part of the next plan.");
    }
  }

  return steps.slice(0, 4);
}

function unansweredCount(events: SessionAnalyticsEvent[], endedReason?: DiagnosticEndReason): number {
  if (endedReason !== "time") return 0;
  return events.filter((event) => !event.correct && !event.answer).length;
}

export function buildDiagnosticSummary(input: DiagnosticSummaryInput): DiagnosticSummary | null {
  const events = input.events;
  if (events.length === 0) return null;

  const strandStats = computeDiagnosticStrands(events);
  const strandRows = [...strandStats.ela, ...strandStats.math].filter((row) => row.total > 0);
  const eventsByStrand = new Map<DiagnosticStrandId, SessionAnalyticsEvent[]>();
  for (const event of events) {
    const strand = diagnosticStrandForEvent(event);
    if (!strand) continue;
    const list = eventsByStrand.get(strand) ?? [];
    list.push(event);
    eventsByStrand.set(strand, list);
  }

  const draftCategories = strandRows.map((row: DiagnosticStrandStat) => {
    const strandEvents = eventsByStrand.get(row.id) ?? [];
    const timeSum = strandEvents.reduce((sum, event) => sum + (Number(event.elapsedSeconds) || 0), 0);
    const avgTimeSeconds = strandEvents.length ? timeSum / strandEvents.length : 0;
    const skills = skillStatsForStrand(row.id, strandEvents);
    const weakSkills = skills
      .filter((skill) => skill.missed > 0)
      .sort((a, b) => b.missed - a.missed || a.accuracyPct - b.accuracyPct || b.n - a.n)
      .slice(0, 4);
    return {
      id: row.id,
      label: row.label,
      group: row.group,
      correct: row.correct,
      total: row.total,
      accuracyPct: row.accuracyPct ?? 0,
      avgTimeSeconds,
      slow: false,
      rushed: false,
      status: categoryStatus(row.correct, row.total),
      weakSkills,
    };
  });

  const categories: DiagnosticCategoryInsight[] = draftCategories.map((category) => {
    const peers = draftCategories.filter((row) => row.group === category.group && row.id !== category.id);
    const peerAvg = median(peers.map((row) => row.avgTimeSeconds).filter((value) => value > 0));
    const pace = paceFlags(category.avgTimeSeconds, category.total, category.accuracyPct, peerAvg);
    const withPace = { ...category, slow: pace.slow, rushed: pace.rushed };
    return { ...withPace, sentence: categorySentence(withPace) };
  });

  const overallCorrect = events.filter((event) => event.correct).length;
  const overallTotal = events.length;
  const elaEvents = events.filter((event) => event.subject === "ELA");
  const mathEvents = events.filter((event) => event.subject === "MATH");
  const elaCorrect = elaEvents.filter((event) => event.correct).length;
  const mathCorrect = mathEvents.filter((event) => event.correct).length;
  const unanswered = unansweredCount(events, input.endedReason);
  const missed = overallTotal - overallCorrect;
  const priorities = categories.filter((row) => row.status === "priority");
  const watches = categories.filter((row) => row.status === "watch");
  const recommendedSkills = pickRecommendedSkills(categories);
  const modules = computeDiagnosticModuleBreakdown(events);
  const module1 = modules.overall[0];
  const module2 = modules.overall[1];
  const notes: string[] = [];

  if (unanswered > 0) {
    notes.push(
      `Time ran out with ${unanswered} unanswered. Those items count as incorrect, so check pacing as well as content.`,
    );
  }
  if (
    module1?.accuracyPct != null &&
    module2?.accuracyPct != null &&
    module1.total > 0 &&
    module2.total > 0
  ) {
    if (module2.accuracyPct + 15 <= module1.accuracyPct) {
      notes.push("Module 2 was weaker than Module 1. Review the harder items and stamina near the end of each section.");
    } else if (module1.accuracyPct + 15 <= module2.accuracyPct) {
      notes.push("Module 1 was weaker than Module 2. Start with the earlier items in each section.");
    }
  }

  const slowStrengths = categories.filter((row) => row.slow && row.accuracyPct >= 70);
  const elaAccuracyPct = pct(elaCorrect, elaEvents.length);
  const mathAccuracyPct = pct(mathCorrect, mathEvents.length);
  const overallAccuracyPct = pct(overallCorrect, overallTotal) ?? 0;

  return {
    overallCorrect,
    overallTotal,
    overallAccuracyPct,
    elaCorrect,
    elaTotal: elaEvents.length,
    elaAccuracyPct,
    mathCorrect,
    mathTotal: mathEvents.length,
    mathAccuracyPct,
    unanswered,
    headline: buildHeadline({
      audience: input.audience,
      studentName: input.studentName,
      overallTotal,
      elaCorrect,
      elaTotal: elaEvents.length,
      mathCorrect,
      mathTotal: mathEvents.length,
      categories,
      missed,
    }),
    notes,
    categories,
    recommendedSkills,
    recommendedTagCodes: recommendedSkills.map((skill) => skill.code),
    nextSteps: buildNextSteps({
      audience: input.audience,
      recommendedSkills,
      priorities,
      watches,
      slowStrengths,
      unanswered,
      missed,
    }),
  };
}
