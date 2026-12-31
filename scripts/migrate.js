const { initializeApp, cert } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");
initializeApp({
  credential: cert(require("./serviceAccountKey.json")),
  databaseURL: "https://singathamizhansilambamacademy1-default-rtdb.firebaseio.com"
});
const db = getDatabase();