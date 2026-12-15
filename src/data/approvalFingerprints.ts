import { loadFullPracticeCatalog } from "@/data/questionCatalog";
import { buildFingerprintMap } from "@/lib/approvalFingerprint";
import baseline from "@/data/approvalBaseline.json";

let current: Map<string, string> | null = null;

/** Fingerprint of each question's current content in the practice bank. Built once. */
export function currentQuestionFingerprints(): Map<string, string> {
  if (!current) {
    const catalog = loadFullPracticeCatalog();
    current = buildFingerprintMap(catalog.questions, catalog.passages);
  }
  return current;
}

/** Snapshot used only for approvals saved before fingerprints existed. See the generator script. */
export const APPROVAL_BASELINE_FINGERPRINTS: Readonly<Record<string, string>> =
  baseline.fingerprints;
