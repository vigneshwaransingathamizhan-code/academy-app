import { db } from "./firebase-config.js";
import {
  ref, get, set, update, push, onValue, remove, runTransaction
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
export async function addStudent(regNo, data, actor = {}) {
  const key = validateStudentKey(regNo);
  const student = {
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
  };
  const result = await runTransaction(ref(db, `students/${key}`), current => current === null ? student : undefined);
  if (!result.committed) throw new Error("Registration number already exists.");
  try {
    await writeStudentAudit(key, "ADD", null, student, actor);
    return { auditSaved: true };
  } catch (error) {
    return { auditSaved: false, auditError: error.message };
  }
}
export async function updateStudent(oldRegNo, newRegNo, data, actor = {}) {
  const newKey = validateStudentKey(newRegNo);
  if (oldRegNo !== newRegNo) {
    const existing = (await get(ref(db, `students/${oldRegNo}`))).val();
    if (!existing) throw new Error("Student not found.");
    const after = { ...existing, ...data, regNo: newKey, updatedAt: Date.now() };
    const result = await runTransaction(ref(db, `students/${newKey}`), current => current === null ? after : undefined);
    if (!result.committed) throw new Error("Registration number already exists.");
    try {
      const payments = (await get(ref(db, "payments"))).val() || {};
      const auditId = push(ref(db, `student_audit/${newKey}`)).key;
      const audit = createStudentAudit("EDIT", newKey, existing, after, actor, { previousRegNo: oldRegNo });
      const updates = {
        [`students/${oldRegNo}`]: null,
        [`student_audit/${oldRegNo}/${auditId}`]: audit,
        [`student_audit/${newKey}/${auditId}`]: audit
      };
      Object.entries(payments).forEach(([txnId, p]) => {
        if (p.regNo === oldRegNo) updates[`payments/${txnId}/regNo`] = newKey;
      });
      await update(ref(db), updates);
    } catch (err) {
      await remove(ref(db, `students/${newKey}`));
      throw err;
    }
  } else {
    const studentRef = ref(db, `students/${newKey}`);
    const snapshot = await get(studentRef);
    const before = snapshot.val();
    if (!before) throw new Error("Student not found.");
    const after = { ...before, ...data, regNo: newKey, updatedAt: Date.now() };
    const auditRef = push(ref(db, `student_audit/${newKey}`));
    await update(ref(db), {
      [`students/${newKey}`]: after,
      [`student_audit/${newKey}/${auditRef.key}`]: createStudentAudit("EDIT", newKey, before, after, actor)
    });
  }
}

function createStudentAudit(action, regNo, beforeValues, afterValues, actor = {}, extra = {}) {
  return {
    action,
    regNo,
    actorUid: String(actor.uid || ""),
    actorName: String(actor.name || "Staff"),
    changedAt: Date.now(),
    beforeValues: beforeValues || null,
    afterValues: afterValues || null,
    ...extra
  };
}

async function writeStudentAudit(regNo, action, beforeValues, afterValues, actor) {
  const auditRef = push(ref(db, `student_audit/${regNo}`));
  await set(auditRef, createStudentAudit(action, regNo, beforeValues, afterValues, actor));
}

export async function getStudentAudit(regNo) {
  const key = validateStudentKey(regNo);
  const data = (await get(ref(db, `student_audit/${key}`))).val() || {};
  return Object.entries(data)
    .map(([auditId, item]) => ({ auditId, ...item }))
    .sort((a, b) => Number(b.changedAt || 0) - Number(a.changedAt || 0));
}

export async function getAllStudentAudit() {
  const data = (await get(ref(db, "student_audit"))).val() || {};
  const unique = new Map();
  Object.entries(data).forEach(([regNo, records]) => {
    Object.entries(records || {}).forEach(([auditId, item]) => {
      if (!unique.has(auditId)) unique.set(auditId, { auditId, regNo, ...item });
    });
  });
  return [...unique.values()].sort((a, b) => Number(b.changedAt || 0) - Number(a.changedAt || 0));
}

function validateStudentKey(regNo) {
  const key = String(regNo || "").trim();
  if (!key) throw new Error("Registration number is required.");
  if (/[.#$\[\]\/\u0000-\u001F\u007F]/.test(key)) {
    throw new Error("Registration number contains characters Firebase does not allow.");
  }
  return key;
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
  return (await getAllPlansOnce()).filter(p => p.active !== false);
}
export async function getAllPlansOnce() {
  const data = (await get(ref(db, "plans"))).val() || {};
  return Object.entries(data).map(([planId, p]) => ({ planId, ...p }));
}

export function isPaymentActive(payment) {
  return String(payment?.transactionStatus || "ACTIVE").toUpperCase() !== "VOID";
}

export function getMembershipSummary(student, payments, today = isoDate(new Date())) {
  const regNo = String(student?.regNo || "").trim();
  const history = (payments || []).filter(p => String(p.regNo || "").trim() === regNo);
  const membershipHistory = history.filter(p =>
    Number(p.durationMonths || 0) > 0 || p.membershipStart || p.membershipEnd
  );
  const activeMembershipHistory = membershipHistory.filter(isPaymentActive);
  const ends = activeMembershipHistory
    .map(payment => {
      if (payment.membershipEnd && /^\d{4}-\d{2}-\d{2}$/.test(payment.membershipEnd)) {
        return payment.membershipEnd;
      }
      const duration = Number(payment.durationMonths || 0);
      const startValue = payment.membershipStart || payment.paymentDate;
      if (duration <= 0 || !startValue) return "";
      const start = new Date(`${startValue}T12:00:00`);
      if (isNaN(start.getTime())) return "";
      return isoDate(monthEndFromIndex(monthIndex(start) + duration - 1));
    })
    .filter(Boolean);
  const expiry = membershipHistory.length
    ? (ends.sort().at(-1) || "")
    : (student?.currentExpiry || "");
  const status = expiry
    ? (expiry >= today ? "Active" : "Expired")
    : (activeMembershipHistory.length ? "Expired" : (membershipHistory.length ? "Not Started" : (student?.membershipStatus || "Not Started")));
  return { expiry, status };
}

export function getMembershipSummaries(students, payments, today = isoDate(new Date())) {
  const paymentsByRegNo = new Map();
  for (const payment of payments || []) {
    const regNo = String(payment.regNo || "").trim();
    if (!paymentsByRegNo.has(regNo)) paymentsByRegNo.set(regNo, []);
    paymentsByRegNo.get(regNo).push(payment);
  }
  const summaries = new Map();
  for (const student of students || []) {
    const regNo = String(student.regNo || "").trim();
    summaries.set(regNo, getMembershipSummary(student, paymentsByRegNo.get(regNo) || [], today));
  }
  return summaries;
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
    if (p.regNo !== regNo || !isPaymentActive(p)) return;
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
    if (!isPaymentActive(p)) return;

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
    if (!isPaymentActive(p)) return;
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

export async function deleteStudent(regNo, actor = {}) {
  const key = validateStudentKey(regNo);
  const studentRef = ref(db, `students/${key}`);
  const snapshot = await get(studentRef);
  const before = snapshot.val();
  if (!before) throw new Error("Student not found.");
  const auditRef = push(ref(db, `student_audit/${key}`));
  await update(ref(db), {
    [`students/${key}`]: null,
    [`student_audit/${key}/${auditRef.key}`]: createStudentAudit("DELETE", key, before, null, actor)
  });
}

export async function bulkAddStudents(rows, actor = {}) {
  const updates = {};
  rows.forEach(r => {
    const regNo = String(r.regNo || "").trim();
    if (!regNo) return;
    validateStudentKey(regNo);
    if (Object.hasOwn(updates, regNo)) throw new Error(`Duplicate registration number in upload: ${regNo}`);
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
  if (Object.keys(updates).length) {
    const result = await runTransaction(ref(db, "students"), current => {
      const existing = current || {};
      if (Object.keys(updates).some(regNo => Object.hasOwn(existing, regNo))) return undefined;
      return { ...existing, ...updates };
    });
    if (!result.committed) throw new Error("One or more registration numbers already exist. Refresh the student list and upload again.");
    const auditUpdates = {};
    for (const [regNo, student] of Object.entries(updates)) {
      const auditId = push(ref(db, `student_audit/${regNo}`)).key;
      auditUpdates[`student_audit/${regNo}/${auditId}`] = createStudentAudit("ADD", regNo, null, student, actor);
    }
    try {
      await update(ref(db), auditUpdates);
      return { count: Object.keys(updates).length, auditSaved: true };
    } catch (error) {
      return { count: Object.keys(updates).length, auditSaved: false, auditError: error.message };
    }
  }
  return { count: 0, auditSaved: true };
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
  const updates = { [`attendance_sessions/${sessionId}`]: null };
  const snap = await get(ref(db, "attendance_records"));
  const data = snap.val() || {};
  Object.entries(data).forEach(([recordId, r]) => {
    if (r.sessionId === sessionId) updates[`attendance_records/${recordId}`] = null;
  });
  await update(ref(db), updates);
}

/* ---------- ATTENDANCE RECORDS ---------- */
export function listenAttendanceRecords(cb) {
  onValue(ref(db, "attendance_records"), snap => {
    const data = snap.val() || {};
    cb(Object.entries(data).map(([id, r]) => ({ recordId: id, ...r })));
  });
}

/* Save first-time attendance (no remark required) */
export async function saveAttendance(session, records, markedByName, canUpdateSession) {
  const updates = {};
  records.forEach(r => {
    updates[`${r.recordId}`] = {
      sessionId: session.sessionId,
      date: session.date,
      time: session.time,
      batch: session.batch,
      regNo: r.regNo,
      studentName: r.studentName,
      status: r.status,
      source: "manual"
    };
  });
  await update(ref(db, "attendance_records"), updates);
  if (canUpdateSession) {
    await update(ref(db, `attendance_sessions/${session.sessionId}`), {
      markedByName,
      markedAt: Date.now(),
      status: "Completed",
      source: "manual"
    });
  }
}

/* Save edited attendance with mandatory remark + audit log */
export async function editAttendanceWithRemark(session, records, previousRecords, editedByName, remark, canUpdateSession) {
  const updates = {};
  const before = {};
  const after = {};

  records.forEach(r => {
    updates[`${r.recordId}`] = {
      sessionId: session.sessionId,
      date: session.date,
      time: session.time,
      batch: session.batch,
      regNo: r.regNo,
      studentName: r.studentName,
      status: r.status,
      source: "manual"
    };
    const prev = previousRecords.find(p => p.regNo === r.regNo);
    const prevStatus = prev ? prev.status : "Absent";
    if (prevStatus !== r.status) {
      before[r.regNo] = prevStatus;
      after[r.regNo] = r.status;
    }
  });

  await update(ref(db, "attendance_records"), updates);

  const auditId = "AUD-" + crypto.randomUUID();
  await set(ref(db, `attendance_audit/${session.sessionId}/${auditId}`), {
    auditId,
    sessionId: session.sessionId,
    date: session.date,
    time: session.time,
    batch: session.batch,
    editedByName,
    editedAt: Date.now(),
    remark,
    changedStudents: Object.keys(after).length,
    beforeValues: before,
    afterValues: after
  });

  if (canUpdateSession) {
    const sessionSnap = await get(ref(db, `attendance_sessions/${session.sessionId}`));
    const existing = sessionSnap.val() || {};
    await update(ref(db, `attendance_sessions/${session.sessionId}`), {
      lastEditedByName: editedByName,
      lastEditedAt: Date.now(),
      editCount: Number(existing.editCount || 0) + 1
    });
  }
}

/* Read audit history for a session */
export async function getAttendanceAudit(sessionId) {
  const snap = await get(ref(db, `attendance_audit/${sessionId}`));
  const data = snap.val() || {};
  return Object.entries(data)
    .map(([id, a]) => ({ id, ...a }))
    .sort((a, b) => (b.editedAt || 0) - (a.editedAt || 0));
}


/* ---------- BATCH NORMALIZER ---------- */
export function normalizeBatch(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  const upper = s.toUpperCase();
  if (["A","B","C","D"].includes(upper)) return "Batch " + upper;
  if (upper === "SENIOR") return "Senior";
  if (upper === "COACH") return "Coach";
  if (upper === "DISCONTINUED") return "Discontinued";
  if (["BATCH A","BATCH B","BATCH C","BATCH D"].includes(upper)) return "Batch " + upper.slice(-1);
  return s; // fallback
}

/* ---------- EXCEL DATE PARSER ---------- */
export function parseExcelDate(val) {
  if (val === null || val === undefined || val === "") return "";
  // Excel serial number
  if (typeof val === "number" || /^\d{5}$/.test(String(val).trim())) {
    const serial = Number(val);
    if (serial > 20000 && serial < 60000) {
      const ms = Math.round((serial - 25569) * 86400 * 1000);
      const d = new Date(ms);
      if (!isNaN(d)) return isoDate(d);
    }
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // DD-MM-YYYY or DD/MM/YYYY
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) return `${m[3]}-${String(m[2]).padStart(2,"0")}-${String(m[1]).padStart(2,"0")}`;
  const d = new Date(s);
  return isNaN(d) ? "" : isoDate(d);
}

/* ---------- UNIQUE REGISTRATION CHECK ---------- */
export async function regNoExists(regNo) {
  const snap = await get(ref(db, `students/${regNo}`));
  return snap.exists();
}

/* ---------- FEE PLANS CRUD ---------- */
export async function savePlan(planId, data, originalId = "") {
  const key = String(planId || "").trim().toUpperCase().replace(/\s+/g, "-");
  if (!key) throw new Error("Plan ID is required.");
  if (/[.#$\[\]\/\u0000-\u001F\u007F]/.test(key)) {
    throw new Error("Plan ID contains characters Firebase does not allow.");
  }
  const plan = {
    name: data.name,
    durationMonths: Number(data.durationMonths || 0),
    category: data.category || "All",
    amount: Number(data.amount || 0),
    active: data.active !== false
  };
  if (!String(plan.name || "").trim()) throw new Error("Plan name is required.");
  if (!Number.isFinite(plan.durationMonths) || plan.durationMonths < 0 || plan.durationMonths > 120) {
    throw new Error("Duration must be between 0 and 120 months.");
  }
  if (!Number.isFinite(plan.amount) || plan.amount < 0) throw new Error("Amount must be zero or greater.");

  const oldKey = String(originalId || "").trim();
  const result = await runTransaction(ref(db, "plans"), current => {
    const plans = current || {};
    if (oldKey && oldKey !== key && !Object.hasOwn(plans, oldKey)) return undefined;
    if (oldKey !== key && Object.hasOwn(plans, key)) return undefined;
    const next = { ...plans, [key]: plan };
    if (oldKey && oldKey !== key) delete next[oldKey];
    return next;
  });
  if (!result.committed) {
    throw new Error(oldKey && oldKey !== key
      ? "Plan ID already exists or the plan being edited no longer exists."
      : "Plan ID already exists.");
  }
  return key;
}
export async function deletePlan(planId) {
  await remove(ref(db, `plans/${planId}`));
}

/* ---------- STAFF EDIT / DELETE ---------- */
export async function updateStaff(uid, values) {
  await update(ref(db, `staff/${uid}`), values);
}
export async function deleteStaff(uid) {
  await remove(ref(db, `staff/${uid}`));
}


export function listenStaffProfile(uid, cb) {
  onValue(ref(db, `staff/${uid}`), snap => {
    cb(snap.val());
  });
}
