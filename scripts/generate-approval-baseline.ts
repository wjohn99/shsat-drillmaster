/**
 * ONE-TIME snapshot. Do not re-run to "refresh" it.
 *
 * Approvals Jed gave before content fingerprints existed carry no fingerprint. This file
 * records what every bank question looked like when fingerprints shipped, so those older
 * approvals count only while the content still matches that snapshot. Re-running it after a
 * content change would silently re-approve the changed question.
 *
 * Run: npx vite-node scripts/generate-approval-baseline.ts
 */
import { writeFileSync } from "node:fs";
import { loadFullPracticeCatalog } from "@/data/questionCatalog";
import { buildFingerprintMap } from "@/lib/approvalFingerprint";

const catalog = loadFullPracticeCatalog();
const map = buildFingerprintMap(catalog.questions, catalog.passages);
const fingerprints = Object.fromEntries([...map].sort(([a], [b]) => a.localeCompare(b)));
const out = {
  description:
    "Content fingerprints at the time approval tracking shipped. Applies only to approvals with no stored fingerprint. Never regenerate.",
  createdAt: new Date().toISOString().slice(0, 10),
  fingerprints,
};
writeFileSync("src/data/approvalBaseline.json", `${JSON.stringify(out, null, 2)}\n`);
console.log(`Wrote ${map.size} fingerprints.`);
