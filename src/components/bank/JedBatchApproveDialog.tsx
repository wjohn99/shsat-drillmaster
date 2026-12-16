import { useMemo, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuestionReviews } from "@/contexts/QuestionReviewContext";
import { loadDiagnosticQuestionCatalog, loadFullPracticeCatalog } from "@/data/questionCatalog";
import { isHeldFromCurrentProduct } from "@/data/scopeHolds";
import {
  batchApproveWrites,
  buildBatchApprovePreview,
  parseQuestionIdList,
  type BatchApprovePreviewItem,
} from "@/lib/jedBatchApprove";
import {
  canReviewQuestions,
  isJedReviewer,
  type BatchApproveResult,
} from "@/lib/questionReviewService";
import type { Question } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** Served copies only: scope-held versions are never shown to anyone, so they are not approvable. */
function loadServedCatalogs(): { bank: Question[]; diagnostic: Question[] } {
  return {
    bank: loadFullPracticeCatalog().questions,
    diagnostic: loadDiagnosticQuestionCatalog().questions.filter(
      (question) => !isHeldFromCurrentProduct(question),
    ),
  };
}

function statusLabel(item: BatchApprovePreviewItem): string {
  if (item.status === "approved") return "Already approved";
  if (item.status === "final") return "Already final";
  return item.changedSinceApproval ? "Provisional (changed since approval)" : "Provisional";
}

/** Jed only. Paste question IDs, check the preview, then approve every provisional copy at once. */
export function JedBatchApproveDialog() {
  const { profile } = useAuth();
  const { states, jedBatchApprove } = useQuestionReviews();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<BatchApproveResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isJed = canReviewQuestions(profile?.role) && isJedReviewer(profile?.email);

  const catalogs = useMemo(() => (open && isJed ? loadServedCatalogs() : null), [open, isJed]);
  const ids = useMemo(() => parseQuestionIdList(text), [text]);
  const preview = useMemo(
    () => (catalogs ? buildBatchApprovePreview(ids, catalogs, states) : null),
    [catalogs, ids, states],
  );
  const writes = useMemo(() => (preview ? batchApproveWrites(preview) : []), [preview]);
  const provisionalCount = preview?.items.filter((item) => item.status === "provisional").length ?? 0;

  if (!isJed) return null;

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setResult(null);
      setError(null);
    }
  };

  const handleConfirm = async () => {
    if (writes.length === 0) return;
    setSubmitting(true);
    setError(null);
    setResult(null);
    try {
      setResult(await jedBatchApprove(writes));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve these questions.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <ShieldCheck className="mr-2 h-4 w-4" />
          Batch approve
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Batch approve</DialogTitle>
          <DialogDescription>
            Paste question IDs, separated by commas, spaces or new lines. Check the list, then
            confirm. Each approval covers the version of the question in the app right now.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="batch-approve-ids">Question IDs</Label>
          <Textarea
            id="batch-approve-ids"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setResult(null);
              setError(null);
            }}
            placeholder="MATH-ALG-010, MATH-GEO-003, ELA-RC-012"
            rows={4}
          />
        </div>

        {preview && ids.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {ids.length} ID{ids.length === 1 ? "" : "s"} pasted. {provisionalCount} provisional
              item{provisionalCount === 1 ? "" : "s"} will be approved.
            </p>
            {preview.items.length > 0 && (
              <ul className="max-h-72 space-y-1 overflow-y-auto rounded-xl border px-3 py-2">
                {preview.items.map((item) => (
                  <li
                    key={`${item.track}:${item.questionId}`}
                    className="flex flex-wrap items-center gap-2 py-1 text-sm"
                  >
                    <span className="font-mono">{item.questionId}</span>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {item.track === "bank" ? "Bank" : "Diagnostic"}
                    </Badge>
                    <span className="text-muted-foreground">{item.subject}</span>
                    {item.contentVersion > 1 && (
                      <span className="text-muted-foreground">v{item.contentVersion}</span>
                    )}
                    <Badge
                      variant="outline"
                      className={
                        item.status === "provisional"
                          ? "ml-auto border-amber-400/80 bg-amber-50 text-amber-900"
                          : "ml-auto border-emerald-300 bg-emerald-50 text-emerald-900"
                      }
                    >
                      {statusLabel(item)}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            {preview.notFound.length > 0 && (
              <p className="text-sm text-destructive">
                Not found: {preview.notFound.join(", ")}
              </p>
            )}
          </div>
        )}

        {result && (
          <div className="space-y-1 rounded-xl border px-3 py-3 text-sm" role="status">
            <p>
              Approved {result.approvedIds.length} question
              {result.approvedIds.length === 1 ? "" : "s"}.
            </p>
            {result.failures.length > 0 && (
              <p className="text-destructive">
                {result.failures.length} failed:{" "}
                {result.failures.map((failure) => `${failure.questionId} (${failure.error})`).join(", ")}
              </p>
            )}
          </div>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Close
          </Button>
          <Button onClick={() => void handleConfirm()} disabled={submitting || writes.length === 0}>
            {submitting
              ? "Approving..."
              : `Confirm: approve ${provisionalCount} item${provisionalCount === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
