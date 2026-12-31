// Run: node scripts/seed-initial-admin.js admin@academy.com YourPass123 "Admin"
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getDatabase } = require("firebase-admin/database");

const serviceAccount = require("./serviceAccountKey.json");

initializeApp({
  credential: cert(serviceAccount),
  databaseURL: "https://singathamizhansilambamacademy1-default-rtdb.firebaseio.com"
});

(async () => {
  const email = process.argv[2] || "admin@academy.com";
  const password = process.argv[3] || "ChangeMe12345";
  const name = process.argv[4] || "Admin";

  const user = await getAuth().createUser({ email, password });
  await getDatabase().ref(`staff/${user.uid}`).set({
    username: email,
    name,
    role: "Admin",
    canRegister: true,
    canPay: true,
    active: true,
    email,
    createdAt: Date.now()
  });

  console.log("Admin created:", email, "UID:", user.uid);
  process.exit(0);
})().catch(err => {
  console.error("Seed admin failed:", err.message);
  process.exit(1);
});