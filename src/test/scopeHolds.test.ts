/**
 * Grade 8 scope eligibility: held versions never reach a current pool, originals stay in the
 * archive, and the diagnostic keeps 50/50 only through in-scope replacements.
 */
import { describe, expect, it } from "vitest";
import {
  filterCatalogForViewer,
  loadDiagnosticQuestionCatalog,
  loadFullPracticeCatalog,
  loadHeldAdvancedArchive,
  loadRevisedBank,
} from "@/data/questionCatalog";
import { GRADE8_SCOPE_HOLDS, scopeHoldFor } from "@/data/scopeHolds";
import { assembleDiagnosticExam } from "@/lib/shsatDiagnostic";
import { DIAGNOSTIC_ELA_QUESTION_IDS, DIAGNOSTIC_MATH_QUESTION_IDS } from "@/data/shsatDiagnosticForm";
import type { Question } from "@/types";
import type { UserRole } from "@/types/auth";

const heldBankIds = GRADE8_SCOPE_HOLDS.filter((h) => h.track === "bank").map((h) => h.id);
/** Holds added Dec 17, 2026 for versions too close to an official Pearson item (not audience scope). */
const COPY_HELD_DIAGNOSTIC_ELA = ["ELA-REB-003", "ELA-REB-005", "RE-DX-P1-Q5"];
const isCopyHold = (h: { reason: string }) => h.reason.startsWith("Too close to an official Pearson item");
/** Holds added Dec 17, 2026 for live versions whose skill is on none of the 20 official tests. */
const isOffTestHold = (h: { reason: string }) => h.reason.startsWith("Skill not on any of the 20 official SHSAT tests");
const OFF_TEST_HELD_DIAGNOSTIC_MATH = ["MATH-APP-009", "MATH-GEO-001"];
const COPY_HELD_DIAGNOSTIC_MATH = [
  "MATH-ALG-014",
  "MATH-ALG-016",
  "MATH-ALG-020",
  "MATH-ALG-024",
  "MATH-APP-001",
  "MATH-APP-008",
  "MATH-APP-012",
  "MATH-DAT-003",
  "MATH-DAT-DX05",
  "MATH-DAT-DX07",
  "MATH-DAT-DX08",
  "MATH-NUM-002",
  "MATH-NUM-004",
];

describe("scope hold list", () => {
  it("covers the 21 audience-held versions (18 unique IDs) and 83 too-close-to-Pearson holds", () => {
    const audience = GRADE8_SCOPE_HOLDS.filter((h) => !isCopyHold(h) && !isOffTestHold(h));
    expect(audience).toHaveLength(21);
    expect(new Set(audience.map((h) => h.id)).size).toBe(18);
    const copy = GRADE8_SCOPE_HOLDS.filter(isCopyHold);
    expect(copy).toHaveLength(83);
    expect(copy.filter((h) => h.track === "diagnostic" && h.id.startsWith("MATH-")).map((h) => h.id).sort()).toEqual(COPY_HELD_DIAGNOSTIC_MATH);
    expect(copy.filter((h) => h.track === "diagnostic" && !h.id.startsWith("MATH-")).map((h) => h.id).sort()).toEqual(COPY_HELD_DIAGNOSTIC_ELA);
    for (const hold of copy) expect(hold.clearedByContentVersion).not.toBeNull();
    const offTest = GRADE8_SCOPE_HOLDS.filter(isOffTestHold);
    expect(offTest).toHaveLength(17);
    expect(offTest.filter((h) => h.track === "diagnostic").map((h) => h.id).sort()).toEqual(OFF_TEST_HELD_DIAGNOSTIC_MATH);
  });

  it("names records that exist in their track", () => {
    const bank = new Set(loadRevisedBank().questions.map((q) => q.id));
    const diagnostic = new Set(loadDiagnosticQuestionCatalog().questions.map((q) => q.id));
    for (const hold of GRADE8_SCOPE_HOLDS) {
      expect((hold.track === "bank" ? bank : diagnostic).has(hold.id), `${hold.track}:${hold.id}`).toBe(true);
    }
  });

  it("clears only at or above the named content version", () => {
    const hold = GRADE8_SCOPE_HOLDS.find((h) => h.clearedByContentVersion !== null)!;
    const base = { id: hold.id, tags: [] } as unknown as Question;
    expect(scopeHoldFor({ ...base, contentVersion: 1 }, hold.track)).toBeDefined();
    expect(scopeHoldFor({ ...base, contentVersion: hold.clearedByContentVersion! }, hold.track)).toBeUndefined();
    const permanent = GRADE8_SCOPE_HOLDS.find((h) => h.clearedByContentVersion === null)!;
    expect(scopeHoldFor({ ...base, id: permanent.id, contentVersion: 9 }, permanent.track)).toBeDefined();
  });
});

describe("current pools exclude held versions", () => {
  const full = loadFullPracticeCatalog();

  it("full practice catalog (worksheets, assigned sets) serves no held version", () => {
    expect(full.questions.filter((q) => q.scopeHold).map((q) => q.id)).toEqual([]);
    const permanentlyHeld = GRADE8_SCOPE_HOLDS.filter(
      (h) => h.track === "bank" && h.clearedByContentVersion === null,
    ).map((h) => h.id);
    expect(full.questions.filter((q) => permanentlyHeld.includes(q.id)).map((q) => q.id)).toEqual([]);
  });

  it.each(["student", "demo", "tutor", "parent", undefined] as (UserRole | undefined)[])(
    "role %s sees no held version",
    (role) => {
      const catalog = filterCatalogForViewer(full, role);
      expect(catalog.questions.filter((q) => q.scopeHold)).toEqual([]);
      for (const nav of catalog.navigationData) {
        expect(JSON.stringify(nav)).not.toMatch(/"scopeHold"/);
      }
    },
  );

  it("cleared bank holds serve only the in-scope revision", () => {
    for (const hold of GRADE8_SCOPE_HOLDS.filter((h) => h.track === "bank" && h.clearedByContentVersion)) {
      const served = full.questions.find((q) => q.id === hold.id);
      if (served) expect(served.contentVersion).toBeGreaterThanOrEqual(hold.clearedByContentVersion!);
    }
  });

  it("serves MATH-ALG-114 without function notation", () => {
    const served = full.questions.find((q) => q.id === "MATH-ALG-114");
    expect(served?.contentVersion).toBe(2);
    expect(served?.stem).toMatch(/3x − 5/);
    expect(served?.stem).not.toMatch(/f\s*\(/);
  });

  it("keeps every held original in the archive with its hold attached", () => {
    const archive = loadHeldAdvancedArchive();
    expect(archive).toHaveLength(GRADE8_SCOPE_HOLDS.length);
    for (const { track, question } of archive) {
      expect(question.scopeHold?.audience).toBe("grade8");
      const hold = GRADE8_SCOPE_HOLDS.find((h) => h.id === question.id && h.track === track)!;
      if (!isCopyHold(hold) && !isOffTestHold(hold)) expect(question.contentVersion ?? 1).toBe(1);
    }
    expect(archive.filter((a) => a.track === "bank").map((a) => a.question.id).sort()).toEqual(
      [...heldBankIds].sort(),
    );
  });
});

describe("diagnostic form safety", () => {
  const exam = assembleDiagnosticExam();

  it("serves no held version", () => {
    const served = [...exam.ela.questions, ...exam.math.questions];
    expect(served.filter((q) => q.scopeHold).map((q) => q.id)).toEqual([]);
  });

  it("keeps the official counts and order, or reports exactly which slots are blocked", () => {
    const blocked = [...exam.ela.heldIds, ...exam.math.heldIds];
    expect(exam.ela.questions.length + exam.ela.heldIds.length).toBe(50);
    expect(exam.math.questions.length + exam.math.heldIds.length).toBe(50);
    expect(exam.isComplete).toBe(blocked.length === 0 && exam.ela.missingIds.length + exam.math.missingIds.length === 0);
    const servedOrder = exam.math.questions.map((q) => q.id);
    expect(servedOrder).toEqual(DIAGNOSTIC_MATH_QUESTION_IDS.filter((id) => !exam.math.heldIds.includes(id)));
    expect(exam.ela.questions.map((q) => q.id)).toEqual(
      DIAGNOSTIC_ELA_QUESTION_IDS.filter((id) => !exam.ela.heldIds.includes(id)),
    );
  });

  it("serves the Dec 17 held slots once their clearing rewrites are in the catalog", () => {
    // Holds stay on the list. A slot returns only when the served contentVersion reaches clearedByContentVersion.
    expect(exam.ela.heldIds).toEqual([]);
    expect(exam.math.heldIds).toEqual([]);
    expect(exam.ela.questions).toHaveLength(50);
    expect(exam.math.questions).toHaveLength(50);
    expect(exam.isComplete).toBe(true);
    const served = new Map([...exam.ela.questions, ...exam.math.questions].map((q) => [q.id, q]));
    for (const id of [...COPY_HELD_DIAGNOSTIC_ELA, ...COPY_HELD_DIAGNOSTIC_MATH, ...OFF_TEST_HELD_DIAGNOSTIC_MATH]) {
      const hold = GRADE8_SCOPE_HOLDS.find((h) => h.track === "diagnostic" && h.id === id);
      expect(hold?.clearedByContentVersion, id).toBeTruthy();
      expect(served.get(id)?.contentVersion, id).toBeGreaterThanOrEqual(hold!.clearedByContentVersion!);
    }
  });
});
