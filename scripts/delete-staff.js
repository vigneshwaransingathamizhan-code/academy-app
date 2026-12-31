const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getDatabase } = require("firebase-admin/database");

const email = String(process.argv[2] || "").trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run staff:delete -- staff@example.com");
  process.exit(1);
}

initializeApp({
  credential: cert(require("./serviceAccountKey.json")),
  databaseURL: "https://singathamizhansilambamacademy1-default-rtdb.firebaseio.com"
});

async function deleteStaffAccount() {
  const auth = getAuth();
  const db = getDatabase();
  let uid;

  try {
    uid = (await auth.getUserByEmail(email)).uid;
  } catch (err) {
    if (err.code !== "auth/user-not-found") throw err;
  }

  if (uid) {
    await auth.deleteUser(uid);
    await db.ref(`staff/${uid}`).remove();
    console.log(`Deleted staff account ${email}.`);
    return;
  }

  const snapshot = await db.ref("staff").get();
  const staff = snapshot.val() || {};
  const matchingUid = Object.keys(staff).find(uid =>
    String(staff[uid].email || staff[uid].username || "").trim().toLowerCase() === email
  );
  if (!matchingUid) throw new Error(`No Auth account or staff profile found for ${email}.`);

  await db.ref(`staff/${matchingUid}`).remove();
  console.log(`Removed the remaining staff profile for ${email}.`);
}

deleteStaffAccount().catch(err => {
  console.error("Staff deletion failed:", err.message);
  process.exitCode = 1;
});
