import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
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
  return {
    questionId: asString(data.questionId) || snap.id,
    reviewerUids,
    awaitingJedApproval: data.awaitingJedApproval === true || reviewerUids.length > 0,
    jedApproved: data.jedApproved === true,
    jedApprovedAtMs: toMs(data.jedApprovedAtMs) || undefined,
    jedApprovedByUid: asString(data.jedApprovedByUid) || undefined,
    jedApprovedByEmail: asString(data.jedApprovedByEmail) || undefined,
    jedApprovedFingerprint: asString(data.jedApprovedFingerprint) || undefined,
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
    await updateDoc(summaryRef, {
      questionId: input.questionId,
      reviewerUids: arrayUnion(input.tutorUid),
      updatedAtMs: now,
      updatedAt: serverTimestamp(),
    });
  }

  return fetchQuestionReview(input.questionId);
}

function assertJed(email: string, action: string) {
  if (!isJedReviewer(email)) {
    throw new Error(`Only Jed can ${action}.`);
  }
}

/** Firestore allows 500 writes per batch; stay under it. */
const BATCH_LIMIT = 400;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function approvalFields(input: { jedUid: string; jedEmail: string; fingerprint?: string }, now: number) {
  return {
    awaitingJedApproval: false,
    jedApproved: true,
    jedApprovedAtMs: now,
    jedApprovedByUid: input.jedUid,
    jedApprovedByEmail: normalizeReviewEmail(input.jedEmail),
    // Always written, so a re-approval replaces the fingerprint of an older version.
    jedApprovedFingerprint: input.fingerprint ?? deleteField(),
    updatedAtMs: now,
    updatedAt: serverTimestamp(),
  };
}

export async function approveQuestionAsJed(input: {
  questionId: string;
  jedUid: string;
  jedEmail: string;
  /** Fingerprint of the content Jed is looking at. */
  fingerprint?: string;
}): Promise<QuestionReviewState> {
  assertJed(input.jedEmail, "remove the provisional tag");
  await approveQuestionsAsJed({
    approvals: [{ questionId: input.questionId, fingerprint: input.fingerprint }],
    jedUid: input.jedUid,
    jedEmail: input.jedEmail,
  });
  return fetchQuestionReview(input.questionId);
}

/**
 * Batch approve. Uses merge writes, so tutor reviewer lists already on a summary are kept.
 * Each chunk commits atomically; a failure partway leaves earlier chunks approved.
 */
export async function approveQuestionsAsJed(input: {
  approvals: { questionId: string; fingerprint?: string }[];
  jedUid: string;
  jedEmail: string;
}): Promise<void> {
  assertJed(input.jedEmail, "remove the provisional tag");
  const now = Date.now();
  for (const group of chunk(input.approvals, BATCH_LIMIT)) {
    const batch = writeBatch(getFirebaseDb());
    for (const approval of group) {
      batch.set(
        reviewDoc(approval.questionId),
        {
          questionId: approval.questionId,
          ...approvalFields({ ...input, fingerprint: approval.fingerprint }, now),
        },
        { merge: true },
      );
    }
    await batch.commit();
  }
}

/**
 * Undo Jed's approval: the question is provisional again. Tutor reviews are kept, and a
 * question that has any goes back to "Awaiting Jed"; one with none needs a tutor review.
 */
export async function resetJedApprovals(input: {
  questionIds: string[];
  jedEmail: string;
}): Promise<void> {
  assertJed(input.jedEmail, "reset an approval");
  const now = Date.now();
  for (const group of chunk(input.questionIds, BATCH_LIMIT)) {
    const snaps = await Promise.all(group.map((id) => getDoc(reviewDoc(id))));
    const batch = writeBatch(getFirebaseDb());
    let writes = 0;
    for (const snap of snaps) {
      if (!snap.exists()) continue;
      const reviewerUids = asStringList(snap.data()?.reviewerUids);
      batch.update(snap.ref, {
        questionId: snap.id,
        jedApproved: false,
        awaitingJedApproval: reviewerUids.length > 0,
        jedApprovedAtMs: deleteField(),
        jedApprovedByUid: deleteField(),
        jedApprovedByEmail: deleteField(),
        jedApprovedFingerprint: deleteField(),
        updatedAtMs: now,
        updatedAt: serverTimestamp(),
      });
      writes++;
    }
    if (writes > 0) await batch.commit();
  }
}
