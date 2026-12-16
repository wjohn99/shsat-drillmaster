export const JED_REVIEW_EMAIL = "jed@steppreptutoring.com";

export interface QuestionReviewEntry {
  tutorUid: string;
  tutorName: string;
  tutorEmail: string;
  approved: boolean;
  comment: string;
  suggestedEdits: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface QuestionReviewState {
  questionId: string;
  reviewerUids: string[];
  awaitingJedApproval: boolean;
  jedApproved: boolean;
  jedApprovedAtMs?: number;
  jedApprovedByUid?: string;
  jedApprovedByEmail?: string;
  /**
   * Content fingerprints Jed approved (src/lib/questionFingerprint.ts). An approval covers only
   * served content whose fingerprint is listed. Bank and diagnostic copies each add their own.
   */
  jedApprovedFingerprints: string[];
  /**
   * When an approval predates fingerprints, the time of that first approval. Kept when Jed later
   * re-approves, so the legacy approval still covers exactly the content it covered before.
   */
  jedLegacyApprovedAtMs?: number;
  entries: QuestionReviewEntry[];
  updatedAtMs: number;
}
