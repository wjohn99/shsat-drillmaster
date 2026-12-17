import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";
import { getFirebaseDb, isFirebaseConfigured } from "@/lib/firebase";
import {
  JED_REVIEW_EMAIL,
  type QuestionReviewEntry,
  type QuestionReviewState,
} from "@/types/questionReview";

function reviewsCollection() {
  return collection(getFirebaseDb(), "question_reviews");
}

function reviewDoc(questionId: string) {
  return doc(getFirebaseDb(), "question_reviews", questionId);
}

function entriesCollection(questionId: string) {
  return collection(getFirebaseDb(), "question_reviews", questionId, "entries");
}

function entryDoc(questionId: string, tutorUid: string) {
  return doc(getFirebaseDb(), "question_reviews", questionId, "entries", tutorUid);
}

function toMs(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value && typeof value === "object" && "toMillis" in value) {
    return (value as Timestamp).toMillis();
  }
  return 0;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}

export function normalizeReviewEmail(email?: string | null): string {
  return (email ?? "").trim().toLowerCase();
}

export function isJedReviewer(email?: string | null): boolean {
  return normalizeReviewEmail(email) === JED_REVIEW_EMAIL;
}

export function canReviewQuestions(role?: string | null): boolean {
  return role === "tutor";
}

function parseEntry(snap: DocumentSnapshot): QuestionReviewEntry {
  const data = snap.data() ?? {};
  return {
    tutorUid: asString(data.tutorUid) || snap.id,
    tutorName: asString(data.tutorName),
    tutorEmail: asString(data.tutorEmail),
    approved: data.approved === true,
    comment: asString(data.comment),
    suggestedEdits: asString(data.suggestedEdits),
    createdAtMs: toMs(data.createdAtMs) || toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAtMs) || toMs(data.updatedAt),
  };
}

function parseSummary(
  snap: DocumentSnapshot,
  entries: QuestionReviewEntry[] = [],
): QuestionReviewState {
  const data = snap.data() ?? {};
  const reviewerUids = asStringList(data.reviewerUids);
  const jedApproved = data.jedApproved === true;
  return {
    questionId: asString(data.questionId) || snap.id,
    reviewerUids,
    // Once Jed has approved, only the stored flag counts: reviews before the approval were of the
    // approved content. A tutor review saved after it sets the flag again.
    awaitingJedApproval:
      data.awaitingJedApproval === true || (!jedApproved && reviewerUids.length > 0),
    jedApproved,
    jedApprovedAtMs: toMs(data.jedApprovedAtMs) || undefined,
    jedApprovedByUid: asString(data.jedApprovedByUid) || undefined,
    jedApprovedByEmail: asString(data.jedApprovedByEmail) || undefined,
    jedApprovedFingerprints: asStringList(data.jedApprovedFingerprints),
    jedLegacyApprovedAtMs: toMs(data.jedLegacyApprovedAtMs) || undefined,
    entries,
    updatedAtMs: toMs(data.updatedAtMs) || toMs(data.updatedAt),
  };
}

function emptyState(questionId: string): QuestionReviewState {
  return {
    questionId,
    reviewerUids: [],
    awaitingJedApproval: false,
    jedApproved: false,
    jedApprovedFingerprints: [],
    entries: [],
    updatedAtMs: 0,
  };
}

export async function fetchAllQuestionReviewStates(): Promise<Map<string, QuestionReviewState>> {
  const states = new Map<string, QuestionReviewState>();
  if (!isFirebaseConfigured) return states;

  const snapshot = await getDocs(reviewsCollection());
  for (const docSnap of snapshot.docs) {
    states.set(docSnap.id, parseSummary(docSnap));
  }
  return states;
}

export async function fetchQuestionReview(questionId: string): Promise<QuestionReviewState> {
  if (!isFirebaseConfigured) return emptyState(questionId);

  const [summarySnap, entriesSnap] = await Promise.all([
    getDoc(reviewDoc(questionId)),
    getDocs(entriesCollection(questionId)),
  ]);
  const entries = entriesSnap.docs.map(parseEntry);
  if (!summarySnap.exists()) {
    return {
      ...emptyState(questionId),
      reviewerUids: entries.map((entry) => entry.tutorUid),
      awaitingJedApproval: entries.length > 0,
      entries,
    };
  }
  return parseSummary(summarySnap, entries);
}

export function subscribeToQuestionReview(
  questionId: string,
  onChange: (state: QuestionReviewState) => void,
): () => void {
  if (!isFirebaseConfigured) {
    onChange(emptyState(questionId));
    return () => undefined;
  }

  let summary: QuestionReviewState | null = null;
  let entries: QuestionReviewEntry[] = [];

  const emit = () => {
    if (summary) {
      onChange({ ...summary, entries });
      return;
    }
    onChange({
      ...emptyState(questionId),
      reviewerUids: entries.map((entry) => entry.tutorUid),
      awaitingJedApproval: entries.length > 0,
      entries,
    });
  };

  const unsubSummary = onSnapshot(reviewDoc(questionId), (snap) => {
    summary = snap.exists() ? parseSummary(snap) : null;
    emit();
  });
  const unsubEntries = onSnapshot(entriesCollection(questionId), (snap) => {
    entries = snap.docs.map(parseEntry);
    emit();
  });

  return () => {
    unsubSummary();
    unsubEntries();
  };
}

export async function saveTutorQuestionReview(input: {
  questionId: string;
  tutorUid: string;
  tutorName: string;
  tutorEmail: string;
  comment: string;
  suggestedEdits: string;
}): Promise<QuestionReviewState> {
  const now = Date.now();
  const comment = input.comment.trim();
  const suggestedEdits = input.suggestedEdits.trim();

  const existingEntry = await getDoc(entryDoc(input.questionId, input.tutorUid));
  const createdAtMs = existingEntry.exists()
    ? toMs(existingEntry.data()?.createdAtMs) || now
    : now;

  await setDoc(entryDoc(input.questionId, input.tutorUid), {
    tutorUid: input.tutorUid,
    tutorName: input.tutorName,
    tutorEmail: input.tutorEmail,
    approved: true,
    comment,
    suggestedEdits,
    createdAtMs,
    updatedAtMs: now,
    updatedAt: serverTimestamp(),
  });

  const summaryRef = reviewDoc(input.questionId);
  const summarySnap = await getDoc(summaryRef);
  if (!summarySnap.exists()) {
    await setDoc(summaryRef, {
      questionId: input.questionId,
      reviewerUids: [input.tutorUid],
      awaitingJedApproval: true,
      jedApproved: false,
      updatedAtMs: now,
      updatedAt: serverTimestamp(),
    });
  } else if (summarySnap.data()?.jedApproved !== true) {
    await updateDoc(summaryRef, {
      questionId: input.questionId,
      reviewerUids: arrayUnion(input.tutorUid),
      awaitingJedApproval: true,
      updatedAtMs: now,
      updatedAt: serverTimestamp(),
    });
  } else {
    // Jed approved some version before. The panel only takes a review when that approval no longer
    // covers the served content, so this review sends the new content back to Jed. Jed's fields,
    // including jedApprovedFingerprints, are left as they are.
    await updateDoc(summaryRef, {
      questionId: input.questionId,
      reviewerUids: arrayUnion(input.tutorUid),
      awaitingJedApproval: true,
      updatedAtMs: now,
      updatedAt: serverTimestamp(),
    });
  }

  return fetchQuestionReview(input.questionId);
}

/**
 * Fields Jed writes to approve content. Fingerprints are appended, never replaced, so approving the
 * bank copy and the diagnostic copy of one ID both stick. When the doc holds an approval from before
 * fingerprints, its time is kept as jedLegacyApprovedAtMs so it still covers what it covered.
 */
export function jedApprovalWrite(input: {
  questionId: string;
  fingerprints: string[];
  existing?: DocumentData | null;
  jedUid: string;
  jedEmail: string;
  now: number;
}): Record<string, unknown> {
  const existing = input.existing ?? {};
  const write: Record<string, unknown> = {
    questionId: input.questionId,
    reviewerUids: asStringList(existing.reviewerUids),
    awaitingJedApproval: false,
    jedApproved: true,
    jedApprovedAtMs: input.now,
    jedApprovedByUid: input.jedUid,
    jedApprovedByEmail: normalizeReviewEmail(input.jedEmail),
    jedApprovedFingerprints: arrayUnion(...input.fingerprints),
    updatedAtMs: input.now,
    updatedAt: serverTimestamp(),
  };
  const isLegacyApproval =
    existing.jedApproved === true && asStringList(existing.jedApprovedFingerprints).length === 0;
  if (isLegacyApproval && !toMs(existing.jedLegacyApprovedAtMs)) {
    // 1 ms marks a legacy approval with no recorded time: it still covers originals only.
    write.jedLegacyApprovedAtMs = toMs(existing.jedApprovedAtMs) || 1;
  }
  return write;
}

export async function approveQuestionAsJed(input: {
  questionId: string;
  fingerprint: string;
  jedUid: string;
  jedEmail: string;
}): Promise<QuestionReviewState> {
  if (!isJedReviewer(input.jedEmail)) {
    throw new Error("Only Jed can remove the provisional tag.");
  }

  const summaryRef = reviewDoc(input.questionId);
  const summarySnap = await getDoc(summaryRef);

  await setDoc(
    summaryRef,
    jedApprovalWrite({
      questionId: input.questionId,
      fingerprints: [input.fingerprint],
      existing: summarySnap.exists() ? summarySnap.data() : null,
      jedUid: input.jedUid,
      jedEmail: input.jedEmail,
      now: Date.now(),
    }),
    { merge: true },
  );

  return fetchQuestionReview(input.questionId);
}

/** Firestore allows 500 writes per batch; stay well under it. */
export const JED_BATCH_APPROVE_CHUNK_SIZE = 400;

export type BatchApproveResult = {
  approvedIds: string[];
  failures: { questionId: string; error: string }[];
};

/**
 * Approve many questions at once. `items` maps each question ID to the fingerprints of the served
 * copies being approved (bank, diagnostic, or both). Writes go in batches of at most 400 docs; a
 * failed batch reports its IDs and the rest still run.
 */
export async function batchApproveQuestionsAsJed(input: {
  items: { questionId: string; fingerprints: string[] }[];
  jedUid: string;
  jedEmail: string;
}): Promise<BatchApproveResult> {
  if (!isJedReviewer(input.jedEmail)) {
    throw new Error("Only Jed can remove the provisional tag.");
  }
  const result: BatchApproveResult = { approvedIds: [], failures: [] };
  if (input.items.length === 0) return result;
  if (!isFirebaseConfigured) {
    throw new Error("Firebase is not configured.");
  }

  for (let start = 0; start < input.items.length; start += JED_BATCH_APPROVE_CHUNK_SIZE) {
    const chunk = input.items.slice(start, start + JED_BATCH_APPROVE_CHUNK_SIZE);
    try {
      const snaps = await Promise.all(chunk.map((item) => getDoc(reviewDoc(item.questionId))));
      const batch = writeBatch(getFirebaseDb());
      const now = Date.now();
      chunk.forEach((item, index) => {
        const snap = snaps[index];
        batch.set(
          reviewDoc(item.questionId),
          jedApprovalWrite({
            questionId: item.questionId,
            fingerprints: item.fingerprints,
            existing: snap.exists() ? snap.data() : null,
            jedUid: input.jedUid,
            jedEmail: input.jedEmail,
            now,
          }),
          { merge: true },
        );
      });
      await batch.commit();
      result.approvedIds.push(...chunk.map((item) => item.questionId));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Write failed.";
      result.failures.push(...chunk.map((item) => ({ questionId: item.questionId, error: message })));
    }
  }
  return result;
}
