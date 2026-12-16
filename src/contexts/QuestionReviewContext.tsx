import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  approveQuestionAsJed,
  batchApproveQuestionsAsJed,
  canReviewQuestions,
  fetchAllQuestionReviewStates,
  saveTutorQuestionReview,
  subscribeToQuestionReview,
} from "@/lib/questionReviewService";
import { questionContentFingerprint } from "@/lib/questionFingerprint";
import type { Question } from "@/types";
import type { QuestionReviewState } from "@/types/questionReview";
import type { BatchApproveResult } from "@/lib/questionReviewService";

interface QuestionReviewContextValue {
  states: Map<string, QuestionReviewState>;
  loading: boolean;
  refresh: () => Promise<void>;
  saveTutorReview: (input: {
    questionId: string;
    comment: string;
    suggestedEdits: string;
  }) => Promise<void>;
  /** Approves exactly the served content of this question (its fingerprint). */
  jedFinalApprove: (question: Question) => Promise<void>;
  /** Approves many served copies at once, then reloads every review state. */
  jedBatchApprove: (
    items: { questionId: string; fingerprints: string[] }[],
  ) => Promise<BatchApproveResult>;
  watchQuestion: (questionId: string) => () => void;
}

const QuestionReviewContext = createContext<QuestionReviewContextValue | undefined>(undefined);

export function QuestionReviewProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [states, setStates] = useState<Map<string, QuestionReviewState>>(new Map());
  const [loading, setLoading] = useState(false);

  const canReview = canReviewQuestions(profile?.role);

  const refresh = useCallback(async () => {
    if (!canReview) {
      setStates(new Map());
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const next = await fetchAllQuestionReviewStates();
      setStates(next);
    } catch {
      setStates(new Map());
    } finally {
      setLoading(false);
    }
  }, [canReview]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const mergeState = useCallback((state: QuestionReviewState) => {
    setStates((prev) => {
      const next = new Map(prev);
      next.set(state.questionId, state);
      return next;
    });
  }, []);

  const saveTutorReview = useCallback(
    async (input: {
      questionId: string;
      comment: string;
      suggestedEdits: string;
    }) => {
      if (!profile || !canReview) {
        throw new Error("Only tutors can review provisional questions.");
      }
      const next = await saveTutorQuestionReview({
        questionId: input.questionId,
        tutorUid: profile.uid,
        tutorName: profile.displayName.trim() || profile.email,
        tutorEmail: profile.email,
        comment: input.comment,
        suggestedEdits: input.suggestedEdits,
      });
      mergeState(next);
    },
    [canReview, mergeState, profile],
  );

  const jedFinalApprove = useCallback(
    async (question: Question) => {
      if (!profile || !canReview) {
        throw new Error("Only Jed can remove the provisional tag.");
      }
      const next = await approveQuestionAsJed({
        questionId: question.id,
        fingerprint: questionContentFingerprint(question),
        jedUid: profile.uid,
        jedEmail: profile.email,
      });
      mergeState(next);
    },
    [canReview, mergeState, profile],
  );

  const jedBatchApprove = useCallback(
    async (items: { questionId: string; fingerprints: string[] }[]) => {
      if (!profile || !canReview) {
        throw new Error("Only Jed can remove the provisional tag.");
      }
      try {
        return await batchApproveQuestionsAsJed({
          items,
          jedUid: profile.uid,
          jedEmail: profile.email,
        });
      } finally {
        await refresh();
      }
    },
    [canReview, profile, refresh],
  );

  const watchQuestion = useCallback(
    (questionId: string) => {
      if (!canReview) return () => undefined;
      return subscribeToQuestionReview(questionId, mergeState);
    },
    [canReview, mergeState],
  );

  const value = useMemo<QuestionReviewContextValue>(
    () => ({
      states,
      loading,
      refresh,
      saveTutorReview,
      jedFinalApprove,
      jedBatchApprove,
      watchQuestion,
    }),
    [jedBatchApprove, jedFinalApprove, loading, refresh, saveTutorReview, states, watchQuestion],
  );

  return (
    <QuestionReviewContext.Provider value={value}>{children}</QuestionReviewContext.Provider>
  );
}

export function useQuestionReviews(): QuestionReviewContextValue {
  const ctx = useContext(QuestionReviewContext);
  if (!ctx) {
    throw new Error("useQuestionReviews must be used within QuestionReviewProvider.");
  }
  return ctx;
}
