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
  /** Content fingerprint of the version Jed approved. Missing on approvals saved before tracking. */
  jedApprovedFingerprint?: string;
  /**
   * Set on the effective state when Jed approved an earlier version and the content has changed
   * since. Such a question counts as not approved and is back in Jed's queue.
   */
  approvalStale?: boolean;
  entries: QuestionReviewEntry[];
  updatedAtMs: number;
}
