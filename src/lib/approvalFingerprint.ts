/**
 * Content fingerprints for Jed's final approval.
 *
 * An approval is for one exact version of a question. When Jed approves, the question's
 * fingerprint is stored with the approval. If the content later changes (a revision, an
 * in-place fix, or a change to its passage), the fingerprints stop matching and the approval
 * no longer counts: the question shows as provisional again and returns to Jed's queue.
 *
 * The fingerprint covers what a student or tutor reads: stem, choices, interaction specs,
 * explanation, trap note, and the linked passage. Tags, module, timing and other metadata
 * are left out, so retagging does not reset an approval.
 */
import type { Passage, Question } from "@/types";

const CONTENT_FIELDS = [
  "stem",
  "commonTrap",
  "solutionExplanation",
  "choices",
  "dnd",
  "ee",
  "cgt",
  "wp",
  "ic",
  "ms",
  "hs",
  "gif",
  "passageId",
] as const satisfies readonly (keyof Question)[];

/** JSON with sorted object keys, so key order in source files never changes the result. */
function stableStringify(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(",")}}`;
}

/** cyrb53: a fast 53-bit string hash. Not cryptographic; it only has to notice edits. */
function cyrb53(text: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const value = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return value.toString(16).padStart(14, "0");
}

export function questionContentFingerprint(question: Question, passage?: Passage | null): string {
  const content: Record<string, unknown> = {};
  for (const field of CONTENT_FIELDS) content[field] = question[field];
  if (passage) {
    content.passage = { title: passage.title, body: passage.body, sourceMeta: passage.sourceMeta };
  }
  return `v1:${cyrb53(stableStringify(content))}`;
}

/** Fingerprint of every question in a catalog, with its passage. */
export function buildFingerprintMap(
  questions: Question[],
  passages: Passage[],
): Map<string, string> {
  const passagesById = new Map(passages.map((passage) => [passage.id, passage]));
  const map = new Map<string, string>();
  for (const question of questions) {
    const passage = question.passageId ? passagesById.get(question.passageId) : undefined;
    map.set(question.id, questionContentFingerprint(question, passage));
  }
  return map;
}
