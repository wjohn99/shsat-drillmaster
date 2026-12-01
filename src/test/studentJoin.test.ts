import { describe, expect, it } from "vitest";
import {
  isJoinToken,
  isWaitingStudentBoard,
  newJoinToken,
  newPendingBoardId,
  studentJoinPath,
  studentJoinUrl,
} from "@/lib/studentJoin";

describe("student join links", () => {
  it("builds a one-time link from the site address", () => {
    const token = "ab".repeat(32);
    expect(studentJoinPath(token)).toBe(`/join/${token}`);
    expect(studentJoinUrl(token, "https://stepprephub.com/")).toBe(
      `https://stepprephub.com/join/${token}`,
    );
    expect(isJoinToken(token)).toBe(true);
    expect(isJoinToken("not-a-token")).toBe(false);
  });

  it("makes a long token and a pending board id", () => {
    expect(newJoinToken()).toMatch(/^[a-f0-9]{64}$/);
    expect(newPendingBoardId()).toMatch(/^pending-[a-f0-9]{32}$/);
    expect(newJoinToken()).not.toBe(newJoinToken());
  });

  it("treats a pending board as waiting for the student", () => {
    expect(isWaitingStudentBoard({ id: `pending-${"c".repeat(32)}` })).toBe(true);
    expect(isWaitingStudentBoard({ id: "real-student" })).toBe(false);
    expect(isWaitingStudentBoard(null)).toBe(false);
  });
});
