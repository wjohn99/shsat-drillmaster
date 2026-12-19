import { Question } from "@/types";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Chip } from "@/components/ui/chip";
import { Button } from "@/components/ui/button";
import { Clock, BookOpen, CheckCircle, XCircle, Bookmark } from "lucide-react";
import { Link } from "react-router-dom";
import {
  formatTagCodeForSubtype,
  getTagLabel,
  isFormatTagCode,
} from "@/data/taggingScheme";
import { ModuleBadge } from "@/components/question/ModuleBadge";
import { ProvisionalBadge } from "@/components/question/ProvisionalBadge";
import { MathText } from "@/lib/mathText";
import { useAuth } from "@/contexts/AuthContext";
import { useQuestionReports } from "@/contexts/QuestionReportsContext";
import { useQuestionReviews } from "@/contexts/QuestionReviewContext";
import { canReviewQuestions } from "@/lib/questionReviewService";
import { isProvisionalQuestion } from "@/lib/reviewStatus";

interface QuestionCardProps {
  question: Question;
}

export const QuestionCard = ({ question }: QuestionCardProps) => {
  const { profile } = useAuth();
  const { states } = useQuestionReviews();
  const { openQuestionIds } = useQuestionReports();
  const reviewCount = states.get(question.id)?.reviewerUids.length ?? 0;
  const isReported = openQuestionIds.has(question.id);
  const subjectVariant = question.subject === 'MATH' ? 'math' : 'ela';
  const contentTags = question.tags.filter((t) => !isFormatTagCode(t.code));
  const formatTag = question.tags.find((t) => isFormatTagCode(t.code));
  const formatLabel =
    formatTag?.label ?? getTagLabel(formatTagCodeForSubtype(question.subtype));

  const formatTime = (seconds?: number) => {
    if (!seconds) return "N/A";
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  return (
    <Card className="group relative flex h-full flex-col overflow-hidden">
      {/* Status indicators */}
      <div className="absolute top-3 right-3 flex gap-1">
        {question.userBookmarked && (
          <div className="rounded-full bg-warning p-1">
            <Bookmark className="h-3 w-3 text-white fill-white" />
          </div>
        )}
        {question.userAttempted && (
          <div className={`rounded-full p-1 ${question.userCorrect ? 'bg-success' : 'bg-destructive'}`}>
            {question.userCorrect ? 
              <CheckCircle className="h-3 w-3 text-white" /> : 
              <XCircle className="h-3 w-3 text-white" />
            }
          </div>
        )}
      </div>

      <CardContent className="flex flex-1 flex-col p-4">
        {/* Header */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2">
            <Chip variant={subjectVariant} size="sm">
              {question.subject}
            </Chip>
            <ModuleBadge module={question.module} className="h-5 px-2 text-[10px]" />
            <ProvisionalBadge question={question} />
            {isReported ? (
              <Badge variant="destructive" className="text-[10px]">
                Reported
              </Badge>
            ) : null}
          </div>
        </div>
        {canReviewQuestions(profile?.role) ? (
          <p className="-mt-1 mb-2 font-mono text-[11px] text-muted-foreground" data-testid="question-id">
            {question.id}
          </p>
        ) : null}

        {/* Question stem preview */}
        <p className="text-sm text-foreground leading-relaxed mb-3 line-clamp-3">
          <MathText text={question.stem} />
        </p>

        {/* Content skill tags */}
        {contentTags.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-3">
            {contentTags.slice(0, 3).map((tag) => (
              <Badge key={tag.id} variant="outline" className="text-xs">
                {tag.label}
              </Badge>
            ))}
            {contentTags.length > 3 && (
              <Badge variant="outline" className="text-xs">
                +{contentTags.length - 3} more
              </Badge>
            )}
          </div>
        )}

        {/* Metadata */}
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            <span>{formatTime(question.timeToSolve)}</span>
          </div>
          {question.passageId && (
            <div className="flex items-center gap-1">
              <BookOpen className="h-3 w-3" />
              <span>Passage</span>
            </div>
          )}
          <Badge variant="outline" className="text-xs">
            {formatLabel}
          </Badge>
          {canReviewQuestions(profile?.role) && reviewCount > 0 && (
            <span>
              {reviewCount} tutor review{reviewCount === 1 ? "" : "s"}
            </span>
          )}
        </div>
      </CardContent>

      <CardFooter className="mt-auto flex gap-2 p-4 pt-0">
        {canReviewQuestions(profile?.role) && isProvisionalQuestion(question) ? (
          <Button asChild size="sm" className="flex-1">
            <Link to={`/question/${question.id}`}>Review</Link>
          </Button>
        ) : null}
        <Button
          asChild
          size="sm"
          className="flex-1"
          variant={
            canReviewQuestions(profile?.role) && isProvisionalQuestion(question)
              ? "outline"
              : "default"
          }
        >
          <Link to={`/question/${question.id}?practice=true`}>Practice</Link>
        </Button>
      </CardFooter>
    </Card>
  );
};