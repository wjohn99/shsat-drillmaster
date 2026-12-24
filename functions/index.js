/**
 * Email workspace activity:
 *   student posts on their board -> assigned tutor
 *   tutor posts on a student's board -> that student, and parents linked to that student
 *   tutor posts a progress update -> parents linked to that student
 * Student comments, work submissions, and worksheet submissions do not email parents.
 *
 * Setup:
 *   firebase functions:secrets:set MAILGUN_API_KEY
 *   firebase deploy --only functions
 *
 * Optional functions/.env:
 *   MAILGUN_DOMAIN=mg.stepprephub.com
 *   MAILGUN_API_HOST=api.mailgun.net
 *   NOTIFY_FROM=StepPrep Workspace <notifications@mg.stepprephub.com>
 *   APP_URL=https://stepprephub.com
 */

const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { logger } = require("firebase-functions");
const {
  isSendableEmail,
  newTutorProgressUpdates,
  parentLinkMatchesStudent,
  parentNotifyAudience,
  workspaceBoardUrl,
  workspaceNotifyAudience,
} = require("./workspaceNotify");
const { STORAGE_BUCKET, claimStudentBoardForUser } = require("./boardJoin");

initializeApp();
const db = getFirestore();

const mailgunApiKey = defineSecret("MAILGUN_API_KEY");

const triggerOptions = {
  region: "us-central1",
  secrets: [mailgunApiKey],
};

function env(name, fallback) {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : fallback;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clip(value, max) {
  const text = String(value || "").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max).trim()}...`;
}

async function loadBoard(boardId) {
  const snap = await db.doc(`workspace_boards/${boardId}`).get();
  if (!snap.exists) return null;
  const data = snap.data() || {};
  if (data.deletedAt) return null;
  return { id: snap.id, ...data };
}

async function loadCard(boardId, cardId) {
  const snap = await db.doc(`workspace_boards/${boardId}/cards/${cardId}`).get();
  if (!snap.exists) return null;
  const data = snap.data() || {};
  if (data.deletedAt) return null;
  return { id: snap.id, ...data };
}

async function resolveTutorEmail(board) {
  const stored = String(board.assignedTutorEmail || "").trim();
  if (isSendableEmail(stored)) return stored;
  const tutorUid = String(board.assignedTutorUid || board.createdByUid || "").trim();
  if (!tutorUid) return "";
  const userSnap = await db.doc(`users/${tutorUid}`).get();
  if (!userSnap.exists) return "";
  return String(userSnap.data()?.email || "").trim();
}

async function resolveStudentEmail(board) {
  const stored = String(board.studentEmail || "").trim();
  if (isSendableEmail(stored)) return stored;
  const studentUid = String(board.studentUid || "").trim();
  if (!studentUid) return "";
  const userSnap = await db.doc(`users/${studentUid}`).get();
  if (!userSnap.exists) return "";
  return String(userSnap.data()?.email || "").trim();
}

async function actorIsTutor(actorUid) {
  const uid = String(actorUid || "").trim();
  if (!uid) return false;
  const userSnap = await db.doc(`users/${uid}`).get();
  if (!userSnap.exists) return false;
  return userSnap.data()?.role === "tutor";
}

async function resolveLinkedParentEmails(board) {
  const student = String(board?.studentUid || "").trim();
  if (!student) return [];
  const studentEmail = normalizeEmail(board.studentEmail);
  const snap = await db.collection("parent_links").where("studentUid", "==", student).get();
  const emails = [];
  const seen = new Set();
  for (const row of snap.docs) {
    const data = row.data() || {};
    if (!parentLinkMatchesStudent(data, student)) continue;
    const email = String(data.parentEmail || "").trim();
    const key = normalizeEmail(email);
    if (!isSendableEmail(email) || !key || key === studentEmail || seen.has(key)) continue;
    seen.add(key);
    emails.push(email);
  }
  return emails;
}

async function notifyLinkedParents({
  board,
  actorUid,
  actorName,
  actionLabel,
  preview,
  cardId,
}) {
  if (parentNotifyAudience(board, actorUid) !== "linked_parents") return;
  if (!(await actorIsTutor(actorUid))) {
    logger.info("skip parent notify: actor is not a tutor", { boardId: board.id, actorUid });
    return;
  }

  const studentUid = String(board.studentUid || "").trim();
  const recipients = await resolveLinkedParentEmails(board);
  if (recipients.length === 0) {
    logger.info("skip parent notify: no linked parent", { boardId: board.id, studentUid });
    return;
  }

  const studentName = String(board.studentName || "your student").trim() || "your student";
  const senderName = String(actorName || board.assignedTutorName || "Your tutor").trim() || "Your tutor";
  const appUrl = env("APP_URL", "https://stepprephub.com");
  const boardUrl = workspaceBoardUrl(appUrl, board, cardId);
  const previewText = clip(preview, 500);
  const subject = `${senderName} ${actionLabel} on ${clip(studentName, 80)}'s board`;
  const sentence = `${senderName} ${actionLabel} on ${studentName}'s board.`;
  const text = [sentence, previewText ? `Details: ${previewText}` : null, `Open board: ${boardUrl}`]
    .filter(Boolean)
    .join("\n");
  const html = `
    <p><strong>${escapeHtml(senderName)}</strong> ${escapeHtml(actionLabel)} on ${escapeHtml(studentName)}'s board.</p>
    ${previewText ? `<p>${escapeHtml(previewText)}</p>` : ""}
    <p><a href="${escapeHtml(boardUrl)}">Open board</a></p>
  `;

  for (const to of recipients) {
    await sendMailgun({ to, subject, text, html });
    logger.info("parent notified", { boardId: board.id, studentUid, to, subject });
  }
}

async function sendMailgun({ to, subject, text, html }) {
  const apiKey = mailgunApiKey.value();
  const domain = env("MAILGUN_DOMAIN", "mg.stepprephub.com");
  const host = env("MAILGUN_API_HOST", "api.mailgun.net");
  const from = env("NOTIFY_FROM", "StepPrep Workspace <notifications@mg.stepprephub.com>");
  if (!apiKey) {
    throw new Error("MAILGUN_API_KEY is not set.");
  }
  const body = new URLSearchParams({ from, to, subject, text, html });
  const res = await fetch(`https://${host}/v3/${domain}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`api:${apiKey}`).toString("base64")}`,
    },
    body,
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Mailgun ${res.status} (${host}/v3/${domain}): ${detail.slice(0, 400)}`);
  }
}

async function notifyWorkspaceActivity({
  boardId,
  cardId,
  actorUid,
  actorName,
  actionLabel,
  preview,
}) {
  const board = await loadBoard(boardId);
  if (!board) {
    logger.info("skip notify: board missing", { boardId });
    return;
  }

  const audience = workspaceNotifyAudience(board, actorUid);
  if (!audience) {
    logger.info("skip notify: no audience", { boardId, actorUid });
    return;
  }

  if (audience === "board_student") {
    await notifyLinkedParents({
      board,
      actorUid,
      actorName,
      actionLabel,
      preview,
      cardId,
    });
  }

  const to =
    audience === "assigned_tutor"
      ? await resolveTutorEmail(board)
      : await resolveStudentEmail(board);
  if (!isSendableEmail(to)) {
    logger.warn("skip notify: recipient has no email", { boardId, audience });
    return;
  }

  const card = await loadCard(boardId, cardId);
  const cardTitle = String(card?.title || "Untitled card").trim() || "Untitled card";
  const studentName = String(board.studentName || "Student").trim() || "Student";
  const senderName =
    audience === "assigned_tutor"
      ? studentName
      : String(actorName || board.assignedTutorName || "Your tutor").trim() || "Your tutor";
  const intro =
    audience === "assigned_tutor"
      ? `${studentName} ${actionLabel} on their workspace.`
      : `${senderName} ${actionLabel} on your workspace.`;
  const appUrl = env("APP_URL", "https://stepprephub.com");
  const boardUrl = workspaceBoardUrl(appUrl, board, cardId);
  const previewText = clip(preview, 500);
  const subject = `${senderName} ${actionLabel}: ${clip(cardTitle, 80)}`;
  const text = [
    intro,
    `Card: ${cardTitle}`,
    previewText ? `Details: ${previewText}` : null,
    `Open board: ${boardUrl}`,
  ]
    .filter(Boolean)
    .join("\n");
  const html = `
    <p><strong>${escapeHtml(senderName)}</strong> ${escapeHtml(actionLabel)} on ${
      audience === "assigned_tutor" ? "their" : "your"
    } workspace.</p>
    <p>Card: ${escapeHtml(cardTitle)}</p>
    ${previewText ? `<p>${escapeHtml(previewText)}</p>` : ""}
    <p><a href="${escapeHtml(boardUrl)}">Open board</a></p>
  `;

  await sendMailgun({ to, subject, text, html });
  logger.info("workspace notified", { boardId, cardId, audience, to, subject });
}

exports.onStudentCardComment = onDocumentCreated(
  {
    ...triggerOptions,
    document: "workspace_boards/{boardId}/cards/{cardId}/comments/{commentId}",
  },
  async (event) => {
    const data = event.data?.data() || {};
    await notifyWorkspaceActivity({
      boardId: event.params.boardId,
      cardId: event.params.cardId,
      actorUid: data.authorUid,
      actorName: data.authorName,
      actionLabel: "commented",
      preview: data.body,
    });
  },
);

exports.onStudentCardAttachment = onDocumentCreated(
  {
    ...triggerOptions,
    document: "workspace_boards/{boardId}/cards/{cardId}/attachments/{attachmentId}",
  },
  async (event) => {
    const data = event.data?.data() || {};
    const kind = data.kind === "link" ? "added a link" : "uploaded a PDF";
    await notifyWorkspaceActivity({
      boardId: event.params.boardId,
      cardId: event.params.cardId,
      actorUid: data.uploadedByUid,
      actorName: data.uploadedByName,
      actionLabel: kind,
      preview: data.fileName,
    });
  },
);

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

async function grantParentReadAccess(parentUid, studentUid) {
  const [assignmentSnap, sessionSnap] = await Promise.all([
    db.collection("assignments").where("assignedToStudentUid", "==", studentUid).get(),
    db.collection("practice_sessions").where("userId", "==", studentUid).get(),
  ]);
  const refs = [
    ...assignmentSnap.docs,
    ...sessionSnap.docs.filter((row) => {
      const sessionType = row.data().sessionType;
      return sessionType === "assignment" || sessionType === "diagnostic";
    }),
  ].map((row) => row.ref);

  for (let index = 0; index < refs.length; index += 400) {
    const batch = db.batch();
    for (const ref of refs.slice(index, index + 400)) {
      batch.update(ref, { readerUids: FieldValue.arrayUnion(parentUid) });
    }
    await batch.commit();
  }
}

exports.linkParentAccount = onCall({ region: "us-central1" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in with Google first.");
  }

  const studentEmail = normalizeEmail(request.data?.studentEmail);
  const parentEmail = normalizeEmail(request.auth.token.email);
  const parentUid = request.auth.uid;
  if (!parentEmail) {
    throw new HttpsError("failed-precondition", "Your Google account must have an email address.");
  }
  if (!studentEmail || !studentEmail.includes("@")) {
    throw new HttpsError("invalid-argument", "Enter the student's email.");
  }
  if (studentEmail === parentEmail) {
    throw new HttpsError(
      "failed-precondition",
      "This Google account matches the student email. Use the parent's own Google account.",
    );
  }

  const [whitelistSnap, parentSnap, linkSnap, studentsSnap, ownBoardSnap] = await Promise.all([
    db.doc(`tutor_whitelist/${parentEmail}`).get(),
    db.doc(`users/${parentUid}`).get(),
    db.doc(`parent_links/${parentUid}`).get(),
    db.collection("users").where("role", "==", "student").get(),
    db.doc(`workspace_boards/${parentUid}`).get(),
  ]);

  if (whitelistSnap.exists) {
    throw new HttpsError("failed-precondition", "This Google account is a tutor.");
  }

  const existingRole = parentSnap.exists ? parentSnap.data().role : null;
  if (existingRole === "student" && ownBoardSnap.exists) {
    throw new HttpsError(
      "failed-precondition",
      "This Google account is a student. Sign in as a student, or use the parent's own Google account.",
    );
  }
  if (existingRole === "tutor") {
    throw new HttpsError("failed-precondition", "This Google account is a tutor.");
  }
  if (existingRole === "demo") {
    throw new HttpsError("failed-precondition", "This Google account is a demo account.");
  }

  const studentDoc = studentsSnap.docs.find(
    (row) => normalizeEmail(row.data().email) === studentEmail,
  );
  if (!studentDoc) {
    throw new HttpsError(
      "failed-precondition",
      "The email you entered is not a valid student account. No parent account was created.",
    );
  }

  const existingLink = linkSnap.exists ? linkSnap.data() : null;
  if (
    existingLink
    && existingLink.status === "approved"
    && existingLink.studentUid
    && existingLink.studentUid !== studentDoc.id
  ) {
    throw new HttpsError("failed-precondition", "This parent account is already linked to another student.");
  }

  const student = studentDoc.data();
  const studentName = student.displayName || student.email || "Student";
  const now = FieldValue.serverTimestamp();

  await db.doc(`users/${parentUid}`).set(
    {
      uid: parentUid,
      email: request.auth.token.email,
      displayName: request.auth.token.name || parentSnap.data()?.displayName || "",
      photoURL: request.auth.token.picture || parentSnap.data()?.photoURL || null,
      role: "parent",
      lastActiveAt: now,
      ...(parentSnap.exists ? {} : { createdAt: now }),
    },
    { merge: true },
  );
  await db.doc(`parent_links/${parentUid}`).set(
    {
      parentUid,
      parentEmail,
      studentEmail,
      studentUid: studentDoc.id,
      studentName,
      status: "approved",
      updatedAt: now,
      ...(linkSnap.exists ? {} : { createdAt: now }),
    },
    { merge: true },
  );
  await db.doc(`student_parent_readers/${studentDoc.id}`).set(
    {
      studentUid: studentDoc.id,
      parentUids: FieldValue.arrayUnion(parentUid),
      updatedAt: now,
    },
    { merge: true },
  );
  try {
    await grantParentReadAccess(parentUid, studentDoc.id);
  } catch (err) {
    logger.error("Parent linked, but assignment access could not be granted", {
      parentUid,
      studentUid: studentDoc.id,
      err,
    });
  }

  return { studentUid: studentDoc.id, studentName };
});

exports.onStudentAttachmentSubmission = onDocumentCreated(
  {
    ...triggerOptions,
    document:
      "workspace_boards/{boardId}/cards/{cardId}/attachments/{attachmentId}/submissions/{submissionId}",
  },
  async (event) => {
    const data = event.data?.data() || {};
    await notifyWorkspaceActivity({
      boardId: event.params.boardId,
      cardId: event.params.cardId,
      actorUid: data.submittedByUid,
      actorName: data.submittedByName,
      actionLabel: "submitted completed work",
      preview: data.notes || data.submissionUrl,
    });
  },
);

exports.onTutorProgressUpdate = onDocumentUpdated(
  {
    ...triggerOptions,
    document: "workspace_boards/{boardId}",
  },
  async (event) => {
    const before = event.data?.before?.data() || {};
    const after = event.data?.after?.data() || {};
    if (after.deletedAt) return;
    const board = { id: event.params.boardId, ...after };
    const added = newTutorProgressUpdates(before.roadmap, after.roadmap, board);
    for (const update of added) {
      const preview = update.next ? `${update.changed}\nNext: ${update.next}` : update.changed;
      await notifyLinkedParents({
        board,
        actorUid: update.createdByUid,
        actorName: update.createdByName,
        actionLabel: "posted a progress update",
        preview,
        cardId: update.cardId,
      });
    }
  },
);

exports.claimStudentBoard = onCall({ region: "us-central1" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in with Google first.");
  }
  const userSnap = await db.doc(`users/${request.auth.uid}`).get();
  const role = userSnap.exists ? userSnap.data()?.role : null;
  let bucket = null;
  try {
    bucket = getStorage().bucket(process.env.STORAGE_BUCKET || STORAGE_BUCKET);
  } catch (err) {
    logger.warn("Student join could not open the storage bucket", err);
  }
  let result;
  try {
    result = await claimStudentBoardForUser({
      db,
      bucket,
      uid: request.auth.uid,
      email: request.auth.token.email || "",
      role,
      token: request.data?.token,
    });
  } catch (err) {
    logger.error("Student board join failed", err);
    throw new HttpsError("internal", "Could not open your board. Try again.");
  }
  if (!result.ok) {
    throw new HttpsError(result.code, result.message);
  }
  return { boardId: result.boardId };
});
