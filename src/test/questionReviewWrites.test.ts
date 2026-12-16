import { beforeEach, describe, expect, it, vi } from "vitest";

type Write = { kind: string; path: string; data: Record<string, unknown>; options?: unknown };

const store = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
  writes: [] as { kind: string; path: string; data: Record<string, unknown>; options?: unknown }[],
  commits: [] as number[],
  failCommit: 0,
}));

vi.mock("@/lib/firebase", () => ({
  isFirebaseConfigured: true,
  getFirebaseDb: () => ({}),
}));

vi.mock("firebase/firestore", () => {
  const snap = (path: string) => ({
    id: path.split("/").pop(),
    exists: () => store.docs.has(path),
    data: () => store.docs.get(path),
  });
  return {
    arrayUnion: (...values: unknown[]) => ({ __arrayUnion: values }),
    serverTimestamp: () => "SERVER_TIME",
    collection: (_db: unknown, ...parts: string[]) => ({ path: parts.join("/") }),
    doc: (_db: unknown, ...parts: string[]) => ({ path: parts.join("/") }),
    getDoc: async (ref: { path: string }) => snap(ref.path),
    getDocs: async () => ({ docs: [] }),
    onSnapshot: () => () => undefined,
    setDoc: async (ref: { path: string }, data: Record<string, unknown>, options?: unknown) => {
      store.writes.push({ kind: "set", path: ref.path, data, options });
    },
    updateDoc: async (ref: { path: string }, data: Record<string, unknown>) => {
      store.writes.push({ kind: "update", path: ref.path, data });
    },
    writeBatch: () => {
      const pending: Write[] = [];
      return {
        set: (ref: { path: string }, data: Record<string, unknown>, options?: unknown) => {
          pending.push({ kind: "batch-set", path: ref.path, data, options });
        },
        commit: async () => {
          if (store.failCommit > 0) {
            store.failCommit -= 1;
            throw new Error("permission-denied");
          }
          store.commits.push(pending.length);
          store.writes.push(...pending);
        },
      };
    },
  };
});

import {
  approveQuestionAsJed,
  batchApproveQuestionsAsJed,
  jedApprovalWrite,
  saveTutorQuestionReview,
} from "@/lib/questionReviewService";

const JED = { jedUid: "jed-uid", jedEmail: "Jed@StepPrepTutoring.com" };

beforeEach(() => {
  store.docs.clear();
  store.writes.length = 0;
  store.commits.length = 0;
  store.failCommit = 0;
});

describe("tutor review writes", () => {
  it("never writes Jed's fields or the fingerprints on an approved doc", async () => {
    store.docs.set("question_reviews/Q1", {
      questionId: "Q1",
      jedApproved: true,
      jedApprovedAtMs: 5,
      jedApprovedFingerprints: ["f1-aaaaaaaa"],
      reviewerUids: [],
    });
    await saveTutorQuestionReview({
      questionId: "Q1",
      tutorUid: "t1",
      tutorName: "Tutor",
      tutorEmail: "t@x.com",
      comment: "",
      suggestedEdits: "",
    });
    const summary = store.writes.filter((w) => w.path === "question_reviews/Q1");
    expect(summary).toHaveLength(1);
    expect(summary[0].kind).toBe("update");
    expect(summary[0].data.awaitingJedApproval).toBe(true);
    for (const key of [
      "jedApproved",
      "jedApprovedAtMs",
      "jedApprovedByUid",
      "jedApprovedByEmail",
      "jedApprovedFingerprints",
      "jedLegacyApprovedAtMs",
    ]) {
      expect(summary[0].data).not.toHaveProperty(key);
    }
  });

  it("does not touch fingerprints on a doc Jed has not approved", async () => {
    store.docs.set("question_reviews/Q2", { questionId: "Q2", jedApproved: false, reviewerUids: [] });
    await saveTutorQuestionReview({
      questionId: "Q2",
      tutorUid: "t1",
      tutorName: "Tutor",
      tutorEmail: "t@x.com",
      comment: "",
      suggestedEdits: "",
    });
    const summary = store.writes.find((w) => w.path === "question_reviews/Q2");
    expect(summary?.data).not.toHaveProperty("jedApprovedFingerprints");
  });
});

describe("Jed approval writes", () => {
  it("appends the fingerprint with a merge", async () => {
    await approveQuestionAsJed({ questionId: "Q1", fingerprint: "f1-12345678", ...JED });
    const write = store.writes[0];
    expect(write.options).toEqual({ merge: true });
    expect(write.data.jedApprovedFingerprints).toEqual({ __arrayUnion: ["f1-12345678"] });
    expect(write.data.jedApprovedByEmail).toBe("jed@steppreptutoring.com");
    expect(write.data).not.toHaveProperty("jedLegacyApprovedAtMs");
  });

  it("keeps the time of a legacy approval when Jed re-approves", () => {
    const write = jedApprovalWrite({
      questionId: "Q1",
      fingerprints: ["f1-12345678"],
      existing: { jedApproved: true, jedApprovedAtMs: 1234 },
      ...JED,
      now: 9999,
    });
    expect(write.jedLegacyApprovedAtMs).toBe(1234);
    expect(write.jedApprovedAtMs).toBe(9999);

    const noTime = jedApprovalWrite({
      questionId: "Q1",
      fingerprints: ["f1-12345678"],
      existing: { jedApproved: true },
      ...JED,
      now: 9999,
    });
    expect(noTime.jedLegacyApprovedAtMs).toBe(1);

    const alreadyFingerprinted = jedApprovalWrite({
      questionId: "Q1",
      fingerprints: ["f1-12345678"],
      existing: { jedApproved: true, jedApprovedAtMs: 1234, jedApprovedFingerprints: ["f1-aaaaaaaa"] },
      ...JED,
      now: 9999,
    });
    expect(alreadyFingerprinted).not.toHaveProperty("jedLegacyApprovedAtMs");
  });

  it("refuses anyone but Jed", async () => {
    await expect(
      approveQuestionAsJed({ questionId: "Q1", fingerprint: "f1-1", jedUid: "x", jedEmail: "tutor@x.com" }),
    ).rejects.toThrow();
    await expect(
      batchApproveQuestionsAsJed({
        items: [{ questionId: "Q1", fingerprints: ["f1-1"] }],
        jedUid: "x",
        jedEmail: "tutor@x.com",
      }),
    ).rejects.toThrow();
    expect(store.writes).toHaveLength(0);
  });
});

describe("batchApproveQuestionsAsJed", () => {
  it("writes in chunks of at most 400 and reports every ID", async () => {
    const items = Array.from({ length: 901 }, (_, i) => ({
      questionId: `Q${i}`,
      fingerprints: [`f1-${i}`],
    }));
    const result = await batchApproveQuestionsAsJed({ items, ...JED });
    expect(store.commits).toEqual([400, 400, 101]);
    expect(result.approvedIds).toHaveLength(901);
    expect(result.failures).toEqual([]);
    expect(store.writes[0].options).toEqual({ merge: true });
    expect(store.writes[0].data.jedApprovedFingerprints).toEqual({ __arrayUnion: ["f1-0"] });
  });

  it("reports a failed chunk and still writes the others", async () => {
    store.failCommit = 1;
    const items = Array.from({ length: 450 }, (_, i) => ({ questionId: `Q${i}`, fingerprints: ["f1-x"] }));
    const result = await batchApproveQuestionsAsJed({ items, ...JED });
    expect(result.failures).toHaveLength(400);
    expect(result.failures[0]).toEqual({ questionId: "Q0", error: "permission-denied" });
    expect(result.approvedIds).toHaveLength(50);
  });
});
