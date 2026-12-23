// Export CSVs from Google Sheets into scripts/csv/ (students.csv, payments.csv, plans.csv)
// Run: node scripts/migrate.js
const admin = require("firebase-admin");
const fs = require("fs");
const { parse } = require("csv-parse/sync");

admin.initializeApp({
  credential: admin.credential.cert(require("./serviceAccountKey.json")),
  databaseURL: "https://YOUR_PROJECT-default-rtdb.firebaseio.com"
});
const db = admin.database();

async function migrateStudents() {
  const rows = parse(fs.readFileSync("scripts/csv/students.csv"), { columns: true, skip_empty_lines: true });
  const updates = {};
  for (const r of rows) {
    const regNo = r["Registration Number"] || r["Reg No"];
    if (!regNo) continue;
    updates[regNo] = {
      serialNumber: r["Serial Number"] || "",
      name: r["Student Name"] || "",
      category: r["Category"] || "Children",
      batch: r["Batch"] || "",
      mobile: r["Phone Number"] || r["Mobile Number"] || "",
      whatsapp: r["WhatsApp Number"] || r["Phone Number"] || "",
      additionalPhones: r["Additional Phone Numbers"] || "",
      dob: r["Date of Birth"] || "",
      gender: r["Gender"] || "",
      joiningDate: r["Date of Joining"] || r["Joining Date"] || "",
      remarks: r["Remarks"] || "",
      currentExpiry: r["Current Expiry"] || "",
      membershipStatus: r["Membership Status"] || "Not Started",
      createdAt: Date.now()
    };
  }
  await db.ref("students").set(updates);
  console.log("Students migrated:", Object.keys(updates).length);
}

async function migratePayments() {
  const rows = parse(fs.readFileSync("scripts/csv/payments.csv"), { columns: true, skip_empty_lines: true });
  const updates = {};
  for (const r of rows) {
    const txnId = r["Transaction ID"];
    if (!txnId) continue;
    updates[txnId] = {
      receiptNo: r["Receipt No"] || "",
      paymentDate: r["Payment Date"] || "",
      regNo: r["Reg No"] || "",
      studentName: r["Student Name"] || "",
      planId: r["Plan ID"] || "",
      durationMonths: Number(r["Duration Months"] || 0),
      amount: Number(r["Amount"] || 0),
      paymentMode: r["Payment Mode"] || "",
      receivedBy: r["Received By"] || "",
      membershipStart: r["Membership Start"] || "",
      membershipEnd: r["Membership End"] || "",
      notes: r["Notes"] || "",
      transactionStatus: r["Transaction Status"] || "ACTIVE",
      createdAt: Date.now()
    };
  }
  await db.ref("payments").set(updates);
  console.log("Payments migrated:", Object.keys(updates).length);
}

(async () => {
  await migrateStudents();
  await migratePayments();
  console.log("Migration complete.");
  process.exit(0);
})();
