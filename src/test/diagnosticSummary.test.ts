import { describe, expect, it } from "vitest";
import { isFormatTagCode } from "@/data/taggingScheme";
import { buildDemoTutorialDiagnosticSession } from "@/lib/demoTutorial";
import {
  buildDiagnosticSummary,
  diagnosticSummaryAudience,
} from "@/lib/diagnosticSummary";
import type { SessionAnalyticsEvent } from "@/types/sessionAnalytics";

function event(
  partial: Partial<SessionAnalyticsEvent> & Pick<SessionAnalyticsEvent, "questionId" | "subject" | "tags" | "correct">,
): SessionAnalyticsEvent {
  return {
    module: "1",
    elapsedSeconds: 50,
    ...partial,
  };
}

describe("diagnostic summary audience", () => {
  it("maps roles to the matching next-step voice", () => {
    expect(diagnosticSummaryAudience({ role: "tutor" })).toBe("tutor");
    expect(diagnosticSummaryAudience({ role: "demo" })).toBe("tutor");
    expect(diagnosticSummaryAudience({ role: "student" })).toBe("student");
    expect(diagnosticSummaryAudience({ role: "parent" })).toBe("parent");
    expect(diagnosticSummaryAudience({ role: "tutor", viewAsStudent: true })).toBe("student");
  });
});

describe("buildDiagnosticSummary", () => {
  it("returns null when there are no events", () => {
    expect(buildDiagnosticSummary({ events: [], audience: "tutor" })).toBeNull();
  });

  it("names the weaker section and recommends missed content skills only", () => {
    const events: SessionAnalyticsEvent[] = [
      event({ questionId: "rc1", subject: "ELA", tags: ["RC-INF", "INDY-MCQ"], correct: false, answer: "A" }),
      event({ questionId: "rc2", subject: "ELA", tags: ["RC-INF", "INDY-MCQ"], correct: false, answer: "B" }),
      event({ questionId: "rc3", subject: "ELA", tags: ["RC-EV", "INDY-MCQ"], correct: true, answer: "C" }),
      event({ questionId: "rc4", subject: "ELA", tags: ["RC-EV", "INDY-MCQ"], correct: true, answer: "A" }),
      event({ questionId: "re1", subject: "ELA", tags: ["RE-PRO", "INDY-MCQ"], correct: false, answer: "D" }),
      event({ questionId: "re2", subject: "ELA", tags: ["RE-SVA", "INDY-MCQ"], correct: true, answer: "B" }),
      event({ questionId: "m1", subject: "MATH", tags: ["ALG-LIN", "INDY-MCQ"], correct: true, answer: "A" }),
      event({ questionId: "m2", subject: "MATH", tags: ["ALG-LIN", "INDY-MCQ"], correct: true, answer: "B" }),
      event({ questionId: "m3", subject: "MATH", tags: ["NUM-FR", "INDY-MCQ"], correct: true, answer: "C" }),
      event({ questionId: "m4", subject: "MATH", tags: ["NUM-FR", "INDY-MCQ"], correct: true, answer: "D" }),
    ];

    const summary = buildDiagnosticSummary({ events, audience: "tutor" });
    expect(summary).not.toBeNull();
    expect(summary?.overallCorrect).toBe(7);
    expect(summary?.overallTotal).toBe(10);
    expect(summary?.elaCorrect).toBe(3);
    expect(summary?.elaTotal).toBe(6);
    expect(summary?.mathCorrect).toBe(4);
    expect(summary?.mathTotal).toBe(4);
    expect(summary?.headline).toContain("3 of 10 missed.");
    expect(summary?.headline).toContain("ELA 3 misses");

    const reading = summary?.categories.find((row) => row.id === "rc");
    const revising = summary?.categories.find((row) => row.id === "re");
    const algebra = summary?.categories.find((row) => row.id === "alg");
    expect(reading?.correct).toBe(2);
    expect(reading?.total).toBe(4);
    expect(reading?.status).toBe("priority");
    expect(revising?.correct).toBe(1);
    expect(revising?.total).toBe(2);
    expect(revising?.status).toBe("watch");
    expect(algebra?.status).toBe("strength");
    expect(revising?.sentence).toContain("Revising & Editing: 1 of 2 correct.");
    expect(revising?.weakSkills.map((skill) => skill.code)).toEqual(["RE-PRO"]);

    expect(summary?.recommendedTagCodes).toContain("RC-INF");
    expect(summary?.recommendedTagCodes).toContain("RE-PRO");
    expect(summary?.recommendedTagCodes.length).toBeLessThanOrEqual(5);
    expect(summary?.recommendedTagCodes.every((code) => !isFormatTagCode(code))).toBe(true);
    expect(summary?.recommendedSkills.every((skill) => skill.missed > 0)).toBe(true);
    expect(summary?.nextSteps.some((step) => /worksheet/i.test(step))).toBe(true);
    expect(JSON.stringify(summary)).not.toMatch(/—/);
  });

  it("uses student and parent next steps without inventing skills", () => {
    const events: SessionAnalyticsEvent[] = [
      event({ questionId: "a", subject: "ELA", tags: ["RC-VOC"], correct: false, answer: "A" }),
      event({ questionId: "b", subject: "ELA", tags: ["RC-VOC"], correct: true, answer: "B" }),
      event({ questionId: "c", subject: "MATH", tags: ["GEO-TRI"], correct: false, answer: "C" }),
      event({ questionId: "d", subject: "MATH", tags: ["GEO-TRI"], correct: false, answer: "D" }),
    ];
    const student = buildDiagnosticSummary({ events, audience: "student" });
    const parent = buildDiagnosticSummary({
      events,
      audience: "parent",
      studentName: "Avery Chen",
    });
    expect(student?.headline.startsWith("You missed 3 of 4.")).toBe(true);
    expect(student?.nextSteps[0]).toMatch(/^Practice /);
    expect(parent?.headline.startsWith("Avery Chen missed 3 of 4.")).toBe(true);
    expect(parent?.nextSteps.some((step) => /tutor/i.test(step))).toBe(true);
    expect(student?.recommendedTagCodes).toEqual(parent?.recommendedTagCodes);
  });

  it("flags a slow strong category and a timed-out sitting", () => {
    const events: SessionAnalyticsEvent[] = [
      event({
        questionId: "re1",
        subject: "ELA",
        tags: ["RE-SEN"],
        correct: true,
        answer: "A",
        elapsedSeconds: 95,
      }),
      event({
        questionId: "re2",
        subject: "ELA",
        tags: ["RE-SEN"],
        correct: true,
        answer: "B",
        elapsedSeconds: 100,
      }),
      event({
        questionId: "re3",
        subject: "ELA",
        tags: ["RE-WC"],
        correct: true,
        answer: "C",
        elapsedSeconds: 90,
      }),
      event({
        questionId: "re4",
        subject: "ELA",
        tags: ["RE-WC"],
        correct: true,
        answer: "D",
        elapsedSeconds: 92,
      }),
      event({
        questionId: "rc1",
        subject: "ELA",
        tags: ["RC-MI"],
        correct: true,
        answer: "A",
        elapsedSeconds: 40,
      }),
      event({
        questionId: "rc2",
        subject: "ELA",
        tags: ["RC-MI"],
        correct: true,
        answer: "B",
        elapsedSeconds: 42,
      }),
      event({
        questionId: "rc3",
        subject: "ELA",
        tags: ["RC-EV"],
        correct: false,
        elapsedSeconds: 0,
      }),
      event({
        questionId: "rc4",
        subject: "ELA",
        tags: ["RC-EV"],
        correct: true,
        answer: "C",
        elapsedSeconds: 38,
      }),
    ];
    const summary = buildDiagnosticSummary({
      events,
      audience: "tutor",
      endedReason: "time",
    });
    const revising = summary?.categories.find((row) => row.id === "re");
    expect(revising?.status).toBe("strength");
    expect(revising?.slow).toBe(true);
    expect(revising?.sentence).toContain("slower than the other areas");
    expect(summary?.unanswered).toBe(1);
    expect(summary?.notes.some((note) => /Time ran out with 1 unanswered/.test(note))).toBe(true);
    expect(summary?.nextSteps.some((step) => /pacing/i.test(step))).toBe(true);
  });

  it("summarizes the tutorial sample sitting with matching scores", () => {
    const session = buildDemoTutorialDiagnosticSession("demo-tutor");
    const summary = buildDiagnosticSummary({
      events: session.events,
      audience: "tutor",
      endedReason: "submit",
    });
    expect(summary?.overallCorrect).toBe(session.correctCount);
    expect(summary?.overallTotal).toBe(session.events.length);
    expect(summary?.elaCorrect).toBe(session.events.filter((row) => row.subject === "ELA" && row.correct).length);
    expect(summary?.mathCorrect).toBe(session.events.filter((row) => row.subject === "MATH" && row.correct).length);
    expect(summary?.recommendedTagCodes.length).toBeGreaterThan(0);
    expect(summary?.recommendedTagCodes.length).toBeLessThanOrEqual(5);
    for (const code of summary?.recommendedTagCodes ?? []) {
      expect(isFormatTagCode(code)).toBe(false);
      expect(session.events.some((event) => event.tags.includes(code) && !event.correct)).toBe(true);
    }
    expect(summary?.categories.every((row) => row.sentence.includes(`${row.correct} of ${row.total}`))).toBe(
      true,
    );
    expect(summary?.recommendedTagCodes.some((code) => code.startsWith("RC-") || code.startsWith("RE-"))).toBe(
      true,
    );
    expect(summary?.recommendedTagCodes.some((code) => !code.startsWith("RC-") && !code.startsWith("RE-"))).toBe(
      true,
    );
  });

  it("starts a high score with the watch category, not a pace note", () => {
    const events: SessionAnalyticsEvent[] = [
      ...Array.from({ length: 8 }, (_, index) =>
        event({
          questionId: `geo${index}`,
          subject: "MATH",
          tags: [index < 2 ? "GEO-COO" : index < 4 ? "GEO-TRI" : "GEO-ARV"],
          correct: index >= 3,
          answer: "A",
          elapsedSeconds: 50,
        }),
      ),
      ...Array.from({ length: 11 }, (_, index) =>
        event({
          questionId: `dat${index}`,
          subject: "MATH",
          tags: ["DAT-STA"],
          correct: index !== 0,
          answer: "B",
          elapsedSeconds: 95,
        }),
      ),
      ...Array.from({ length: 13 }, (_, index) =>
        event({
          questionId: `alg${index}`,
          subject: "MATH",
          tags: ["ALG-LIN"],
          correct: index !== 0,
          answer: "C",
          elapsedSeconds: 48,
        }),
      ),
    ];
    const summary = buildDiagnosticSummary({ events, audience: "tutor" });
    expect(summary?.categories.find((row) => row.id === "geo")?.status).toBe("watch");
    expect(summary?.categories.find((row) => row.id === "alg")?.weakSkills.some((skill) => skill.missed > 0)).toBe(
      true,
    );
    expect(summary?.headline).toContain("Lowest area: Geometry, 5 of 8.");
    expect(summary?.headline).not.toMatch(/slower than the other areas/);
    expect(summary?.recommendedTagCodes).toEqual(expect.arrayContaining(["GEO-COO", "GEO-TRI"]));
  });

  it("does not call a strong sitting a mixed review when misses remain", () => {
    const events: SessionAnalyticsEvent[] = [
      event({ questionId: "rc1", subject: "ELA", tags: ["RC-MI"], correct: true, answer: "A" }),
      event({ questionId: "rc2", subject: "ELA", tags: ["RC-EV"], correct: true, answer: "B" }),
      event({ questionId: "rc3", subject: "ELA", tags: ["RC-INF"], correct: true, answer: "C" }),
      event({ questionId: "rc4", subject: "ELA", tags: ["RC-VOC"], correct: false, answer: "D" }),
      event({ questionId: "m1", subject: "MATH", tags: ["ALG-LIN"], correct: true, answer: "A" }),
      event({ questionId: "m2", subject: "MATH", tags: ["ALG-EXP"], correct: true, answer: "B" }),
      event({ questionId: "m3", subject: "MATH", tags: ["NUM-FR"], correct: true, answer: "C" }),
      event({ questionId: "m4", subject: "MATH", tags: ["DAT-STA"], correct: true, answer: "D" }),
    ];
    const summary = buildDiagnosticSummary({ events, audience: "tutor" });
    expect(summary?.overallCorrect).toBe(7);
    expect(summary?.overallTotal).toBe(8);
    expect(summary?.headline).toContain("1 of 8 missed.");
    expect(summary?.categories.find((row) => row.id === "rc")?.weakSkills.map((skill) => skill.code)).toEqual([
      "RC-VOC",
    ]);
    expect(summary?.headline).not.toMatch(/mixed review of any misses/);
  });
});
