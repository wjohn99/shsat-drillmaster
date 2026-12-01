const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  isJoinToken,
  isPendingBoardId,
  rewriteJoinValue,
  claimedBoardData,
  claimDecision,
} = require("./boardJoin");

const token = "a".repeat(64);
const pendingId = `pending-${"b".repeat(32)}`;

describe("student board join", () => {
  it("accepts a long one-time token and a pending board id", () => {
    assert.equal(isJoinToken(token), true);
    assert.equal(isJoinToken("short"), false);
    assert.equal(isPendingBoardId(pendingId), true);
    assert.equal(isPendingBoardId("student-uid"), false);
  });

  it("moves file paths onto the student's board and keeps the tutor's name", () => {
    const claimed = claimedBoardData(
      {
        studentUid: pendingId,
        studentName: "Avery",
        studentEmail: "",
        joinToken: token,
        joinStatus: "waiting",
        roadmap: { next: `See workspace/${pendingId}/cards/card-1/file.pdf` },
      },
      "real-student",
      "avery@gmail.com",
    );
    assert.equal(claimed.studentUid, "real-student");
    assert.equal(claimed.studentEmail, "avery@gmail.com");
    assert.equal(claimed.studentName, "Avery");
    assert.equal(claimed.joinToken, undefined);
    assert.equal(claimed.joinStatus, undefined);
    assert.equal(claimed.roadmap.next, "See workspace/real-student/cards/card-1/file.pdf");
  });

  it("gives the board only to a new student, and only once", () => {
    assert.equal(
      claimDecision({ role: "tutor", alreadyHasBoard: false, joinStatus: "waiting", uid: "t1" }).ok,
      false,
    );
    assert.equal(
      claimDecision({ role: "student", alreadyHasBoard: true, joinStatus: "waiting", uid: "s1" }).message,
      "This Google account already has a board. The link was not used.",
    );
    assert.equal(
      claimDecision({ role: "student", alreadyHasBoard: false, joinStatus: "waiting", uid: "s1" }).ok,
      true,
    );
    assert.equal(
      claimDecision({
        role: "student",
        alreadyHasBoard: false,
        joinStatus: "claiming",
        claimedByUid: "s1",
        uid: "s1",
      }).ok,
      true,
    );
    assert.equal(
      claimDecision({
        role: "student",
        alreadyHasBoard: false,
        joinStatus: "claiming",
        claimedByUid: "s2",
        uid: "s1",
      }).message,
      "This link has already been used.",
    );
  });

  it("rewrites nested file paths and leaves timestamps alone", () => {
    class Stamp {
      toMillis() {
        return 10;
      }
    }
    const stamp = new Stamp();
    const value = rewriteJoinValue(
      { path: `workspace-tutor/${pendingId}/notes/plan.pdf`, at: stamp, items: [1, `workspace/${pendingId}/x`] },
      pendingId,
      "student-9",
    );
    assert.equal(value.path, "workspace-tutor/student-9/notes/plan.pdf");
    assert.equal(value.at, stamp);
    assert.deepEqual(value.items, [1, "workspace/student-9/x"]);
  });
});
