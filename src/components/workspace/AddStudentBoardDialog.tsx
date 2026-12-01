import { useEffect, useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  DEFAULT_WORKSPACE_BOARD_COLOR,
  WORKSPACE_BOARD_COLORS,
} from "@/lib/workspaceBoardColors";
import {
  applyWorkspaceBoardTemplate,
  DEFAULT_WORKSPACE_BOARD_TEMPLATE_ID,
  WORKSPACE_BOARD_TEMPLATE_OPTIONS,
} from "@/lib/workspaceBoardTemplates";
import {
  createPendingStudentBoard,
  createWorkspaceBoard,
  fetchStudentsWithoutBoard,
} from "@/lib/workspaceService";
import { toast } from "@/hooks/use-toast";
import type { StudentOption } from "@/types/assignment";
import { cn } from "@/lib/utils";

const NEW_STUDENT = "new";

interface AddStudentBoardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (boardId: string) => void;
}

export function AddStudentBoardDialog({
  open,
  onOpenChange,
  onCreated,
}: AddStudentBoardDialogProps) {
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedUid, setSelectedUid] = useState(NEW_STUDENT);
  const [studentName, setStudentName] = useState("");
  const [templateId, setTemplateId] = useState(DEFAULT_WORKSPACE_BOARD_TEMPLATE_ID);
  const [boardColor, setBoardColor] = useState(DEFAULT_WORKSPACE_BOARD_COLOR);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      setSelectedUid(NEW_STUDENT);
      setStudentName("");
      setTemplateId(DEFAULT_WORKSPACE_BOARD_TEMPLATE_ID);
      setBoardColor(DEFAULT_WORKSPACE_BOARD_COLOR);
      try {
        const rows = await fetchStudentsWithoutBoard();
        if (!cancelled) setStudents(rows);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load students.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  const creatingNew = selectedUid === NEW_STUDENT;
  const selectedStudent = students.find((student) => student.uid === selectedUid) ?? null;

  const handleCreate = async () => {
    if (creatingNew && !studentName.trim()) return;
    if (!creatingNew && !selectedStudent) return;

    setSubmitting(true);
    setError(null);
    try {
      const boardId = creatingNew
        ? (await createPendingStudentBoard(studentName, { color: boardColor })).boardId
        : await createWorkspaceBoard(selectedStudent!, { color: boardColor });
      try {
        await applyWorkspaceBoardTemplate(boardId, templateId);
      } catch (err) {
        const detail = err instanceof Error ? err.message : "The template did not finish.";
        toast({
          title: "Board created",
          description: `The template did not finish. ${detail}`,
        });
        onCreated(boardId);
        onOpenChange(false);
        return;
      }
      onCreated(boardId);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create board.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add student workspace</DialogTitle>
          <DialogDescription>
            Type a name to set up a board before the student has an account. You will get a link
            to send them. If they already signed up, pick them from the list.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : (
          <div className="space-y-4">
            {students.length > 0 ? (
              <div className="space-y-2">
                <Label>Student</Label>
                <Select value={selectedUid} onValueChange={setSelectedUid}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a student" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NEW_STUDENT}>They have not signed up yet</SelectItem>
                    {students.map((student) => (
                      <SelectItem key={student.uid} value={student.uid}>
                        {student.displayName}
                        {student.email ? ` (${student.email})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {creatingNew ? (
              <div className="space-y-2">
                <Label htmlFor="new-student-name">Student name</Label>
                <Input
                  id="new-student-name"
                  value={studentName}
                  onChange={(event) => setStudentName(event.target.value)}
                  placeholder="Student name"
                  autoComplete="off"
                />
              </div>
            ) : null}

            <div className="space-y-2">
              <Label>Template</Label>
              <Select value={templateId} onValueChange={setTemplateId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a template" />
                </SelectTrigger>
                <SelectContent>
                  {WORKSPACE_BOARD_TEMPLATE_OPTIONS.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {WORKSPACE_BOARD_TEMPLATE_OPTIONS.find((option) => option.id === templateId)
                  ?.description}
              </p>
            </div>

            <div className="space-y-2">
              <Label>Board color</Label>
              <div className="flex flex-wrap gap-2">
                {WORKSPACE_BOARD_COLORS.map((swatch) => (
                  <button
                    key={swatch.id}
                    type="button"
                    title={swatch.label}
                    aria-label={`${swatch.label} board color`}
                    aria-pressed={boardColor === swatch.hex}
                    onClick={() => setBoardColor(swatch.hex)}
                    className={cn(
                      "h-10 w-10 rounded-full border-2 transition-transform hover:scale-105",
                      boardColor === swatch.hex
                        ? "border-foreground ring-2 ring-offset-2 ring-foreground/30"
                        : "border-black/20",
                    )}
                    style={{ backgroundColor: swatch.hex }}
                  />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Helps you spot this student&apos;s board at a glance.
              </p>
            </div>

            {error ? <p className="text-sm text-destructive">{error}</p> : null}

            <Button
              className="w-full"
              disabled={submitting || (creatingNew ? !studentName.trim() : !selectedStudent)}
              onClick={() => void handleCreate()}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4 mr-2" />
              )}
              {submitting
                ? "Creating board..."
                : creatingNew
                  ? "Create board and get a link"
                  : "Create board"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
