import { describe, expect, it } from "vitest";
import {
  fnv1aHex,
  questionContentFingerprint,
  questionFingerprintPayload,
} from "@/lib/questionFingerprint";
import type { Question } from "@/types";

function mcq(partial: Partial<Question> = {}): Question {
  return {
    id: "MATH-ALG-900",
    subject: "MATH",
    module: "1",
    subtype: "MC4_A-D",
    reviewStatus: "provisional",
    contentVersion: 1,
    stem: "What is 2 + 3?",
    choices: [
      { id: "a", label: "A", text: "4", isCorrect: false, explanation: "Off by one." },
      { id: "b", label: "B", text: "5", isCorrect: true, explanation: "Correct." },
    ],
    tags: [{ id: "t1", domain: "MATH", code: "NUM-INT", label: "Integers" }],
    solutionExplanation: "Add.",
    commonTrap: "Counting wrong.",
    createdAt: "2026-09-01T12:00:00Z",
    ...partial,
  };
}

describe("question content fingerprint", () => {
  it("is a stable, prefixed FNV-1a hex string", () => {
    expect(fnv1aHex("")).toBe("811c9dc5");
    expect(fnv1aHex("a")).toBe("e40c292c");
    const fp = questionContentFingerprint(mcq());
    expect(fp).toMatch(/^f1-[0-9a-f]{8}$/);
    expect(questionContentFingerprint(mcq())).toBe(fp);
  });

  it("ignores review status, tags, explanations, traps, choice IDs, module and timestamps", () => {
    const base = questionContentFingerprint(mcq());
    const changed = mcq({
      reviewStatus: "final",
      contentVersion: 3,
      module: "2",
      tags: [],
      solutionExplanation: "Different solution text.",
      commonTrap: "Different trap.",
      createdAt: "2027-01-01T00:00:00Z",
      timeToSolve: 30,
      choices: [
        { id: "a-v2", label: "A", text: "4", isCorrect: false, explanation: "New." },
        { id: "b-v2", label: "B", text: "5", isCorrect: true },
      ],
    });
    expect(questionContentFingerprint(changed)).toBe(base);
  });

  it("does not depend on object key order", () => {
    const reordered = {
      createdAt: "2026-09-01T12:00:00Z",
      tags: [],
      choices: [
        { isCorrect: false, text: "4", label: "A", id: "a" },
        { text: "5", isCorrect: true, id: "b", label: "B" },
      ],
      stem: "What is 2 + 3?",
      subtype: "MC4_A-D",
      module: "1",
      subject: "MATH",
      id: "MATH-ALG-900",
    } as Question;
    expect(questionContentFingerprint(reordered)).toBe(questionContentFingerprint(mcq()));
  });

  it("changes when the stem, a choice, the key or the passage changes", () => {
    const base = questionContentFingerprint(mcq());
    const variants: Question[] = [
      mcq({ stem: "What is 2 + 4?" }),
      mcq({ passageId: "ELA-RC-P01" }),
      mcq({
        choices: [
          { id: "a", label: "A", text: "6", isCorrect: false },
          { id: "b", label: "B", text: "5", isCorrect: true },
        ],
      }),
      mcq({
        choices: [
          { id: "a", label: "A", text: "4", isCorrect: true },
          { id: "b", label: "B", text: "5", isCorrect: false },
        ],
      }),
      mcq({
        choices: [
          { id: "a", label: "C", text: "4", isCorrect: false },
          { id: "b", label: "B", text: "5", isCorrect: true },
        ],
      }),
    ];
    for (const variant of variants) {
      expect(questionContentFingerprint(variant)).not.toBe(base);
    }
  });

  it("covers TEI answer data but not TEI solution text", () => {
    const ee = (answers: string[], solution: string) =>
      mcq({
        subtype: "INDY-EE",
        choices: undefined,
        ee: { acceptableAnswers: answers, inputPrefix: "x =", solutionExplanation: solution },
      });
    expect(questionContentFingerprint(ee(["5"], "one"))).toBe(
      questionContentFingerprint(ee(["5"], "two")),
    );
    expect(questionContentFingerprint(ee(["5"], "one"))).not.toBe(
      questionContentFingerprint(ee(["6"], "one")),
    );

    const ic = (correct: string) =>
      mcq({
        subtype: "INDY-IC",
        choices: undefined,
        ic: {
          segments: [{ type: "text", value: "Pick " }, { type: "slot", slotId: "s1" }],
          slots: [{ slotId: "s1", options: [{ id: "o1", text: "one" }, { id: "o2", text: "two" }] }],
          correctMapping: { s1: correct },
        },
      });
    expect(questionContentFingerprint(ic("o1"))).not.toBe(questionContentFingerprint(ic("o2")));

    const ms = (count: number) => mcq({ subtype: "INDY-MS", ms: { selectCount: count } });
    expect(questionContentFingerprint(ms(2))).not.toBe(questionContentFingerprint(ms(3)));

    const dnd = (zone: string) =>
      mcq({
        subtype: "INDY-DND",
        choices: undefined,
        dnd: {
          pool: [{ id: "p1", text: "x" }],
          zones: [{ id: "z1", prompt: zone }],
          correctMapping: { z1: "p1" },
        },
      });
    expect(questionContentFingerprint(dnd("Top"))).not.toBe(questionContentFingerprint(dnd("Bottom")));

    const cgt = (value: string) =>
      mcq({
        subtype: "INDY-CGT",
        cgt: { visual: { type: "table", headers: ["a"], rows: [[value]] } },
      });
    expect(questionContentFingerprint(cgt("1"))).not.toBe(questionContentFingerprint(cgt("2")));
  });

  it("serializes only student-facing fields", () => {
    const payload = JSON.parse(questionFingerprintPayload(mcq()));
    expect(Object.keys(payload).sort()).toEqual(["choices", "passageId", "stem"]);
    expect(payload.choices[0]).toEqual({ isCorrect: false, label: "A", text: "4" });
  });
});
