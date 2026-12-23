import { db } from "./firebase-config.js";
import {
  ref, get, set, update, push, onValue, remove
} from "https://www.gstatic.com/firebasejs/10.7.0/firebase-database.js";

/* ---------- STAFF ---------- */
export async function getStaffProfile(uid) {
  return (await get(ref(db, `staff/${uid}`))).val();
}
export async function listStaff() {
  const data = (await get(ref(db, "staff"))).val() || {};
  return Object.entries(data).map(([uid, s]) => ({ uid, ...s }));
}

/* ---------- STUDENTS ---------- */
export function listenStudents(cb) {
  onValue(ref(db, "students"), snap => {
    const data = snap.val() || {};
    const list = Object.entries(data).map(([regNo, s]) => ({ regNo, ...s }));
    list.sort((a, b) => String(a.serialNumber || "").localeCompare(String(b.serialNumber || "")));
    cb(list);
  });
}
export async function getStudentsOnce() {
  const data = (await get(ref(db, "students"))).val() || {};
  return Object.entries(data).map(([regNo, s]) => ({ regNo, ...s }));
}
export async function addStudent(regNo, data) {
  await set(ref(db, `students/${regNo}`), {
    serialNumber: data.serialNumber || "",
    name: data.name,
    category: data.category,
    batch: data.batch || "",
    mobile: data.mobile,
    whatsapp: data.whatsapp || data.mobile,
    additionalPhones: data.additionalPhones || "",
    dob: data.dob || "",
    gender: data.gender || "",
    joiningDate: data.joiningDate || "",
    remarks: data.remarks || "",
    currentExpiry: "",
    membershipStatus: "Not Started",
    createdAt: Date.now()
  });
}
export async function updateStudent(oldRegNo, newRegNo, data) {
  if (oldRegNo !== newRegNo) {
    const existing = (await get(ref(db, `students/${oldRegNo}`))).val();
    if (!existing) throw new Error("Student not found.");
    await set(ref(db, `students/${newRegNo}`), { ...existing, ...data, updatedAt: Date.now() });
    await remove(ref(db, `students/${oldRegNo}`));
    const payments = (await get(ref(db, "payments"))).val() || {};
    const updates = {};
    Object.entries(payments).forEach(([txnId, p]) => {
      if (p.regNo === oldRegNo) updates[`${txnId}/regNo`] = newRegNo;
    });
    if (Object.keys(updates).length) await update(ref(db, "payments"), updates);
  } else {
    await update(ref(db, `students/${newRegNo}`), { ...data, updatedAt: Date.now() });
  }
}

/* ---------- PAYMENTS ---------- */
export function listenPayments(cb) {
  onValue(ref(db, "payments"), snap => {
    const data = snap.val() || {};
    const list = Object.entries(data)
      .map(([txnId, p]) => ({ txnId, ...p }))
      .sort((a, b) => (b.paymentDate || "").localeCompare(a.paymentDate || ""));
    cb(list);
  });
}
export async function getPaymentsOnce() {
  const data = (await get(ref(db, "payments"))).val() || {};
  return Object.entries(data).map(([txnId, p]) => ({ txnId, ...p }));
}
export async function addPayment(data) {
  const txnId = "TXN-" + crypto.randomUUID();
  const receiptNo = generateReceiptNo();
  await set(ref(db, `payments/${txnId}`), {
    receiptNo,
    paymentDate: data.paymentDate,
    regNo: data.regNo,
    studentName: data.studentName,
    planId: data.planId,
    planName: data.planName,
    durationMonths: data.durationMonths,
    amount: data.amount,
    paymentMode: data.paymentMode,
    receivedBy: data.receivedBy,
    membershipStart: data.membershipStart || "",
    membershipEnd: data.membershipEnd || "",
    notes: data.notes || "",
    transactionStatus: "ACTIVE",
    createdAt: Date.now()
  });
  return { txnId, receiptNo };
}
export async function updatePayment(txnId, changes, reason, byUser) {
  const before = (await get(ref(db, `payments/${txnId}`))).val();
  await update(ref(db, `payments/${txnId}`), {
    paymentDate: changes.paymentDate,
    amount: changes.amount,
    paymentMode: changes.paymentMode,
    notes: changes.notes,
    lastEditedAt: Date.now(),
    lastEditedBy: byUser,
    editReason: reason
  });
  await push(ref(db, "payment_audit"), {
    transactionId: txnId, receiptNo: before.receiptNo,
    action: "EDIT", changedBy: byUser, changedAt: Date.now(),
    reason,
    beforeValues: { paymentDate: before.paymentDate, amount: before.amount, paymentMode: before.paymentMode, notes: before.notes },
    afterValues: changes
  });
}
export async function voidPayment(txnId, reason, byUser) {
  const before = (await get(ref(db, `payments/${txnId}`))).val();
  await update(ref(db, `payments/${txnId}`), {
    transactionStatus: "VOID",
    voidAt: Date.now(), voidBy: byUser, voidReason: reason
  });
  await push(ref(db, "payment_audit"), {
    transactionId: txnId, receiptNo: before.receiptNo,
    action: "VOID", changedBy: byUser, changedAt: Date.now(),
    reason,
    beforeValues: { paymentDate: before.paymentDate, amount: before.amount, status: "ACTIVE" },
    afterValues: { status: "VOID" }
  });
}
function generateReceiptNo() {
  const n = new Date(), p = x => String(x).padStart(2, "0");
  const stamp = `${n.getFullYear()}${p(n.getMonth()+1)}${p(n.getDate())}-${p(n.getHours())}${p(n.getMinutes())}${p(n.getSeconds())}`;
  return `SSA-${stamp}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

/* ---------- PLANS ---------- */
export async function getPlansOnce() {
  const data = (await get(ref(db, "plans"))).val() || {};
  return Object.entries(data).map(([planId, p]) => ({ planId, ...p })).filter(p => p.active !== false);
}

/* ---------- COVERAGE + MONTH HELPERS ---------- */
export function monthIndex(d) { return d.getFullYear() * 12 + d.getMonth(); }
export function monthStartFromIndex(n) { return new Date(Math.floor(n/12), ((n%12)+12)%12, 1, 12, 0, 0); }
export function monthEndFromIndex(n) { return new Date(Math.floor(n/12), ((n%12)+12)%12 + 1, 0, 12, 0, 0); }
export function isoDate(d) {
  if (!d) return "";
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}
export function computeCoverage(paymentDate, durationMonths, existingPayments, regNo, legacyExpiry) {
  if (!durationMonths || durationMonths <= 0) return { start: "", end: "" };
  const payMonth = monthIndex(new Date(paymentDate + "T12:00:00"));
  let latestCovered = null;
  existingPayments.forEach(p => {
    if (p.regNo !== regNo || p.transactionStatus === "VOID") return;
    const months = Number(p.durationMonths || 0);
    if (months <= 0) return;
    const start = p.membershipStart ? new Date(p.membershipStart + "T12:00:00") : null;
    const end = p.membershipEnd ? new Date(p.membershipEnd + "T12:00:00") : null;
    let m = null;
    if (start) m = monthIndex(start) + months - 1;
    else if (end) m = monthIndex(end);
    if (m !== null) latestCovered = latestCovered === null ? m : Math.max(latestCovered, m);
  });
  if (legacyExpiry) {
    const d = new Date(legacyExpiry + "T12:00:00");
    if (!isNaN(d)) latestCovered = latestCovered === null ? monthIndex(d) : Math.max(latestCovered, monthIndex(d));
  }
  const startMonth = latestCovered !== null && latestCovered >= payMonth ? latestCovered + 1 : payMonth;
  return {
    start: isoDate(monthStartFromIndex(startMonth)),
    end: isoDate(monthEndFromIndex(startMonth + durationMonths - 1))
  };
}

export function computeAnnualTracker(students, payments, year) {
  const paidByReg = {};

  // 1. Calculate covered months from active payments.
  Object.values(payments || {}).forEach(p => {
    if (String(p.transactionStatus || "ACTIVE").toUpperCase() === "VOID") return;

    const reg = String(p.regNo || "").trim();
    const duration = Number(p.durationMonths || 0);

    if (!reg || duration <= 0) return;

    // Membership start is preferred.
    // Payment date is used only when membershipStart is unavailable.
    const dateStr = p.membershipStart || p.paymentDate;
    if (!dateStr) return;

    const start = new Date(dateStr + "T12:00:00");
    if (isNaN(start.getTime())) return;

    const startIndex = monthIndex(start);

    if (!paidByReg[reg]) {
      paidByReg[reg] = new Set();
    }

    for (let i = 0; i < duration; i++) {
      const current = monthStartFromIndex(startIndex + i);

      if (current.getFullYear() === Number(year)) {
        paidByReg[reg].add(current.getMonth());
      }
    }
  });

  // 2. Calculate collection based on actual payment dates.
  const monthTotals = Array(12).fill(0);

  Object.values(payments || {}).forEach(p => {
    if (String(p.transactionStatus || "ACTIVE").toUpperCase() === "VOID") return;
    if (!p.paymentDate) return;

    const paymentDate = new Date(p.paymentDate + "T12:00:00");

    if (
      !isNaN(paymentDate.getTime()) &&
      paymentDate.getFullYear() === Number(year)
    ) {
      monthTotals[paymentDate.getMonth()] += Number(p.amount || 0);
    }
  });

  // 3. Build student rows.
  const rows = (students || []).map(s => {
    const reg = String(s.regNo || "").trim();
    const paidSet = paidByReg[reg] || new Set();

    const months = Array.from(
      { length: 12 },
      (_, i) => paidSet.has(i)
    );

    return {
      ...s,
      regNo: reg,
      months,
      paidCount: months.filter(Boolean).length
    };
  });

  return {
    year: Number(year),
    rows,
    monthTotals,
    totalCollection: monthTotals.reduce((total, amount) => total + amount, 0),
    monthNames: [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ]
  };
}
/* ---------- BATCH / STUDENT HELPERS ---------- */
export function sortStudentsByRegNo(list) {
  return [...list].sort((a, b) =>
    String(a.regNo ?? "").localeCompare(String(b.regNo ?? ""), undefined, { numeric: true, sensitivity: "base" })
  );
}

export async function deleteStudent(regNo) {
  await remove(ref(db, `students/${regNo}`));
}

export async function bulkAddStudents(rows) {
  const updates = {};
  rows.forEach(r => {
    const regNo = String(r.regNo || "").trim();
    if (!regNo) return;
    updates[regNo] = {
      serialNumber: "", // dynamic in UI
      name: r.name,
      category: r.category || "Children",
      batch: r.batch || "",
      mobile: r.mobile || "",
      whatsapp: r.whatsapp || r.mobile || "",
      additionalPhones: r.additionalPhones || "",
      dob: r.dob || "",
      gender: r.gender || "",
      joiningDate: r.joiningDate || "",
      remarks: r.remarks || "",
      currentExpiry: "",
      membershipStatus: "Not Started",
      createdAt: Date.now()
    };
  });
  if (Object.keys(updates).length) await update(ref(db, "students"), updates);
  return Object.keys(updates).length;
}

/* ---------- ATTENDANCE SESSIONS ---------- */
export function listenAttendanceSessions(cb) {
  onValue(ref(db, "attendance_sessions"), snap => {
    const data = snap.val() || {};
    const list = Object.entries(data)
      .map(([id, s]) => ({ sessionId: id, ...s }))
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    cb(list);
  });
}

export async function createAttendanceSession({ date, time, batch, loadedByName }) {
  const sessionId = "SES-" + crypto.randomUUID();
  await set(ref(db, `attendance_sessions/${sessionId}`), {
    date, time, batch,
    loadedByName,
    loadedAt: Date.now(),
    markedByName: "",
    markedAt: 0,
    status: "Pending"
  });
  return sessionId;
}

export async function deleteAttendanceSession(sessionId) {
  await remove(ref(db, `attendance_sessions/${sessionId}`));
  // Cascade delete records
  const snap = await get(ref(db, "attendance_records"));
  const data = snap.val() || {};
  const updates = {};
  Object.entries(data).forEach(([recordId, r]) => {
    if (r.sessionId === sessionId) updates[recordId] = null;
  });
  if (Object.keys(updates).length) await update(ref(db, "attendance_records"), updates);
}

/* ---------- ATTENDANCE RECORDS ---------- */
export function listenAttendanceRecords(cb) {
  onValue(ref(db, "attendance_records"), snap => {
    const data = snap.val() || {};
    cb(Object.entries(data).map(([id, r]) => ({ recordId: id, ...r })));
  });
}

export async function saveAttendance(session, records, markedByName) {
  const updates = {};
  records.forEach(r => {
    updates[`${r.recordId}`] = {
      sessionId: session.sessionId,
      date: session.date,
      time: session.time,
      batch: session.batch,
      regNo: r.regNo,
      studentName: r.studentName,
      status: r.status
    };
  });
  await update(ref(db, "attendance_records"), updates);
  await update(ref(db, `attendance_sessions/${session.sessionId}`), {
    markedByName,
    markedAt: Date.now(),
    status: "Completed"
  });
}
