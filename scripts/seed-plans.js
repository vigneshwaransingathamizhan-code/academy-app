const admin = require("firebase-admin");
admin.initializeApp({
  credential: admin.credential.cert(require("./serviceAccountKey.json")),
  databaseURL: "https://YOUR_PROJECT-default-rtdb.firebaseio.com"
});

const plans = {
  "CH-MONTH": { name: "Children Monthly", durationMonths: 1, category: "Children", amount: 700, active: true },
  "AD-MONTH": { name: "Adult Monthly", durationMonths: 1, category: "Adult", amount: 1000, active: true },
  "CH-3M":    { name: "Children 3 Months", durationMonths: 3, category: "Children", amount: 0, active: true },
  "CH-6M":    { name: "Children 6 Months", durationMonths: 6, category: "Children", amount: 0, active: true },
  "CH-12M":   { name: "Children 12 Months", durationMonths: 12, category: "Children", amount: 0, active: true },
  "AD-3M":    { name: "Adult 3 Months", durationMonths: 3, category: "Adult", amount: 0, active: true },
  "AD-6M":    { name: "Adult 6 Months", durationMonths: 6, category: "Adult", amount: 0, active: true },
  "AD-12M":   { name: "Adult 12 Months", durationMonths: 12, category: "Adult", amount: 0, active: true },
  "CH-JOIN":  { name: "Children Joining Fee", durationMonths: 0, category: "Children", amount: 1000, active: true },
  "AD-JOIN":  { name: "Adult Joining Fee", durationMonths: 0, category: "Adult", amount: 1300, active: true }
};

admin.database().ref("plans").set(plans).then(() => {
  console.log("Plans seeded.");
  process.exit(0);
});
