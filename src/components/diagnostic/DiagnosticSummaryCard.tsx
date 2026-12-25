import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  diagnosticCategoryProseLabel,
  diagnosticCategoryStatusLabel,
  type DiagnosticCategoryInsight,
  type DiagnosticSkillInsight,
  type DiagnosticSummary,
  type DiagnosticSummaryAudience,
} from "@/lib/diagnosticSummary";
import { assignToStudentNavState, studentPracticeNavState } from "@/types/worksheetsNavigation";
import { cn } from "@/lib/utils";

function statusClass(status: DiagnosticCategoryInsight["status"]): string {
  if (status === "priority") return "border-transparent bg-destructive text-destructive-foreground";
  if (status === "watch") return "border-transparent bg-secondary text-secondary-foreground";
  if (status === "strength") return "border-transparent bg-primary text-primary-foreground";
  return "";
}

function CategoryColumn({
  title,
  correct,
  total,
  rows,
}: {
  title: string;
  correct: number;
  total: number;
  rows: DiagnosticCategoryInsight[];
}) {
  if (rows.length === 0) return null;
  const missed = Math.max(0, total - correct);
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">{title}</p>
        <p className="text-xs tabular-nums text-muted-foreground">
          {correct}/{total}
          {missed > 0 ? `, ${missed} missed` : ", all correct"}
        </p>
      </div>
      <div className="overflow-hidden rounded-lg border">
        {rows.map((row, index) => {
          const rowMissed = row.total - row.correct;
          return (
            <div
              key={row.id}
              className={cn("space-y-2 px-3 py-2.5", index > 0 && "border-t", rowMissed > 0 && "bg-muted/30")}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{diagnosticCategoryProseLabel(row.id)}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge variant="outline" className={cn("font-medium", statusClass(row.status))}>
                      {diagnosticCategoryStatusLabel(row.status)}
                    </Badge>
                    {rowMissed > 0 ? (
                      <Badge variant="outline" className="font-medium">
                        {rowMissed === 1 ? "1 miss" : `${rowMissed} misses`}
                      </Badge>
                    ) : null}
                    {row.slow ? (
                      <Badge variant="outline" className="font-medium">
                        Slow
                      </Badge>
                    ) : null}
                    {row.rushed ? (
                      <Badge variant="outline" className="font-medium">
                        Rushed
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <p className="shrink-0 text-right">
                  <span className="block text-sm font-semibold tabular-nums">
                    {row.correct}/{row.total}
                  </span>
                  <span className="block text-xs tabular-nums text-muted-foreground">{row.accuracyPct}%</span>
                </p>
              </div>
              {row.weakSkills.length > 0 ? (
                <ul className="space-y-1">
                  {row.weakSkills.map((skill) => (
                    <li key={skill.code} className="flex items-baseline justify-between gap-3 text-xs">
                      <span className="text-foreground">{skill.label}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {skill.correct} of {skill.n}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function skillScoreLabel(skill: DiagnosticSkillInsight): string {
  return `${skill.correct} of ${skill.n}`;
}

export function DiagnosticSummaryCard({
  summary,
  audience,
  worksheetStudentUid,
  worksheetReturnTo,
  practiceMissedHref,
  practiceMissedLabel,
  showActions = true,
}: {
  summary: DiagnosticSummary;
  audience: DiagnosticSummaryAudience;
  worksheetStudentUid?: string;
  worksheetReturnTo?: string;
  practiceMissedHref?: string;
  practiceMissedLabel?: string;
  showActions?: boolean;
}) {
  const ela = summary.categories.filter((row) => row.group === "ELA");
  const math = summary.categories.filter((row) => row.group === "MATH");
  const canBuildWorksheet = showActions && audience === "tutor" && summary.recommendedTagCodes.length > 0;
  const canPracticeSkills = showActions && audience === "student" && summary.recommendedTagCodes.length > 0;
  const canPracticeMisses = showActions && Boolean(practiceMissedHref);
  const skillsTitle =
    audience === "student" ? "Practice these skills" : audience === "parent" ? "Next topics" : "Teach these skills";

  return (
    <Card data-tour="diagnostic-summary">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Summary and next steps</CardTitle>
        <p className="text-sm leading-relaxed text-foreground">{summary.headline}</p>
        {summary.notes.map((note) => (
          <p key={note} className="text-sm leading-relaxed text-muted-foreground">
            {note}
          </p>
        ))}
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <CategoryColumn title="ELA" correct={summary.elaCorrect} total={summary.elaTotal} rows={ela} />
          <CategoryColumn title="Math" correct={summary.mathCorrect} total={summary.mathTotal} rows={math} />
        </div>

        {summary.recommendedSkills.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">{skillsTitle}</p>
            <div className="overflow-hidden rounded-lg border">
              {summary.recommendedSkills.map((skill, index) => (
                <div
                  key={skill.code}
                  className={cn("flex items-center justify-between gap-3 px-3 py-2.5", index > 0 && "border-t")}
                >
                  <p className="text-sm font-medium">{skill.label}</p>
                  <p className="shrink-0 text-sm tabular-nums text-muted-foreground">{skillScoreLabel(skill)}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {summary.nextSteps.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Do next</p>
            <ol className="space-y-2">
              {summary.nextSteps.map((step, index) => (
                <li key={step} className="flex gap-3 text-sm leading-relaxed">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        {canBuildWorksheet || canPracticeSkills || canPracticeMisses ? (
          <div className="flex flex-wrap gap-2">
            {canBuildWorksheet ? (
              <Button size="sm" asChild>
                <Link
                  to="/worksheets"
                  state={assignToStudentNavState(worksheetStudentUid, {
                    returnTo: worksheetReturnTo,
                    suggestedTagCodes: summary.recommendedTagCodes,
                  })}
                >
                  Build worksheet
                </Link>
              </Button>
            ) : null}
            {canPracticeSkills ? (
              <Button size="sm" asChild>
                <Link
                  to="/worksheets"
                  state={studentPracticeNavState({
                    returnTo: worksheetReturnTo,
                    suggestedTagCodes: summary.recommendedTagCodes,
                  })}
                >
                  Practice these skills
                </Link>
              </Button>
            ) : null}
            {canPracticeMisses && practiceMissedHref ? (
              <Button size="sm" variant="outline" asChild>
                <Link to={practiceMissedHref}>{practiceMissedLabel ?? "Practice missed questions"}</Link>
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
