import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle, Lightbulb, Target, XCircle } from "lucide-react";

import { Badge, badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CommonTrapCallout } from "@/components/question/CommonTrapCallout";
import {
  formatChoiceLabels,
  getQuestionSolutionExplanation,
  getSkillTagsToImprove,
  splitTutorTip,
  questionHasExplanationContent,
} from "@/lib/questionExplanation";
import type { Choice, Question, Tag } from "@/types";
import { MathText } from "@/lib/mathText";
import { assignToStudentNavState } from "@/types/worksheetsNavigation";
import { cn } from "@/lib/utils";

type QuestionSolutionPanelProps = {
  question: Question;
  /** When set, shows a Correct / Incorrect header. Omit for review-only panels. */
  isCorrect?: boolean;
  showHeader?: boolean;
  selectedChoiceIds?: string[];
  /** Tutor-only. The panel itself is already shown after an answer is checked. */
  showSkillToImprove?: boolean;
  /** When set, selected skills open a custom worksheet for this student. */
  skillWorksheetStudentUid?: string;
  /** Tutor tools: selected skills open the worksheet builder even with no student picked yet. */
  skillWorksheetBuilder?: boolean;
  skillWorksheetReturnTo?: string;
  chosenAnswerLead?: string;
  selectedChoiceLabel?: string;
  /** Shown when a stored response exists but does not map onto current choices. */
  unmatchedAnswer?: string;
  className?: string;
};

function SkillWorksheetPicker({
  studentUid,
  returnTo,
  skills,
}: {
  studentUid?: string;
  returnTo?: string;
  skills: Tag[];
}) {
  // Every skill starts selected, so Build worksheet is one tap.
  const [selectedCodes, setSelectedCodes] = useState<string[]>(() => skills.map((skill) => skill.code));

  const toggle = (code: string) => {
    setSelectedCodes((current) =>
      current.includes(code) ? current.filter((item) => item !== code) : [...current, code],
    );
  };

  return (
    <>
      <p className="text-sm text-muted-foreground">
        {studentUid
          ? "Select one or more skills, then build a worksheet for this student."
          : "Select one or more skills, then build a worksheet on them."}
      </p>
      <div className="flex flex-wrap gap-2">
        {skills.map((skill) => {
          const selected = selectedCodes.includes(skill.code);
          return (
            <button
              key={skill.code}
              type="button"
              aria-pressed={selected}
              onClick={() => toggle(skill.code)}
              className={cn(
                badgeVariants({ variant: selected ? "default" : "outline" }),
                "cursor-pointer",
              )}
            >
              {skill.label}
            </button>
          );
        })}
      </div>
      {selectedCodes.length > 0 ? (
        <Button size="sm" asChild>
          <Link
            to="/worksheets"
            state={assignToStudentNavState(studentUid, {
              returnTo,
              suggestedTagCodes: selectedCodes,
            })}
          >
            Build worksheet
          </Link>
        </Button>
      ) : (
        <Button size="sm" type="button" disabled>
          Build worksheet
        </Button>
      )}
    </>
  );
}

function ChoiceBreakdownCard({
  choice,
  selected,
  selectedChoiceLabel,
}: {
  choice: Choice;
  selected: boolean;
  selectedChoiceLabel: string;
}) {
  const explanation = choice.explanation?.trim();
  const correct = choice.isCorrect;

  return (
    <div
      className={cn(
        "rounded-lg border px-4 py-3",
        correct
          ? "border-success/40 bg-success/5"
          : selected
            ? "border-destructive/40 bg-destructive/5"
            : "border-border bg-muted/40",
      )}
    >
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-xs font-semibold",
            correct
              ? "bg-success text-success-foreground"
              : selected
                ? "bg-destructive text-destructive-foreground"
                : "bg-muted-foreground/20 text-foreground",
          )}
        >
          {choice.label}
        </span>
        {correct ? (
          <Badge variant="outline" className="border-success/40 text-success">
            Correct
          </Badge>
        ) : selected ? (
          <Badge variant="outline" className="border-destructive/40 text-destructive">
            {selectedChoiceLabel}
          </Badge>
        ) : null}
      </div>
      {explanation ? (
        <p className="text-sm leading-relaxed text-foreground/90">
          <MathText text={explanation} />
        </p>
      ) : (
        <p className="text-sm italic text-muted-foreground">
          {correct ? "This is the correct choice." : "This choice is incorrect."}
        </p>
      )}
    </div>
  );
}

export function QuestionSolutionPanel({
  question,
  isCorrect,
  showHeader = true,
  selectedChoiceIds = [],
  showSkillToImprove = false,
  skillWorksheetStudentUid,
  skillWorksheetBuilder = false,
  skillWorksheetReturnTo,
  chosenAnswerLead = "You chose",
  selectedChoiceLabel = "Your answer",
  unmatchedAnswer,
  className = "",
}: QuestionSolutionPanelProps) {
  const { solution: solutionText, tutorTip } = splitTutorTip(
    getQuestionSolutionExplanation(question),
  );
  // Tutor tips and skills are tutor-facing; students never see them.
  const showTutorTip = showSkillToImprove && Boolean(tutorTip);
  const commonTrap = question.commonTrap?.trim();
  const skills = getSkillTagsToImprove(question);
  // Skill to improve is for a missed question, so it is hidden after a correct answer.
  const showSkills = showSkillToImprove && skills.length > 0 && isCorrect !== true;
  const choices = question.choices ?? [];
  const correctChoices = choices.filter((choice) => choice.isCorrect);
  const incorrectChoices = choices.filter((choice) => !choice.isCorrect);
  const hasChoiceExplanations = choices.some((choice) => choice.explanation?.trim());
  const selectedSet = new Set(selectedChoiceIds);
  const selectedLabels = formatChoiceLabels(question, selectedChoiceIds);
  const correctLabels = formatChoiceLabels(
    question,
    correctChoices.map((choice) => choice.id),
  );

  if (!questionHasExplanationContent(question) && choices.length === 0 && !showSkills) {
    return null;
  }

  const headerLabel =
    isCorrect === undefined ? "Explanation" : isCorrect ? "Correct!" : "Not quite";

  return (
    <div className={cn("space-y-4 border-t pt-6", className)}>
      {showHeader && (
        <div className="space-y-1">
          <h4 className="flex items-center gap-2 font-semibold">
            {isCorrect === undefined ? null : isCorrect ? (
              <CheckCircle className="h-5 w-5 text-success" aria-hidden />
            ) : (
              <XCircle className="h-5 w-5 text-destructive" aria-hidden />
            )}
            {headerLabel}
          </h4>
          {choices.length > 0 && (selectedLabels || correctLabels || unmatchedAnswer) ? (
            <p className="text-sm text-muted-foreground">
              {selectedLabels ? <>{chosenAnswerLead} {selectedLabels}. </> : null}
              {!selectedLabels && unmatchedAnswer ? (
                <>
                  {chosenAnswerLead} {unmatchedAnswer}.{" "}
                </>
              ) : null}
              {correctLabels ? <>Correct answer: {correctLabels}</> : null}
            </p>
          ) : null}
        </div>
      )}

      {solutionText ? (
        <section data-tour="how-to-solve" className="space-y-2">
          <h5 className="flex items-center gap-2 text-sm font-semibold">
            <Lightbulb className="h-4 w-4 text-primary" aria-hidden />
            How to solve it
          </h5>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
            <MathText text={solutionText} />
          </p>
        </section>
      ) : null}

      {hasChoiceExplanations && correctChoices.length > 0 ? (
        <section className="space-y-2">
          <h5 className="text-sm font-semibold">
            {correctChoices.length === 1
              ? `Why ${correctChoices[0].label} is correct`
              : "Why the correct answers work"}
          </h5>
          <div className="space-y-2">
            {correctChoices.map((choice) => (
              <ChoiceBreakdownCard
                key={choice.id}
                choice={choice}
                selected={selectedSet.has(choice.id)}
                selectedChoiceLabel={selectedChoiceLabel}
              />
            ))}
          </div>
        </section>
      ) : null}

      {hasChoiceExplanations && incorrectChoices.length > 0 ? (
        <section data-tour="why-wrong" className="space-y-2">
          <h5 className="text-sm font-semibold">Why the other choices are wrong</h5>
          <div className="space-y-2">
            {incorrectChoices.map((choice) => (
              <ChoiceBreakdownCard
                key={choice.id}
                choice={choice}
                selected={selectedSet.has(choice.id)}
                selectedChoiceLabel={selectedChoiceLabel}
              />
            ))}
          </div>
        </section>
      ) : null}

      {commonTrap ? <CommonTrapCallout commonTrap={commonTrap} /> : null}

      {showTutorTip ? (
        <section data-tour="tutor-tip" className="space-y-2">
          <h5 className="text-sm font-semibold">Tutor tip</h5>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
            <MathText text={tutorTip!} />
          </p>
        </section>
      ) : null}

      {showSkills ? (
        <section data-tour="skill-to-improve" className="space-y-2">
          <h5 className="flex items-center gap-2 text-sm font-semibold">
            <Target className="h-4 w-4 text-primary" aria-hidden />
            Skill to improve
          </h5>
          {skillWorksheetStudentUid || skillWorksheetBuilder ? (
            <SkillWorksheetPicker
              key={question.id}
              studentUid={skillWorksheetStudentUid}
              returnTo={skillWorksheetReturnTo}
              skills={skills}
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              {skills.map((skill) => (
                <Badge key={skill.code} variant="secondary">
                  {skill.label}
                </Badge>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}