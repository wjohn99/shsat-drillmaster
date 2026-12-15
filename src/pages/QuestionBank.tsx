import { useCallback, useMemo, useState } from "react";
import type { FilterOptions } from "@/types";
import { Header } from "@/components/layout/Header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FilterPanel } from "@/components/bank/FilterPanel";
import { QuestionCard } from "@/components/question/QuestionCard";
import { QuestionsStatus } from "@/components/questions/QuestionsStatus";
import { useQuestions } from "@/contexts/QuestionsContext";
import { applyBookmarksToQuestions } from "@/lib/questionBookmarkService";
import { useQuestionBookmarks } from "@/contexts/QuestionBookmarksContext";
import { Grid3X3, List } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { JedBatchApproveBar } from "@/components/bank/JedBatchApproveBar";
import { useAuth } from "@/contexts/AuthContext";
import { canReviewQuestions, isJedReviewer } from "@/lib/questionReviewService";
import { isProvisionalQuestion } from "@/lib/reviewStatus";

const QuestionBank = () => {
  const { questions, getFilteredQuestions } = useQuestions();
  const { bookmarkedIds } = useQuestionBookmarks();
  const [filters, setFilters] = useState<Partial<FilterOptions>>({});
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const { profile } = useAuth();
  const isJed = canReviewQuestions(profile?.role) && isJedReviewer(profile?.email);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const questionsWithBookmarks = useMemo(
    () => applyBookmarksToQuestions(questions, bookmarkedIds),
    [questions, bookmarkedIds],
  );

  const filteredQuestions = useMemo(() => {
    return getFilteredQuestions(filters, questionsWithBookmarks);
  }, [filters, questionsWithBookmarks, getFilteredQuestions]);

  const batchCandidateIds = useMemo(
    () => (isJed ? filteredQuestions.filter(isProvisionalQuestion).map((q) => q.id) : []),
    [filteredQuestions, isJed],
  );
  const batchCandidateSet = useMemo(() => new Set(batchCandidateIds), [batchCandidateIds]);

  const toggleSelected = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const batchBar = isJed ? (
    <JedBatchApproveBar
      candidateIds={batchCandidateIds}
      selectedIds={selectedIds}
      selecting={selecting}
      onSelectingChange={setSelecting}
      onSelectionChange={setSelectedIds}
    />
  ) : null;

  const subjectCounts = useMemo(
    () => ({
      MATH: questions.filter((q) => q.subject === "MATH").length,
      ELA: questions.filter((q) => q.subject === "ELA").length,
    }),
    [questions],
  );

  const handleFiltersChange = useCallback((newFilters: Partial<FilterOptions>) => {
    setFilters((prev) => {
      if (JSON.stringify(prev) === JSON.stringify(newFilters)) {
        return prev;
      }
      return newFilters;
    });
  }, []);

  return (
    <div className="min-h-screen">
      <Header />
      <QuestionsStatus>
      <div className="container py-6">
        <div className="flex gap-6">
          <div className="w-80 flex-shrink-0">
            <FilterPanel
              totalCount={questions.length}
              filteredCount={filteredQuestions.length}
              subjectCounts={subjectCounts}
              onFiltersChange={handleFiltersChange}
            />
          </div>

          <div className="flex-1">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-semibold">Question Bank</h1>
                <Badge variant="secondary" className="text-sm">
                  {filteredQuestions.length} questions
                </Badge>
              </div>
              
              <div className="flex items-center gap-2">
                {!selecting && batchBar}
                <Button
                  variant={viewMode === 'grid' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setViewMode('grid')}
                >
                  <Grid3X3 className="h-4 w-4" />
                </Button>
                <Button
                  variant={viewMode === 'list' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setViewMode('list')}
                >
                  <List className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {selecting && batchBar}

            {filteredQuestions.length > 0 ? (
              <div className={
                viewMode === 'grid' 
                  ? "grid grid-cols-1 lg:grid-cols-2 gap-6" 
                  : "space-y-4"
              }>
                {filteredQuestions.map((question) =>
                  selecting && batchCandidateSet.has(question.id) ? (
                    <div key={question.id} className="relative">
                      <QuestionCard question={question} />
                      <label className="absolute right-3 top-3 z-10 flex cursor-pointer items-center gap-2 rounded-md border bg-background/95 px-2 py-1 text-xs shadow-sm">
                        <Checkbox
                          checked={selectedIds.has(question.id)}
                          onCheckedChange={(checked) => toggleSelected(question.id, checked === true)}
                          aria-label={`Select ${question.id} for approval`}
                        />
                        Select
                      </label>
                    </div>
                  ) : (
                    <QuestionCard key={question.id} question={question} />
                  ),
                )}
              </div>
            ) : (
              <Card>
                <CardContent className="text-center py-12">
                  <p className="text-muted-foreground">
                    No questions found. Try adjusting your filters.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
      </QuestionsStatus>
    </div>
  );
};

export default QuestionBank;
