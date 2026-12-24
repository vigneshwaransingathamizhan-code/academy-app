// Run: node scripts/add-staff.js admin1@academy.com Password123 "DIVAKAR K" Admin true true
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getDatabase } = require("firebase-admin/database");

initializeApp({
  credential: cert(require("./serviceAccountKey.json")),
  databaseURL: "https://singathamizhansilambamacademy1-default-rtdb.firebaseio.com"
});

(async () => {
  const [email, password, name, role, canRegister, canPay] = process.argv.slice(2);
  if (!email || !password || !name) {
    console.log("Usage: node scripts/add-staff.js email password name role canRegister canPay");
    process.exit(1);
  }
  const user = await getAuth().createUser({ email, password });
  await getDatabase().ref(`staff/${user.uid}`).set({
    username: email,
    name,
    role: role || "Coach",
    canRegister: canRegister !== "false",
    canPay: canPay !== "false",
    active: true,
    email,
    createdAt: Date.now()
  });
  console.log("Staff created:", email, "UID:", user.uid);
  process.exit(0);
})().catch(err => { console.error(err.message); process.exit(1); });
