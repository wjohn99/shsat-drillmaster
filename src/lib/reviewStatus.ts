import type { Question, ReviewStatus } from "@/types";
import type { QuestionReviewState } from "@/types/questionReview";
import { LEGACY_REVISION_FINGERPRINTS } from "@/lib/legacyApprovalBaseline";
import { questionContentFingerprint } from "@/lib/questionFingerprint";

/** Missing reviewStatus is final. Tracker and original diagnostic items were already reviewed. */
export function questionReviewStatus(question: Question): ReviewStatus {
  return question.reviewStatus === "provisional" ? "provisional" : "final";
}

export function isProvisionalQuestion(question: Question): boolean {
  return questionReviewStatus(question) === "provisional";
}

type ApprovalFields = Pick<
  QuestionReviewState,
  "jedApproved" | "jedApprovedAtMs" | "jedApprovedFingerprints" | "jedLegacyApprovedAtMs"
>;

/**
 * A legacy approval predates fingerprints. It is still in force when the doc has no fingerprints
 * yet, or when Jed re-approved later and the first approval time was kept.
 */
function legacyApproval(state: ApprovalFields): { atMs?: number } | null {
  if (state.jedLegacyApprovedAtMs) return { atMs: state.jedLegacyApprovedAtMs };
  if (state.jedApproved && (state.jedApprovedFingerprints?.length ?? 0) === 0) {
    return { atMs: state.jedApprovedAtMs };
  }
  return null;
}

const fingerprintCache = new WeakMap<Question, string>();

/** Catalog question objects are stable, so cache their fingerprints for list-wide checks. */
function servedFingerprint(question: Question): string {
  let fingerprint = fingerprintCache.get(question);
  if (!fingerprint) {
    fingerprint = questionContentFingerprint(question);
    fingerprintCache.set(question, fingerprint);
  }
  return fingerprint;
}

/** Revision records carry `createdAt`; a missing or unparseable date never counts as earlier. */
function revisedAtMs(question: Question): number {
  return Date.parse(question.createdAt ?? "");
}

/**
 * Whether Jed's approval covers the content served for this question (this track, this version).
 *
 * - Fingerprinted approval: the served content's fingerprint is in `jedApprovedFingerprints`.
 * - Legacy approval (no fingerprints stored when Jed approved): an original (contentVersion 1 or
 *   unset) is covered. A revision is covered only if its date is earlier than the approval and it
 *   is one of the revisions that existed when fingerprints shipped. A later rewrite is not.
 */
export function isJedApprovalValid(
  question: Question,
  state?: ApprovalFields | null,
): boolean {
  if (!state?.jedApproved) return false;
  const fingerprint = servedFingerprint(question);
  if (state.jedApprovedFingerprints?.includes(fingerprint)) return true;

  const legacy = legacyApproval(state);
  if (!legacy) return false;
  if ((question.contentVersion ?? 1) <= 1) return true;
  if (!legacy.atMs) return false;
  const revisedAt = revisedAtMs(question);
  if (!(revisedAt < legacy.atMs)) return false;
  return LEGACY_REVISION_FINGERPRINTS.has(fingerprint);
}

/** Jed approved an earlier version of this question, but the served content has changed since. */
export function isJedApprovalStale(
  question: Question,
  state?: ApprovalFields | null,
): boolean {
  return Boolean(state?.jedApproved) && !isJedApprovalValid(question, state);
}

/** Jed's final approval overlays the static catalog and removes the Provisional tag. */
export function applyJedApprovalsToQuestions(
  questions: Question[],
  states: Map<string, QuestionReviewState>,
): Question[] {
  if (states.size === 0) return questions;
  let changed = false;
  const next = questions.map((question) => {
    if (question.reviewStatus !== "provisional") return question;
    const state = states.get(question.id);
    if (!isJedApprovalValid(question, state)) return question;
    changed = true;
    return { ...question, reviewStatus: "final" as const };
  });
  return changed ? next : questions;
}

export function needsJedApproval(
  question: Question,
  state?: QuestionReviewState | null,
): boolean {
  if (!isProvisionalQuestion(question)) return false;
  if (isJedApprovalValid(question, state)) return false;
  // Reviews counted toward an approval that no longer applies were of the old content. Only a
  // tutor review saved since then (which sets awaitingJedApproval again) sends it back to Jed.
  if (state?.jedApproved) return state.awaitingJedApproval === true;
  return Boolean(state?.awaitingJedApproval || (state?.reviewerUids.length ?? 0) > 0);
}

/** Provisional items that no tutor has reviewed yet. */
export function needsTutorReview(
  question: Question,
  state?: QuestionReviewState | null,
): boolean {
  return (
    isProvisionalQuestion(question) &&
    !isJedApprovalValid(question, state) &&
    !needsJedApproval(question, state)
  );
}

export type ReviewQueueKind = "tutor" | "jed";

function inReviewQueue(
  question: Question,
  state: QuestionReviewState | undefined,
  kind: ReviewQueueKind,
): boolean {
  return kind === "jed" ? needsJedApproval(question, state) : needsTutorReview(question, state);
}

/**
 * Next catalog item in a review queue, starting after `currentId` and wrapping around.
 * The current question is never returned, so a just-saved item drops out of the walk.
 */
export function nextReviewQueueQuestion(
  questions: Question[],
  states: Map<string, QuestionReviewState>,
  currentId: string,
  kind: ReviewQueueKind,
): Question | undefined {
  if (questions.length === 0) return undefined;
  const start = questions.findIndex((question) => question.id === currentId);
  const from = start >= 0 ? start + 1 : 0;
  for (let offset = 0; offset < questions.length; offset += 1) {
    const question = questions[(from + offset) % questions.length];
    if (question.id === currentId) continue;
    if (inReviewQueue(question, states.get(question.id), kind)) return question;
  }
  return undefined;
}

export function reviewQueueCount(
  questions: Question[],
  states: Map<string, QuestionReviewState>,
  kind: ReviewQueueKind,
  excludeId?: string,
): number {
  return questions.filter((question) => {
    if (excludeId && question.id === excludeId) return false;
    return inReviewQueue(question, states.get(question.id), kind);
  }).length;
}
