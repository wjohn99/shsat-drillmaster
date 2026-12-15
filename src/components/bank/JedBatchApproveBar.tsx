import { useState } from "react";
import { CheckSquare, ShieldCheck, X } from "lucide-react";
import { useQuestionReviews } from "@/contexts/QuestionReviewContext";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { ToastAction } from "@/components/ui/toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type JedBatchApproveBarProps = {
  /** IDs of provisional questions in the current filtered view. */
  candidateIds: string[];
  selectedIds: Set<string>;
  selecting: boolean;
  onSelectingChange: (selecting: boolean) => void;
  onSelectionChange: (ids: Set<string>) => void;
};

const PREVIEW_LIMIT = 12;

/** Jed only. Pick provisional questions in the bank and approve them together. */
export function JedBatchApproveBar({
  candidateIds,
  selectedIds,
  selecting,
  onSelectingChange,
  onSelectionChange,
}: JedBatchApproveBarProps) {
  const { jedBatchApprove, jedResetApprovals } = useQuestionReviews();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [working, setWorking] = useState(false);

  const selected = candidateIds.filter((id) => selectedIds.has(id));
  const allSelected = candidateIds.length > 0 && selected.length === candidateIds.length;

  const undo = async (ids: string[]) => {
    try {
      await jedResetApprovals(ids);
      toast({ title: "Undone", description: `${ids.length} question(s) are provisional again.` });
    } catch (err) {
      toast({
        title: "Could not undo",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const approve = async () => {
    const ids = selected;
    setWorking(true);
    try {
      await jedBatchApprove(ids);
      onSelectionChange(new Set());
      onSelectingChange(false);
      toast({
        title: `Approved ${ids.length} question${ids.length === 1 ? "" : "s"}`,
        description: "The provisional tag is removed.",
        action: (
          <ToastAction altText="Undo approval" onClick={() => void undo(ids)}>
            Undo
          </ToastAction>
        ),
      });
    } catch (err) {
      toast({
        title: "Batch approval did not finish",
        description:
          (err instanceof Error ? err.message : "Please try again.") +
          " Check the list: some questions may already be approved.",
        variant: "destructive",
      });
    } finally {
      setWorking(false);
      setConfirmOpen(false);
    }
  };

  if (!selecting) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => onSelectingChange(true)}
        disabled={candidateIds.length === 0}
        title={
          candidateIds.length === 0
            ? "No provisional questions in this view."
            : "Select provisional questions to approve together."
        }
      >
        <CheckSquare className="mr-2 h-4 w-4" />
        Batch approve
      </Button>
    );
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border bg-card px-3 py-2">
      <ShieldCheck className="h-4 w-4 text-muted-foreground" />
      <span className="text-sm">
        {selected.length} of {candidateIds.length} provisional selected
      </span>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onSelectionChange(allSelected ? new Set() : new Set(candidateIds))}
      >
        {allSelected ? "Clear" : "Select all shown"}
      </Button>
      <div className="ml-auto flex items-center gap-2">
        <Button
          size="sm"
          disabled={selected.length === 0 || working}
          onClick={() => setConfirmOpen(true)}
        >
          Approve {selected.length || ""}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Stop selecting"
          onClick={() => {
            onSelectionChange(new Set());
            onSelectingChange(false);
          }}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={(open) => !working && setConfirmOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Approve {selected.length} question{selected.length === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  This removes the provisional tag from each one. If a question's content changes
                  later, its approval is withdrawn automatically.
                </p>
                <p className="font-mono text-xs">
                  {selected.slice(0, PREVIEW_LIMIT).join(", ")}
                  {selected.length > PREVIEW_LIMIT
                    ? ` and ${selected.length - PREVIEW_LIMIT} more`
                    : ""}
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={working}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={working}
              onClick={(event) => {
                event.preventDefault();
                void approve();
              }}
            >
              {working ? "Approving..." : "Approve"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
