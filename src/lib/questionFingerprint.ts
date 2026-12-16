import type { Question } from "@/types";

/**
 * Content fingerprint for Jed's final approval.
 *
 * Covers only what a student sees and is graded on: the stem, the linked passage ID, each choice's
 * label, text and correctness, and the TEI spec data (dnd, ee, cgt, wp, ic, ms, hs, gif). Review
 * status, tags, module, explanations, common traps, choice IDs and timestamps are left out, so a
 * feedback-only revision keeps the same fingerprint and a changed stem, choice or key does not.
 *
 * The `f1-` prefix names the algorithm (FNV-1a, 32-bit, over canonical JSON). Change the prefix if
 * the algorithm or the field list ever changes, because stored approvals compare these strings.
 */
export const QUESTION_FINGERPRINT_PREFIX = "f1-";

const SPEC_KEYS = ["dnd", "ee", "cgt", "wp", "ic", "ms", "hs", "gif"] as const;

/** Keys dropped at any depth inside TEI specs: solution text is not student-facing task content. */
const OMITTED_SPEC_KEYS = new Set(["solutionExplanation", "explanation", "commonTrap"]);

/** JSON with sorted object keys and undefined values dropped, so key order never matters. */
function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      if (OMITTED_SPEC_KEYS.has(key)) continue;
      const item = (value as Record<string, unknown>)[key];
      if (item === undefined) continue;
      out[key] = canonicalize(item);
    }
    return out;
  }
  return value;
}

/** The student-facing content that an approval covers, in canonical form. */
export function questionFingerprintPayload(question: Question): string {
  const payload: Record<string, unknown> = {
    stem: question.stem ?? "",
    passageId: question.passageId ?? null,
    choices: (question.choices ?? []).map((choice) => ({
      label: choice.label,
      text: choice.text,
      isCorrect: choice.isCorrect === true,
    })),
  };
  for (const key of SPEC_KEYS) {
    const spec = question[key];
    if (spec !== undefined && spec !== null) payload[key] = spec;
  }
  return JSON.stringify(canonicalize(payload));
}

/** FNV-1a 32-bit over UTF-16 code units, as 8 lowercase hex digits. */
export function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function questionContentFingerprint(question: Question): string {
  return `${QUESTION_FINGERPRINT_PREFIX}${fnv1aHex(questionFingerprintPayload(question))}`;
}
