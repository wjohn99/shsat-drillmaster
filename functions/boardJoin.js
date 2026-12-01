const JOIN_TOKEN_PATTERN = /^[a-f0-9]{64}$/;
const PENDING_BOARD_ID_PATTERN = /^pending-[a-f0-9]{32}$/;
const STORAGE_BUCKET = "drillmaster-cee20.firebasestorage.app";

function isJoinToken(value) {
  return typeof value === "string" && JOIN_TOKEN_PATTERN.test(value);
}

function isPendingBoardId(value) {
  return typeof value === "string" && PENDING_BOARD_ID_PATTERN.test(value);
}

function rewriteJoinValue(value, fromId, toId) {
  if (typeof value === "string") {
    return value
      .split(`workspace/${fromId}/`)
      .join(`workspace/${toId}/`)
      .split(`workspace-tutor/${fromId}/`)
      .join(`workspace-tutor/${toId}/`);
  }
  if (Array.isArray(value)) {
    return value.map((item) => rewriteJoinValue(item, fromId, toId));
  }
  if (!value || typeof value !== "object") return value;
  if (value.constructor && value.constructor !== Object) return value;
  const next = {};
  for (const [key, child] of Object.entries(value)) {
    next[key] = rewriteJoinValue(child, fromId, toId);
  }
  return next;
}

function claimedBoardData(source, uid, email) {
  const next = rewriteJoinValue({ ...source }, source.studentUid || "", uid);
  delete next.joinToken;
  delete next.joinStatus;
  delete next.claimedByUid;
  delete next.claimedAt;
  delete next.joinClaimInProgress;
  next.studentUid = uid;
  next.studentEmail = email || "";
  return next;
}

/**
 * @returns {{ ok: true } | { ok: false, code: string, message: string }}
 */
function claimDecision({ role, alreadyHasBoard, joinStatus, claimedByUid, uid }) {
  if (role !== "student") {
    return {
      ok: false,
      code: "failed-precondition",
      message: "This link is for a new student. Sign out, then have the student open it.",
    };
  }
  if (alreadyHasBoard) {
    return {
      ok: false,
      code: "failed-precondition",
      message: "This Google account already has a board. The link was not used.",
    };
  }
  if (joinStatus === "waiting" || (joinStatus === "claiming" && claimedByUid === uid)) {
    return { ok: true };
  }
  return {
    ok: false,
    code: "failed-precondition",
    message: "This link has already been used.",
  };
}

async function copyCollection(sourceRef, destRef, fromId, toId) {
  const collections = await sourceRef.listCollections();
  for (const sourceCollection of collections) {
    const docs = await sourceCollection.get();
    for (const child of docs.docs) {
      const childDest = destRef.collection(sourceCollection.id).doc(child.id);
      const data = rewriteJoinValue(child.data(), fromId, toId);
      await childDest.set(data);
      await copyCollection(child.ref, childDest, fromId, toId);
    }
  }
}

async function copyStoragePrefix(bucket, fromPrefix, toPrefix) {
  const [files] = await bucket.getFiles({ prefix: fromPrefix });
  for (const file of files) {
    if (!file.name.startsWith(fromPrefix)) continue;
    const destName = `${toPrefix}${file.name.slice(fromPrefix.length)}`;
    if (!destName || destName === file.name) continue;
    await file.copy(bucket.file(destName));
  }
}

async function copyBoardStorage(bucket, fromId, toId) {
  await copyStoragePrefix(bucket, `workspace/${fromId}/`, `workspace/${toId}/`);
  await copyStoragePrefix(bucket, `workspace-tutor/${fromId}/`, `workspace-tutor/${toId}/`);
}

async function deleteStoragePrefix(bucket, prefix) {
  const [files] = await bucket.getFiles({ prefix });
  await Promise.all(files.map((file) => file.delete({ ignoreNotFound: true })));
}

/**
 * Attach a waiting board to this student. One link works once.
 * Same student can retry if a previous attempt stopped halfway.
 */
async function claimStudentBoardForUser({ db, bucket, uid, email, role, token }) {
  if (!uid) {
    return { ok: false, code: "unauthenticated", message: "Sign in with Google first." };
  }
  if (!isJoinToken(token)) {
    return { ok: false, code: "invalid-argument", message: "This link is not valid." };
  }

  const joinRef = db.collection("board_joins").doc(token);
  const prior = await joinRef.get();
  if (prior.exists) {
    const claimedByUid = prior.data()?.claimedByUid;
    if (claimedByUid === uid) {
      const sourceBoardId = prior.data()?.sourceBoardId;
      if (isPendingBoardId(sourceBoardId)) {
        await db.recursiveDelete(db.doc(`workspace_boards/${sourceBoardId}`));
      }
      return { ok: true, boardId: prior.data()?.boardId || uid };
    }
    return {
      ok: false,
      code: "failed-precondition",
      message: "This link has already been used.",
    };
  }

  const waiting = await db.collection("workspace_boards").where("joinToken", "==", token).limit(1).get();
  if (waiting.empty) {
    return { ok: false, code: "not-found", message: "This link is not valid." };
  }
  const sourceRef = waiting.docs[0].ref;
  const sourceId = sourceRef.id;
  if (!isPendingBoardId(sourceId)) {
    return { ok: false, code: "not-found", message: "This link is not valid." };
  }

  const existingRef = db.doc(`workspace_boards/${uid}`);
  const existing = await existingRef.get();
  const partialClaim = existing.exists && existing.data()?.joinClaimInProgress === true;
  const sourceData = waiting.docs[0].data() || {};
  if (
    role === "student" &&
    existing.exists &&
    !partialClaim &&
    sourceData.joinStatus === "claiming" &&
    sourceData.claimedByUid === uid
  ) {
    await joinRef.set({
      claimedByUid: uid,
      boardId: uid,
      sourceBoardId: sourceId,
      claimedAt: new Date(),
    });
    await db.recursiveDelete(sourceRef);
    return { ok: true, boardId: uid };
  }
  const decision = claimDecision({
    role,
    alreadyHasBoard: existing.exists && !partialClaim,
    joinStatus: sourceData.joinStatus,
    claimedByUid: sourceData.claimedByUid,
    uid,
  });
  if (!decision.ok) return decision;

  try {
    await db.runTransaction(async (tx) => {
      const fresh = await tx.get(sourceRef);
      if (!fresh.exists) {
        throw Object.assign(new Error("This link is not valid."), { claimCode: "not-found" });
      }
      const data = fresh.data() || {};
      const locked = claimDecision({
        role: "student",
        alreadyHasBoard: false,
        joinStatus: data.joinStatus,
        claimedByUid: data.claimedByUid,
        uid,
      });
      if (!locked.ok) {
        throw Object.assign(new Error(locked.message), { claimCode: locked.code });
      }
      tx.update(sourceRef, {
        joinStatus: "claiming",
        claimedByUid: uid,
        claimedAt: new Date(),
      });
    });
  } catch (err) {
    if (err && err.claimCode) {
      return { ok: false, code: err.claimCode, message: err.message };
    }
    throw err;
  }

  let published = false;
  try {
    if (partialClaim) {
      await db.recursiveDelete(existingRef);
    }
    const sourceSnap = await sourceRef.get();
    const source = sourceSnap.data() || {};
    await existingRef.set({
      ...claimedBoardData({ ...source, studentUid: sourceId }, uid, email),
      joinClaimInProgress: true,
    });
    await copyCollection(sourceRef, existingRef, sourceId, uid);
    if (bucket) {
      await copyBoardStorage(bucket, sourceId, uid);
    }
    await existingRef.update({ joinClaimInProgress: false });
    await joinRef.set({
      claimedByUid: uid,
      boardId: uid,
      sourceBoardId: sourceId,
      claimedAt: new Date(),
    });
    published = true;
    await db.recursiveDelete(sourceRef);
    if (bucket) {
      try {
        await deleteStoragePrefix(bucket, `workspace/${sourceId}/`);
        await deleteStoragePrefix(bucket, `workspace-tutor/${sourceId}/`);
      } catch {
        // The student already has the copied files. Leftover copies on the old board are unused.
      }
    }
    return { ok: true, boardId: uid };
  } catch (err) {
    if (published) throw err;
    const sourceStill = await sourceRef.get();
    if (sourceStill.exists) {
      await sourceRef.set(
        { joinStatus: "waiting", claimedByUid: null, claimedAt: null },
        { merge: true },
      );
    }
    const dest = await existingRef.get();
    if (dest.exists && dest.data()?.joinClaimInProgress === true) {
      await db.recursiveDelete(existingRef);
    }
    throw err;
  }
}

module.exports = {
  STORAGE_BUCKET,
  isJoinToken,
  isPendingBoardId,
  rewriteJoinValue,
  claimedBoardData,
  claimDecision,
  claimStudentBoardForUser,
};
