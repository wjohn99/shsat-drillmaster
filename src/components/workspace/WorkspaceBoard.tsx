import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Loader2, Pencil, Plus } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { workspaceBoardAccentColor } from "@/lib/workspaceBoardColors";
import {
  fetchAssignmentsForStudent,
  fetchAssignmentsForTutor,
  fetchTutors,
} from "@/lib/assignmentService";
import { fetchDiagnosticProgress, fetchDiagnosticProgressForTutor } from "@/lib/diagnosticProgressService";
import { pickLatestCompletedAssignment } from "@/lib/dashboardStats";
import { firstAndLatestDiagnostic } from "@/lib/diagnosticReport";
import { fetchPracticeSessionsForStudent, fetchPracticeSessionsForTutor } from "@/lib/practiceSessionService";
import { buildStudentRoadmapSnapshot } from "@/lib/studentRoadmap";
import { fetchCardBadgeCounts, persistCardBadgeCounts } from "@/lib/workspaceCardContentService";
import {
  createWorkspaceList,
  fetchWorkspaceBoard,
  fetchWorkspaceCards,
  fetchWorkspaceLists,
  isWorkspaceBoardArchived,
  isWorkspaceConflictError,
  replaceStudentJoinToken,
  setWorkspaceBoardArchived,
  updateWorkspaceBoardDiagnosticAssigned,
  updateWorkspaceBoardDiagnosticExtendedTime,
  updateWorkspaceBoardRoadmap,
} from "@/lib/workspaceService";
import { Timestamp } from "firebase/firestore";
import {
  parseWorkspaceCardParam,
  workspaceBoardPath,
  workspaceCardFocusesActivity,
} from "@/lib/workspaceNavigation";
import { copyStudentJoinLink, isWaitingStudentBoard, studentJoinUrl } from "@/lib/studentJoin";
import { toast } from "@/hooks/use-toast";
import type { TutorOption, WorksheetAssignment } from "@/types/assignment";
import type { PracticeSessionRecord } from "@/types/practiceSession";
import type { StudentRoadmap, WorkspaceBoard as WorkspaceBoardType, WorkspaceCard, WorkspaceList } from "@/types/workspace";
import { AssignedTutorSelect } from "./AssignedTutorSelect";
import { BoardListColumn, boardListColumnWidthClass } from "./BoardListColumn";
import { CardDetailModal } from "./CardDetailModal";
import { EditBoardDetailsDialog } from "./EditBoardDetailsDialog";
import { StudentQuickActions } from "./StudentQuickActions";
import { useViewAsStudent } from "@/contexts/ViewAsStudentContext";
import { useDemoTutorial } from "@/contexts/DemoTutorialContext";
import { ensureDemoTutorialAssignmentOnSessionCard } from "@/lib/demoTutorialAssignment";
import {
  DEMO_TUTORIAL_DISMISS_CARD,
  DEMO_TUTORIAL_STEPS,
  isDemoTutorialSessionCardTitle,
  tutorialOpensSessionCard,
  tutorialShowsAssignedWorksheet,
} from "@/lib/demoTutorial";
import { StudentRoadmapPanel } from "./StudentRoadmapPanel";
import { TutorPrivatePanel } from "./TutorPrivatePanel";

interface WorkspaceBoardProps {
  boardId: string;
  readOnly?: boolean;
  /** Students can add lists and cards, and rename or delete cards, without full tutor edit access. */
  canCreateListsAndCards?: boolean;
  showBackLink?: boolean;
}

export function WorkspaceBoard({
  boardId,
  readOnly = false,
  canCreateListsAndCards = !readOnly,
  showBackLink = false,
}: WorkspaceBoardProps) {
  const { viewAs } = useViewAsStudent();
  const { active: tutorialActive, stepIndex: tutorialStepIndex } = useDemoTutorial();
  const location = useLocation();
  const navigate = useNavigate();
  const previewThisBoard = viewAs?.uid === boardId;
  const cardParam = parseWorkspaceCardParam(location.search);
  const skipActivityFocusRef = useRef(false);
  const ignoreCardRestoreRef = useRef(false);
  const tourOpenedCardRef = useRef(false);
  const tourDismissHoldRef = useRef(false);
  const tutorialShouldOpenCardRef = useRef(false);
  const tutorialAssignmentReadyRef = useRef(false);
  const [board, setBoard] = useState<WorkspaceBoardType | null>(null);
  const [lists, setLists] = useState<WorkspaceList[]>([]);
  const [cards, setCards] = useState<WorkspaceCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCard, setSelectedCard] = useState<WorkspaceCard | null>(null);
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [focusCardNotes, setFocusCardNotes] = useState(false);
  const [focusCardActivity, setFocusCardActivity] = useState(false);
  const [selectedListTitle, setSelectedListTitle] = useState<string | undefined>();
  const [addingList, setAddingList] = useState(false);
  const [newListTitle, setNewListTitle] = useState("");
  const [assignmentById, setAssignmentById] = useState<Map<string, WorksheetAssignment>>(
    () => new Map(),
  );
  const [lastSession, setLastSession] = useState<PracticeSessionRecord | null>(null);
  const [firstDiagnostic, setFirstDiagnostic] = useState<PracticeSessionRecord | null>(null);
  const [latestDiagnostic, setLatestDiagnostic] = useState<PracticeSessionRecord | null>(null);
  const [lastCompletedAssignment, setLastCompletedAssignment] =
    useState<WorksheetAssignment | null>(null);
  const [savingExtendedTime, setSavingExtendedTime] = useState(false);
  const [savingDiagnosticAssigned, setSavingDiagnosticAssigned] = useState(false);
  const [diagnosticInProgress, setDiagnosticInProgress] = useState(false);
  const [studentAssignments, setStudentAssignments] = useState<WorksheetAssignment[]>([]);
  const [studentSessions, setStudentSessions] = useState<PracticeSessionRecord[]>([]);
  const [savingRoadmap, setSavingRoadmap] = useState(false);
  const [editDetailsOpen, setEditDetailsOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [replacingJoinLink, setReplacingJoinLink] = useState(false);
  const [tutors, setTutors] = useState<TutorOption[]>([]);
  const roadmapUpdatedAtMsRef = useRef(0);

  const loadBoard = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent ?? false;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [boardRow, listRows, cardRows, assignmentRows, sessionRows, progressFlag] = await Promise.all([
        fetchWorkspaceBoard(boardId),
        fetchWorkspaceLists(boardId),
        fetchWorkspaceCards(boardId),
        readOnly && !previewThisBoard
          ? fetchAssignmentsForStudent().catch(() => [] as WorksheetAssignment[])
          : fetchAssignmentsForTutor().catch(() => [] as WorksheetAssignment[]),
        readOnly && !previewThisBoard
          ? fetchPracticeSessionsForStudent().catch(() => [] as PracticeSessionRecord[])
          : fetchPracticeSessionsForTutor().catch(() => [] as PracticeSessionRecord[]),
        readOnly && !previewThisBoard
          ? fetchDiagnosticProgress(boardId)
              .then((row) => Boolean(row))
              .catch(() => false)
          : fetchDiagnosticProgressForTutor()
              .then((rows) => rows.some((row) => row.userId === boardId))
              .catch(() => false),
      ]);
      if (!boardRow) {
        setError("Workspace board not found.");
        return;
      }
      const studentAssignments =
        readOnly && !previewThisBoard
          ? assignmentRows
          : assignmentRows.filter((a) => a.assignedToStudentUid === boardRow.studentUid);
      const map = new Map(studentAssignments.map((a) => [a.id, a]));
      setBoard(boardRow);
      roadmapUpdatedAtMsRef.current = boardRow.roadmapUpdatedAt?.toMillis?.() ?? 0;
      setLists(listRows);
      setCards(cardRows);
      setAssignmentById(map);
      setStudentAssignments(studentAssignments);
      setStudentSessions(sessionRows.filter((s) => s.userId === boardRow.studentUid));
      setDiagnosticInProgress(progressFlag);
      setLastSession(sessionRows.find((s) => s.userId === boardRow.studentUid) ?? null);
      const diagnosticPair = firstAndLatestDiagnostic(sessionRows, boardRow.studentUid);
      setFirstDiagnostic(diagnosticPair.first);
      setLatestDiagnostic(diagnosticPair.latest);
      setLastCompletedAssignment(pickLatestCompletedAssignment(studentAssignments));
      setSelectedCard((prev) => {
        if (!prev) return prev;
        return cardRows.find((c) => c.id === prev.id) ?? prev;
      });

      const missingBadgeIds = cardRows
        .filter((card) => card.commentCount == null || card.attachmentCount == null)
        .map((card) => card.id);
      if (missingBadgeIds.length > 0) {
        void fetchCardBadgeCounts(boardId, missingBadgeIds).then((counts) => {
          setCards((prev) =>
            prev.map((card) => {
              const next = counts.get(card.id);
              return next ? { ...card, ...next } : card;
            }),
          );
          if (!readOnly) {
            void persistCardBadgeCounts(boardId, counts).catch(() => undefined);
          }
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load workspace.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [boardId, previewThisBoard, readOnly]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  useEffect(() => {
    if (readOnly) {
      setTutors([]);
      return;
    }
    let cancelled = false;
    void fetchTutors()
      .then((rows) => {
        if (!cancelled) setTutors(rows);
      })
      .catch(() => {
        if (!cancelled) setTutors([]);
      });
    return () => {
      cancelled = true;
    };
  }, [readOnly]);

  const tutorialStep = tutorialActive ? DEMO_TUTORIAL_STEPS[tutorialStepIndex] : null;
  const tutorialShouldOpenCard = tutorialOpensSessionCard(tutorialStep);
  const tutorialShouldShowAssignedWorksheet = tutorialShowsAssignedWorksheet(tutorialStep);
  tutorialShouldOpenCardRef.current = tutorialShouldOpenCard;
  const tutorialTutorUid = board?.assignedTutorUid || board?.createdByUid;
  const tutorialStudentUid = board?.studentUid;

  useEffect(() => {
    if (!tutorialShouldShowAssignedWorksheet) {
      tutorialAssignmentReadyRef.current = false;
      return;
    }
    if (!tutorialTutorUid || !tutorialStudentUid || tutorialAssignmentReadyRef.current) return;

    let cancelled = false;
    void ensureDemoTutorialAssignmentOnSessionCard({
      tutorUid: tutorialTutorUid,
      boardId,
      studentUid: tutorialStudentUid,
    })
      .then((result) => {
        if (cancelled || !result.assignmentId) return;
        tutorialAssignmentReadyRef.current = true;
        return loadBoard({ silent: true });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [
    tutorialShouldShowAssignedWorksheet,
    tutorialTutorUid,
    tutorialStudentUid,
    boardId,
    loadBoard,
  ]);

  const replaceCardUrl = useCallback(
    (cardId: string | null) => {
      const next = workspaceBoardPath(boardId, cardId);
      const current = `${location.pathname}${location.search}`;
      if (current === next) return;
      navigate(next, { replace: true });
    },
    [boardId, location.pathname, location.search, navigate],
  );

  useEffect(() => {
    if (loading) return;
    if (ignoreCardRestoreRef.current) {
      if (!cardParam) ignoreCardRestoreRef.current = false;
      return;
    }
    if (!cardParam) {
      setFocusCardActivity(false);
      return;
    }
    if (selectedCard?.id === cardParam && cardModalOpen) return;
    const card = cards.find((row) => row.id === cardParam);
    if (!card) {
      toast({ title: "That card is no longer on this board." });
      ignoreCardRestoreRef.current = true;
      replaceCardUrl(null);
      return;
    }
    const list = lists.find((row) => row.id === card.listId);
    const fromLink =
      workspaceCardFocusesActivity(location.search) && !skipActivityFocusRef.current;
    skipActivityFocusRef.current = false;
    setFocusCardNotes(false);
    setFocusCardActivity(fromLink);
    setSelectedCard(card);
    setSelectedListTitle(list?.title);
    setCardModalOpen(true);
  }, [
    loading,
    cardParam,
    cards,
    lists,
    cardModalOpen,
    selectedCard?.id,
    replaceCardUrl,
    location.search,
  ]);

  const closeTourCard = useCallback(() => {
    if (tutorialShouldOpenCardRef.current) tourDismissHoldRef.current = true;
    tourOpenedCardRef.current = false;
    ignoreCardRestoreRef.current = true;
    setFocusCardNotes(false);
    setFocusCardActivity(false);
    setCardModalOpen(false);
    replaceCardUrl(null);
  }, [replaceCardUrl]);

  useEffect(() => {
    if (!tutorialShouldOpenCard) {
      tourDismissHoldRef.current = false;
      if (tourOpenedCardRef.current) closeTourCard();
      return;
    }
    if (tourDismissHoldRef.current) return;
    const card = cards.find((row) => isDemoTutorialSessionCardTitle(row.title));
    if (!card) return;
    if (selectedCard?.id === card.id && cardModalOpen) {
      tourOpenedCardRef.current = true;
      return;
    }
    const list = lists.find((row) => row.id === card.listId);
    tourOpenedCardRef.current = true;
    skipActivityFocusRef.current = true;
    setFocusCardNotes(false);
    setFocusCardActivity(false);
    setSelectedCard(card);
    setSelectedListTitle(list?.title);
    setCardModalOpen(true);
    replaceCardUrl(card.id);
  }, [
    tutorialShouldOpenCard,
    cards,
    lists,
    cardModalOpen,
    selectedCard?.id,
    replaceCardUrl,
    closeTourCard,
  ]);

  useEffect(() => {
    const onDismiss = () => closeTourCard();
    window.addEventListener(DEMO_TUTORIAL_DISMISS_CARD, onDismiss);
    return () => window.removeEventListener(DEMO_TUTORIAL_DISMISS_CARD, onDismiss);
  }, [closeTourCard]);

  const handleToggleDiagnosticAssigned = async (assigned: boolean) => {
    if (!board || readOnly || savingDiagnosticAssigned) return;
    setSavingDiagnosticAssigned(true);
    try {
      await updateWorkspaceBoardDiagnosticAssigned(board.id, assigned);
      setBoard({ ...board, diagnosticAssigned: assigned });
    } catch (err) {
      toast({
        title: "Could not update diagnostic assignment",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSavingDiagnosticAssigned(false);
    }
  };

  const handleToggleExtendedTime = async (enabled: boolean) => {
    if (!board || readOnly || savingExtendedTime) return;
    setSavingExtendedTime(true);
    try {
      await updateWorkspaceBoardDiagnosticExtendedTime(board.id, enabled);
      setBoard({ ...board, diagnosticExtendedTime: enabled });
    } catch (err) {
      toast({
        title: "Could not update extended time",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSavingExtendedTime(false);
    }
  };

  const handleAddList = async () => {
    const title = newListTitle.trim();
    if (!title) return;
    try {
      await createWorkspaceList(boardId, title);
      setNewListTitle("");
      setAddingList(false);
      await loadBoard();
    } catch (err) {
      toast({
        title: "Could not add list",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const snapshot = useMemo(() => {
    if (!board) return null;
    return buildStudentRoadmapSnapshot({
      board,
      sessions: studentSessions,
      assignments: studentAssignments,
      diagnosticInProgress,
    });
  }, [board, studentSessions, studentAssignments, diagnosticInProgress]);

  const handleSaveRoadmap = async (roadmap: StudentRoadmap) => {
    setSavingRoadmap(true);
    try {
      const result = await updateWorkspaceBoardRoadmap(boardId, roadmap, {
        expectedUpdatedAtMs: roadmapUpdatedAtMsRef.current,
      });
      roadmapUpdatedAtMsRef.current = result.roadmapUpdatedAtMs;
      setBoard((prev) =>
        prev
          ? {
              ...prev,
              roadmap,
              roadmapUpdatedAt: Timestamp.fromMillis(result.roadmapUpdatedAtMs),
            }
          : prev,
      );
      await loadBoard({ silent: true });
    } catch (err) {
      if (isWorkspaceConflictError(err)) {
        await loadBoard({ silent: true });
      }
      throw err;
    } finally {
      setSavingRoadmap(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !board) {
    return (
      <div className="text-center py-16 text-muted-foreground">
        <p>{error ?? "Board not found."}</p>
        {showBackLink ? (
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/workspace">Back to Workspace</Link>
          </Button>
        ) : null}
      </div>
    );
  }

  const boardAccent = workspaceBoardAccentColor(board.color);
  const archived = isWorkspaceBoardArchived(board);
  const waitingForStudent = isWaitingStudentBoard(board);

  const copyJoinLink = async () => {
    if (!board.joinToken) return;
    try {
      await copyStudentJoinLink(board.joinToken);
      toast({ title: "Link copied. Send it to the student." });
    } catch {
      toast({
        title: "Could not copy the link. Select it and copy it yourself.",
        variant: "destructive",
      });
    }
  };

  const makeNewJoinLink = async () => {
    setReplacingJoinLink(true);
    try {
      const joinToken = await replaceStudentJoinToken(board.id);
      setBoard((prev) => (prev ? { ...prev, joinToken, joinStatus: "waiting" } : prev));
      toast({ title: "New link ready. The old link no longer works." });
    } catch (err) {
      toast({
        title: "Could not make a new link",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setReplacingJoinLink(false);
    }
  };

  const handleArchive = async () => {
    setArchiving(true);
    try {
      await setWorkspaceBoardArchived(board.id, true);
      setBoard((prev) => (prev ? { ...prev, archivedAt: Timestamp.now() } : prev));
      setArchiveOpen(false);
      toast({
        title: "Board archived",
        description: "Cards, comments, and files are still saved.",
      });
    } catch (err) {
      toast({
        title: "Could not archive board",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setArchiving(false);
    }
  };

  const handleRestore = async () => {
    setArchiving(true);
    try {
      await setWorkspaceBoardArchived(board.id, false);
      setBoard((prev) => (prev ? { ...prev, archivedAt: null } : prev));
      toast({ title: "Board restored" });
    } catch (err) {
      toast({
        title: "Could not restore board",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setArchiving(false);
    }
  };

  return (
    <>
      {!readOnly && archived ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/50 px-4 py-3">
          <p className="text-sm">
            This board is archived. Cards, comments, files, and notes are still saved.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={archiving}
            onClick={() => void handleRestore()}
          >
            {archiving ? "Restoring" : "Restore board"}
          </Button>
        </div>
      ) : null}
      <div data-tour="student-board" className="mb-4 overflow-hidden rounded-xl border glass-surface">
        <div className="flex min-w-0">
          <div className="w-1.5 shrink-0" style={{ backgroundColor: boardAccent }} aria-hidden />
          <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-3 py-3 sm:gap-4 sm:px-5 sm:py-4">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              {showBackLink ? (
                <Button variant="ghost" size="sm" className="h-10 w-10 shrink-0 px-0 sm:h-9 sm:w-auto sm:px-3" asChild>
                  <Link to="/workspace" aria-label="Back to Workspace">
                    <ArrowLeft className="h-4 w-4 sm:mr-1" />
                    <span className="hidden sm:inline">Workspace</span>
                  </Link>
                </Button>
              ) : null}
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-1.5">
                  <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">{board.studentName}</h1>
                  {!readOnly ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-10 w-10 shrink-0 sm:h-8 sm:w-8"
                      title="Edit name and color"
                      onClick={() => setEditDetailsOpen(true)}
                    >
                      <Pencil className="h-4 w-4" />
                      <span className="sr-only">Edit name and color</span>
                    </Button>
                  ) : null}
                </div>
                {waitingForStudent ? (
                  <p className="truncate text-sm text-muted-foreground">Has not joined</p>
                ) : board.studentEmail ? (
                  <p className="truncate text-sm text-muted-foreground">{board.studentEmail}</p>
                ) : null}
              </div>
            </div>
            {!readOnly && !waitingForStudent ? (
              <StudentQuickActions
                tourId="board-actions"
                layout="board"
                onArchive={!archived ? () => setArchiveOpen(true) : undefined}
                className="w-full sm:w-auto sm:shrink-0 sm:justify-end"
                studentUid={board.studentUid}
                studentName={board.studentName}
                studentEmail={board.studentEmail}
                lastSession={lastSession}
                lastCompletedAssignment={lastCompletedAssignment}
                firstDiagnostic={firstDiagnostic}
                latestDiagnostic={latestDiagnostic}
                showOpenBoard={false}
                returnTo={`/workspace/${board.studentUid}`}
              />
            ) : null}
          </div>
          {waitingForStudent && board.joinToken ? (
            <div className="border-t border-border/70 px-3 py-3 sm:px-5">
              <p className="text-sm">
                This student has not joined yet. Send them this link. The first student who signs in
                with it gets this board.
              </p>
              <Input
                readOnly
                className="mt-2 text-sm"
                aria-label="Student join link"
                value={studentJoinUrl(board.joinToken, window.location.origin)}
                onFocus={(event) => event.currentTarget.select()}
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => void copyJoinLink()}>
                  Copy join link
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={replacingJoinLink}
                  onClick={() => void makeNewJoinLink()}
                >
                  {replacingJoinLink ? "Making a new link..." : "New link"}
                </Button>
                {!archived ? (
                  <Button type="button" size="sm" variant="outline" onClick={() => setArchiveOpen(true)}>
                    Archive
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
      {snapshot ? (
        <StudentRoadmapPanel
          snapshot={snapshot}
          readOnly={readOnly}
          saving={savingRoadmap}
          onSave={handleSaveRoadmap}
          cards={cards}
          lists={lists}
          onOpenCard={(cardId) => {
            const card = cards.find((row) => row.id === cardId);
            if (!card) {
              toast({ title: "That card is no longer on this board." });
              return;
            }
            const list = lists.find((row) => row.id === card.listId);
            skipActivityFocusRef.current = true;
            setFocusCardNotes(false);
            setFocusCardActivity(false);
            setSelectedCard(card);
            setSelectedListTitle(list?.title);
            setCardModalOpen(true);
            replaceCardUrl(card.id);
          }}
          embedded
          aside={readOnly ? undefined : <TutorPrivatePanel boardId={boardId} />}
          settings={
            readOnly ? undefined : (
              <>
                <div data-tour="assign-diagnostic" className="flex items-center gap-2">
                  <Switch
                    id={`diagnostic-assigned-${board.id}`}
                    checked={Boolean(board.diagnosticAssigned)}
                    onCheckedChange={(checked) => void handleToggleDiagnosticAssigned(checked)}
                    disabled={savingDiagnosticAssigned}
                  />
                  <Label
                    htmlFor={`diagnostic-assigned-${board.id}`}
                    className="text-sm font-normal"
                  >
                    Assign diagnostic
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id={`diagnostic-extended-time-${board.id}`}
                    checked={Boolean(board.diagnosticExtendedTime)}
                    onCheckedChange={(checked) => void handleToggleExtendedTime(checked)}
                    disabled={savingExtendedTime}
                  />
                  <Label
                    htmlFor={`diagnostic-extended-time-${board.id}`}
                    className="text-sm font-normal"
                  >
                    Extended time (360 min)
                  </Label>
                </div>
                <AssignedTutorSelect
                  board={board}
                  tutors={tutors}
                  compact
                  onAssigned={(next) => {
                    setBoard((prev) => (prev ? { ...prev, ...next } : prev));
                  }}
                />
              </>
            )
          }
        />
      ) : null}
          </div>
        </div>
      </div>

      <div className="mb-2 px-1">
        <p className="text-sm font-medium text-muted-foreground">
          Session notes and homework
        </p>
      </div>
      <div
        data-tour="board-lists"
        className="flex flex-col items-stretch gap-4 pb-6 sm:min-h-[calc(100dvh-12rem)] sm:flex-row sm:items-start sm:overflow-x-auto sm:overscroll-x-contain sm:snap-x sm:snap-proximity"
      >
        {lists.length === 0 ? (
          <div className={`rounded-xl border border-dashed border-border bg-muted/40 px-4 py-6 sm:shrink-0 sm:snap-start ${boardListColumnWidthClass}`}>
            <p className="text-sm text-muted-foreground">
              {canCreateListsAndCards
                ? readOnly
                  ? "Add a list to start organizing your notes and files."
                  : "This board starts empty. Import Trello data or add a list to begin."
                : "No lists on this board yet."}
            </p>
          </div>
        ) : null}
        {lists.map((list) => (
          <BoardListColumn
            key={list.id}
            boardId={boardId}
            list={list}
            accentColor={boardAccent}
            cards={cards}
            assignmentById={assignmentById}
            readOnly={readOnly}
            canCreateListsAndCards={canCreateListsAndCards}
            onCardClick={(card, opts) => {
              skipActivityFocusRef.current = true;
              setFocusCardNotes(Boolean(opts?.focusNotes));
              setFocusCardActivity(false);
              setSelectedCard(card);
              setSelectedListTitle(list.title);
              setCardModalOpen(true);
              replaceCardUrl(card.id);
            }}
            onCardsChanged={() => void loadBoard({ silent: true })}
            onListChanged={() => void loadBoard({ silent: true })}
            onListRenamed={(listId, title) => {
              setLists((prev) =>
                prev.map((row) => (row.id === listId ? { ...row, title } : row)),
              );
            }}
          />
        ))}

        {canCreateListsAndCards && (
          <div className={`sm:shrink-0 sm:snap-start ${boardListColumnWidthClass}`}>
            {addingList ? (
              <div className="space-y-2 rounded-xl border glass-surface p-3">
                <Input
                  value={newListTitle}
                  onChange={(e) => setNewListTitle(e.target.value)}
                  placeholder="List title"
                  maxLength={200}
                  autoFocus
                />
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleAddList}>
                    Add list
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setAddingList(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddingList(true)}
                className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-dashed px-4 py-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/40"
              >
                <Plus className="h-4 w-4" />
                {lists.length === 0 ? "Add a list" : "Add another list"}
              </button>
            )}
          </div>
        )}
      </div>

      <CardDetailModal
        boardId={boardId}
        card={selectedCard}
        listTitle={selectedListTitle}
        open={cardModalOpen}
        readOnly={readOnly}
        canRenameAndDeleteCards={canCreateListsAndCards}
        focusNotes={focusCardNotes}
        focusActivity={focusCardActivity}
        tourId={tutorialShouldOpenCard ? "session-card" : undefined}
        tourLock={tutorialShouldOpenCard}
        tourActive={tutorialActive}
        onOpenChange={(next) => {
          if (!next) {
            ignoreCardRestoreRef.current = true;
            setFocusCardNotes(false);
            setFocusCardActivity(false);
            setCardModalOpen(false);
            replaceCardUrl(null);
            return;
          }
          setCardModalOpen(true);
        }}
        onUpdated={() => void loadBoard({ silent: true })}
      />
      {!readOnly ? (
        <AlertDialog open={archiveOpen} onOpenChange={setArchiveOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Archive this board?</AlertDialogTitle>
              <AlertDialogDescription>
                {board.studentName} leaves the active workspace and dashboard. Cards, comments,
                files, and notes stay saved, so you can restore the board if the student comes back.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={archiving}>Cancel</AlertDialogCancel>
              <Button type="button" disabled={archiving} onClick={() => void handleArchive()}>
                {archiving ? "Archiving" : "Archive board"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
      {!readOnly ? (
        <EditBoardDetailsDialog
          board={board}
          open={editDetailsOpen}
          onOpenChange={setEditDetailsOpen}
          onSaved={({ studentName, color }) => {
            setBoard((prev) => (prev ? { ...prev, studentName, color } : prev));
          }}
        />
      ) : null}
    </>
  );
}
