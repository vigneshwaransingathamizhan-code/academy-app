// Run once: node scripts/seed-initial-admin.js admin@academy.com YourPass123 "Admin Name"
const admin = require("firebase-admin");
const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: "https://YOUR_PROJECT-default-rtdb.firebaseio.com"
});

(async () => {
  const email = process.argv[2] || "admin@academy.com";
  const password = process.argv[3] || "ChangeMe12345";
  const name = process.argv[4] || "Admin";

  const user = await admin.auth().createUser({ email, password });
  await admin.database().ref(`staff/${user.uid}`).set({
    username: email, name, role: "Admin",
    canRegister: true, canPay: true, active: true, email, createdAt: Date.now()
  });
  console.log("Admin created:", email, "UID:", user.uid);
  process.exit(0);
})();
