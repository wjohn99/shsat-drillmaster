import { questionContentFingerprint } from "@/lib/questionFingerprint";
import { isJedApprovalStale, isJedApprovalValid, isProvisionalQuestion } from "@/lib/reviewStatus";
import type { ContentTrack, Question, Subject } from "@/types";
import type { QuestionReviewState } from "@/types/questionReview";

/** `provisional` can be approved; `approved` is covered by Jed already; `final` never needed it. */
export type BatchApproveItemStatus = "provisional" | "approved" | "final";

export type BatchApprovePreviewItem = {
  questionId: string;
  track: ContentTrack;
  subject: Subject;
  contentVersion: number;
  status: BatchApproveItemStatus;
  /** Jed approved an earlier version, and this one changed since. */
  changedSinceApproval: boolean;
  fingerprint: string;
};

export type BatchApprovePreview = {
  items: BatchApprovePreviewItem[];
  notFound: string[];
};

/** Split pasted IDs on commas, whitespace, semicolons or newlines. Uppercased, deduplicated, in order. */
export function parseQuestionIdList(text: string): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const raw of text.split(/[\s,;]+/)) {
    const id = raw.trim().replace(/^["']+|["']+$/g, "").toUpperCase();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

/**
 * One row per served copy of each pasted ID. An ID in both the bank and the diagnostic gets two
 * rows, because the copies are different content with their own fingerprints.
 */
export function buildBatchApprovePreview(
  ids: string[],
  catalogs: { bank: Question[]; diagnostic: Question[] },
  states: Map<string, QuestionReviewState>,
): BatchApprovePreview {
  const tracks: [ContentTrack, Map<string, Question>][] = [
    ["bank", new Map(catalogs.bank.map((question) => [question.id.toUpperCase(), question]))],
    [
      "diagnostic",
      new Map(catalogs.diagnostic.map((question) => [question.id.toUpperCase(), question])),
    ],
  ];
  const items: BatchApprovePreviewItem[] = [];
  const notFound: string[] = [];

  for (const id of ids) {
    let found = false;
    for (const [track, byId] of tracks) {
      const question = byId.get(id);
      if (!question) continue;
      found = true;
      const state = states.get(question.id);
      const status: BatchApproveItemStatus = !isProvisionalQuestion(question)
        ? "final"
        : isJedApprovalValid(question, state)
          ? "approved"
          : "provisional";
      items.push({
        questionId: question.id,
        track,
        subject: question.subject,
        contentVersion: question.contentVersion ?? 1,
        status,
        changedSinceApproval: status === "provisional" && isJedApprovalStale(question, state),
        fingerprint: questionContentFingerprint(question),
      });
    }
    if (!found) notFound.push(id);
  }

  return { items, notFound };
}

/** The writes for Confirm: provisional rows only, one entry per ID with each copy's fingerprint. */
export function batchApproveWrites(
  preview: BatchApprovePreview,
): { questionId: string; fingerprints: string[] }[] {
  const byId = new Map<string, string[]>();
  for (const item of preview.items) {
    if (item.status !== "provisional") continue;
    const fingerprints = byId.get(item.questionId) ?? [];
    if (!fingerprints.includes(item.fingerprint)) fingerprints.push(item.fingerprint);
    byId.set(item.questionId, fingerprints);
  }
  return [...byId].map(([questionId, fingerprints]) => ({ questionId, fingerprints }));
}
