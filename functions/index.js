const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getDatabase } = require("firebase-admin/database");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");

initializeApp({
  databaseURL: "https://singathamizhansilambamacademy1-default-rtdb.firebaseio.com"
});

exports.deleteStaffAccount = onCall(async request => {
  const callerUid = request.auth?.uid;
  if (!callerUid) throw new HttpsError("unauthenticated", "Sign in as an administrator first.");

  const db = getDatabase();
  const callerSnapshot = await db.ref(`staff/${callerUid}`).get();
  const caller = callerSnapshot.val();
  if (!caller || caller.active === false || caller.role !== "Admin") {
    throw new HttpsError("permission-denied", "Only an active administrator can delete staff accounts.");
  }

  const targetUid = String(request.data?.uid || "").trim();
  if (!targetUid || targetUid.length > 128 || /[.#$\[\]/]/.test(targetUid)) {
    throw new HttpsError("invalid-argument", "Choose a valid staff account.");
  }
  if (targetUid === callerUid) {
    throw new HttpsError("failed-precondition", "You cannot delete the account you are currently using.");
  }

  const staffRef = db.ref(`staff/${targetUid}`);
  const targetSnapshot = await staffRef.get();
  const target = targetSnapshot.val();
  if (!target) throw new HttpsError("not-found", "This staff profile no longer exists.");

  if (target.role === "Admin" && target.active !== false) {
    const staffSnapshot = await db.ref("staff").get();
    const otherActiveAdmins = Object.entries(staffSnapshot.val() || {}).filter(([uid, profile]) =>
      uid !== targetUid && profile.role === "Admin" && profile.active !== false
    );
    if (!otherActiveAdmins.length) {
      throw new HttpsError("failed-precondition", "The last active administrator account cannot be deleted.");
    }
  }

  const auth = getAuth();
  try {
    await auth.deleteUser(targetUid);
  } catch (error) {
    // Allow retrying a delete when the Auth user was removed but its profile cleanup failed.
    if (error.code !== "auth/user-not-found") {
      logger.error("Staff Auth account deletion failed", {
        targetUid,
        code: error.code || "unknown",
        message: error.message || "No error message"
      });
      throw new HttpsError(
        "internal",
        "Firebase could not remove the sign-in account. Check the function's Firebase Authentication Admin permission."
      );
    }
  }
  try {
    await staffRef.remove();
  } catch (error) {
    logger.error("Staff profile cleanup failed after Auth account deletion", {
      targetUid,
      code: error.code || "unknown",
      message: error.message || "No error message"
    });
    throw new HttpsError(
      "internal",
      "The sign-in account was removed, but its staff profile could not be cleaned up. Retry this action."
    );
  }

  return { deleted: true, email: target.email || target.username || "" };
});
