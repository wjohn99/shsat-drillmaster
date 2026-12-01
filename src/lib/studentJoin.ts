import { FirebaseError } from "firebase/app";
import { getFunctions, httpsCallable } from "firebase/functions";
import { getFirebaseApp } from "@/lib/firebase";
import type { WorkspaceBoard } from "@/types/workspace";

export const JOIN_TOKEN_PATTERN = /^[a-f0-9]{64}$/;
export const PENDING_BOARD_ID_PATTERN = /^pending-[a-f0-9]{32}$/;

function randomHex(bytes: number): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return Array.from(buffer, (value) => value.toString(16).padStart(2, "0")).join("");
}

export function newJoinToken(): string {
  return randomHex(32);
}

export function newPendingBoardId(): string {
  return `pending-${randomHex(16)}`;
}

export function isJoinToken(value: string | undefined | null): value is string {
  return typeof value === "string" && JOIN_TOKEN_PATTERN.test(value);
}

export function studentJoinPath(token: string): string {
  return `/join/${token}`;
}

export function studentJoinUrl(token: string, origin: string): string {
  const base = origin.replace(/\/$/, "");
  return `${base}${studentJoinPath(token)}`;
}

export function isWaitingStudentBoard(
  board: Pick<WorkspaceBoard, "id"> | null | undefined,
): boolean {
  return Boolean(board && PENDING_BOARD_ID_PATTERN.test(board.id));
}

export async function copyStudentJoinLink(token: string): Promise<void> {
  await navigator.clipboard.writeText(studentJoinUrl(token, window.location.origin));
}

function claimError(error: unknown): Error {
  const raw = error instanceof Error ? error.message.trim() : "";
  const message = raw.replace(/\s*\[\d+\]\s*$/, "");
  if (!(error instanceof FirebaseError)) {
    return error instanceof Error ? error : new Error("Could not open your board. Try again.");
  }
  const generic =
    message.length === 0 ||
    /^(internal|not-found|unavailable)$/i.test(message) ||
    message.startsWith("Firebase:");
  if (generic && (error.code === "functions/not-found" || error.code === "functions/unavailable" || error.code === "functions/internal")) {
    return new Error("Could not open your board yet. Ask your tutor to try the link again in a little while.");
  }
  if (!generic && message) return new Error(message);
  return new Error(message || "Could not open your board. Try again.");
}

export async function claimStudentBoard(token: string): Promise<string> {
  if (!isJoinToken(token)) {
    throw new Error("This link is not valid.");
  }
  const functions = getFunctions(getFirebaseApp(), "us-central1");
  const callable = httpsCallable<{ token: string }, { boardId: string }>(functions, "claimStudentBoard");
  try {
    const result = await callable({ token });
    const boardId = result.data?.boardId;
    if (!boardId) throw new Error("Could not open your board. Try again.");
    return boardId;
  } catch (error) {
    throw claimError(error);
  }
}
