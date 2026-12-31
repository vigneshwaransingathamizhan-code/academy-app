import {
  addStudent, updateStudent, deleteStudent, getStudentAudit,
  bulkAddStudents, sortStudentsByRegNo,
  normalizeBatch, parseExcelDate, regNoExists, getMembershipSummaries
} from "../../api.js";
import {
  table, row, esc, fmtDate, BATCHES, ACTIVE_BATCHES, formatPhones
} from "../../components/table.js";
let activeBatchFilter = "All Active";
let activeSearch = "";

export function init(ctx) {
  const el = document.getElementById("page-students");
  el.innerHTML = `
    <div class="pagehead">
      <div><h1>Students</h1><p class="sub">Search, register, bulk upload, and manage students</p></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="secondary" id="downloadTemplateBtn">Download Sample Excel</button>
      <button class="secondary" id="uploadExcelBtn">Bulk Upload</button>
      <button class="secondary" id="downloadAllStudents">Download Overall List</button>
      <input type="file" id="excelInput" accept=".xlsx,.xls,.csv" class="hidden">
      <button class="secondary" id="downloadBatchExcel">Download Batch Excel</button>
      <button class="secondary" id="downloadBatchPdf">Download Batch PDF</button>
      <button class="primary" id="showStudentForm">＋ Add student</button>
    </div>
    </div>

    <div id="studentFormCard" class="card hidden" style="margin-bottom:18px">
      <h3 class="sectiontitle">Register new student</h3>
      <form id="studentForm" class="formgrid">
        <div class="field"><label>REGISTRATION NUMBER *</label><input name="regNo" required></div>
        <div class="field"><label>STUDENT NAME *</label><input name="name" required></div>
        <div class="field"><label>CATEGORY *</label><select name="category" required><option value="">Select</option><option>Children</option><option>Adult</option></select></div>
        <div class="field"><label>BATCH</label>
          <select name="batch">
            <option value="">Select batch</option>
            ${BATCHES.map(b => `<option>${b}</option>`).join("")}
          </select>
        </div>
        <div class="field"><label>MOBILE NUMBER *</label><input name="mobile" required></div>
        <div class="field"><label>WHATSAPP NUMBER</label><input name="whatsapp"></div>
        <div class="field"><label>DATE OF BIRTH</label><input name="dob" type="date"></div>
        <div class="field"><label>GENDER</label><select name="gender"><option value="">Select</option><option>MALE</option><option>FEMALE</option><option>OTHER</option></select></div>
        <div class="field"><label>JOINING DATE</label><input name="joiningDate" type="date"></div>
        <div class="field full"><label>REMARKS</label><textarea name="remarks" rows="2"></textarea></div>
        <div class="field full actions"><button class="primary" type="submit">Save student</button><button class="secondary" type="button" id="cancelStudent">Cancel</button></div>
      </form>
      <div id="studentMsg"></div>
    </div>

    <div class="toolbar" style="margin-bottom:8px">
      <div style="display:flex;gap:6px;flex-wrap:wrap" id="batchPills">
        <span class="pill active" data-batch="All Active">All Active</span>
        <span class="pill" data-batch="Discontinued">Discontinued</span>
        ${BATCHES.filter(b => b !== "Discontinued").map(b => `<span class="pill" data-batch="${b}">${b}</span>`).join("")}
      </div>
    </div>
    <div class="toolbar">
      <input id="studentSearch" placeholder="Search name, registration no. or phone">
      <span class="muted" id="studentCount"></span>
    </div>
    <div class="card" id="studentsTable"></div>
    <div id="bulkMsg"></div>
  `;
document.getElementById("downloadAllStudents").onclick = () => downloadOverall(ctx);
  const canRegisterStudents = ctx.currentRole() === "Admin" || ctx.state.staff?.canRegister === true;
  document.getElementById("showStudentForm").classList.toggle("hidden", !canRegisterStudents);
  document.getElementById("uploadExcelBtn").classList.toggle("hidden", !canRegisterStudents);
  document.getElementById("showStudentForm").onclick = () =>
    document.getElementById("studentFormCard").classList.toggle("hidden");
  document.getElementById("cancelStudent").onclick = () => {
    document.getElementById("studentFormCard").classList.add("hidden");
    document.getElementById("studentForm").reset();
  };
  document.getElementById("studentForm").addEventListener("submit", async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    try {
      const result = await addStudent(data.regNo.trim(), data, studentActor(ctx));
      e.target.reset();
      document.getElementById("studentFormCard").classList.add("hidden");
      document.getElementById("studentMsg").innerHTML = result.auditSaved
        ? '<div class="success">Student registered and activity recorded.</div>'
        : '<div class="notice">Student registered, but activity history could not be saved. Contact an administrator before making another change.</div>';
    } catch (err) {
      document.getElementById("studentMsg").innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  });

  document.getElementById("studentSearch").addEventListener("input", e => {
    activeSearch = e.target.value.toLowerCase();
    render(ctx);
  });

  document.getElementById("batchPills").addEventListener("click", e => {
    const pill = e.target.closest(".pill");
    if (!pill) return;
    activeBatchFilter = pill.dataset.batch;
    document.querySelectorAll("#batchPills .pill").forEach(p => p.classList.remove("active"));
    pill.classList.add("active");
    render(ctx);
  });

  // Bulk upload
  document.getElementById("uploadExcelBtn").onclick = () => document.getElementById("excelInput").click();
  document.getElementById("excelInput").addEventListener("change", e => handleExcelUpload(ctx, e));
  document.getElementById("downloadTemplateBtn").onclick = downloadSampleExcel;
  document.getElementById("downloadBatchExcel").onclick = () => downloadBatchExcel(ctx);
  document.getElementById("downloadBatchPdf").onclick = () => downloadBatchPdf(ctx);

  document.addEventListener("students:updated", () => render(ctx));
  document.addEventListener("payments:updated", () => render(ctx));
  render(ctx);
}

function render(ctx) {
  const el = document.getElementById("studentsTable");
  if (!el) return;

  let list = sortStudentsByRegNo(ctx.state.students);
  const memberships = getMembershipSummaries(list, ctx.state.payments);

  // Filter
  if (activeBatchFilter === "All Active") {
    list = list.filter(s => s.batch !== "Discontinued");
  } else {
    list = list.filter(s => s.batch === activeBatchFilter);
  }
  if (activeSearch) {
    list = list.filter(s =>
      (s.regNo + " " + s.name + " " + s.mobile).toLowerCase().includes(activeSearch)
    );
  }

  document.getElementById("studentCount").textContent = list.length + " shown";
  const counts = {};
  ctx.state.students.forEach(s => {
    const b = s.batch === "Discontinued" ? "Discontinued" : (s.batch || "Unassigned");
    counts[b] = (counts[b] || 0) + 1;
  });
  document.querySelectorAll("#batchPills .pill").forEach(p => {
    const b = p.dataset.batch;
    const count = b === "All Active"
      ? ctx.state.students.filter(x => x.batch !== "Discontinued").length
      : (counts[b] || 0);
    p.textContent = `${b} (${count})`;
  });
  const isAdmin = ctx.currentRole() === "Admin";

  const headers = ["S. No.", "Reg No", "Student", "Phone", "DOB", "Joining", "Gender", "Batch", "Remarks", "Coverage Until", "Status"];
  if (isAdmin) headers.push("Action");

  const rows = list.map((s, idx) => {
    const cells = [
      idx + 1, // dynamic S.No, no gaps
      esc(s.regNo), esc(s.name),formatPhones(s.mobile),
      fmtDate(s.dob), fmtDate(s.joiningDate), esc(s.gender), esc(s.batch), esc(s.remarks),
      fmtDate(memberships.get(s.regNo)?.expiry),
      '<span class="tag">' + esc(memberships.get(s.regNo)?.status || "Not Started") + '</span>'
    ];
    if (isAdmin) {
      cells.push(
        `<button class="secondary student-history-btn" data-reg="${esc(s.regNo)}">History</button>
         <button class="secondary student-edit-btn" data-reg="${esc(s.regNo)}">Edit</button>
         <button class="danger student-del-btn" data-reg="${esc(s.regNo)}">Delete</button>`
      );
    }
    return row(cells);
  });

  el.innerHTML = table(headers, rows);
  el.querySelectorAll(".student-edit-btn").forEach(b => b.onclick = () => openEdit(ctx, b.dataset.reg));
  el.querySelectorAll(".student-del-btn").forEach(b => b.onclick = () => confirmDelete(ctx, b.dataset.reg));
  el.querySelectorAll(".student-history-btn").forEach(b => b.onclick = () => openStudentHistory(ctx, b.dataset.reg));
}

function studentActor(ctx) {
  return { uid: ctx.state.user?.uid || "", name: ctx.currentUserName() || "Staff" };
}

/* ---------- DELETE ---------- */
function confirmDelete(ctx, regNo) {
  const s = ctx.state.students.find(x => x.regNo === regNo);
  if (!s) return;
  const modal = document.createElement("div");
  modal.className = "modalback";
  modal.innerHTML = `
    <div class="modal">
      <div class="modalhead"><div><h2>Delete student</h2></div><button class="modalclose">✕</button></div>
      <div class="notice" style="background:#fff5f3;border-color:#f5d4ce;color:#963c31">
        Are you sure you want to permanently delete <b>${esc(s.name)}</b> (${esc(s.regNo)})?
        If this student left the academy, consider changing their Batch to <b>Discontinued</b> instead to keep history.
      </div>
      <div class="modalactions">
        <button class="secondary" id="cancelDel">Cancel</button>
        <button class="danger-solid" id="confirmDel">Delete Permanently</button>
      </div>
    </div>`;
  document.getElementById("modalRoot").appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector(".modalclose").onclick = close;
  document.getElementById("cancelDel").onclick = close;
  document.getElementById("confirmDel").onclick = async () => {
    try {
      const button = document.getElementById("confirmDel");
      button.disabled = true;
      button.textContent = "Deleting…";
      await deleteStudent(regNo, studentActor(ctx));
      close();
    } catch (err) {
      const button = document.getElementById("confirmDel");
      if (button) { button.disabled = false; button.textContent = "Delete Permanently"; }
      let message = modal.querySelector(".student-delete-error");
      if (!message) {
        message = document.createElement("div");
        message.className = "error student-delete-error";
        modal.querySelector(".modal").append(message);
      }
      message.textContent = err.message;
    }
  };
}

/* ---------- EDIT (unchanged logic but batch dropdown standardized) ---------- */
function openEdit(ctx, regNo) {
  const s = ctx.state.students.find(x => x.regNo === regNo);
  if (!s) return;
  const modal = document.createElement("div");
  modal.className = "modalback";
  modal.innerHTML = `
    <div class="modal" style="width:min(760px,100%)">
      <div class="modalhead"><div><h2>Edit student</h2></div><button class="modalclose">✕</button></div>
      <form id="studentEditForm" class="formgrid">
        <div class="field"><label>REGISTRATION NUMBER *</label><input name="regNo" required value="${esc(s.regNo)}"></div>
        <div class="field"><label>STUDENT NAME *</label><input name="name" required value="${esc(s.name)}"></div>
        <div class="field"><label>CATEGORY *</label><select name="category" required>
          <option ${s.category==="Children"?"selected":""}>Children</option>
          <option ${s.category==="Adult"?"selected":""}>Adult</option>
        </select></div>
        <div class="field"><label>BATCH</label>
          <select name="batch">
            <option value="">Select batch</option>
            ${BATCHES.map(b => `<option ${s.batch===b?"selected":""}>${b}</option>`).join("")}
          </select>
        </div>
        <div class="field"><label>MOBILE *</label><input name="mobile" required value="${esc(s.mobile)}"></div>
        <div class="field"><label>WHATSAPP</label><input name="whatsapp" value="${esc(s.whatsapp||"")}"></div>
        <div class="field"><label>DOB</label><input name="dob" type="date" value="${esc(s.dob||"")}"></div>
        <div class="field"><label>JOINING DATE</label><input name="joiningDate" type="date" value="${esc(s.joiningDate||"")}"></div>
        <div class="field"><label>GENDER</label><select name="gender">
          <option value="">Select</option>
          <option ${s.gender==="MALE"?"selected":""}>MALE</option>
          <option ${s.gender==="FEMALE"?"selected":""}>FEMALE</option>
          <option ${s.gender==="OTHER"?"selected":""}>OTHER</option>
        </select></div>
        <div class="field full"><label>REMARKS</label><textarea name="remarks" rows="2">${esc(s.remarks||"")}</textarea></div>
        <div class="field full"><div id="studentEditMsg"></div>
          <div class="modalactions">
            <button type="button" class="secondary" id="studentEditCancel">Cancel</button>
            <button type="submit" class="primary">Save</button>
          </div>
        </div>
      </form>
    </div>`;
  document.getElementById("modalRoot").appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector(".modalclose").onclick = close;
  document.getElementById("studentEditCancel").onclick = close;
  document.getElementById("studentEditForm").addEventListener("submit", async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    const regNo = data.regNo.trim();
    try {
      // The current registration number belongs to this student, so only
      // reject an existing key when the student is being moved to a new one.
      if (regNo !== s.regNo && await regNoExists(regNo)) {
        document.getElementById("studentEditMsg").innerHTML =
          '<div class="error">Registration number already exists.</div>';
        return;
      }
      await updateStudent(s.regNo, regNo, data, studentActor(ctx));
      close();
    } catch (err) {
      document.getElementById("studentEditMsg").innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  });
}

const HISTORY_FIELDS = [
  ["regNo", "Registration number"], ["serialNumber", "Serial number"], ["name", "Name"],
  ["category", "Category"], ["batch", "Batch"], ["mobile", "Mobile"],
  ["whatsapp", "WhatsApp"], ["additionalPhones", "Additional phones"], ["dob", "Date of birth"],
  ["gender", "Gender"], ["joiningDate", "Joining date"], ["remarks", "Remarks"],
  ["currentExpiry", "Coverage until"], ["membershipStatus", "Membership status"]
];

async function openStudentHistory(ctx, regNo) {
  const modal = document.createElement("div");
  modal.className = "modalback student-history-backdrop";
  modal.innerHTML = `<section class="modal student-history-modal" role="dialog" aria-modal="true" aria-labelledby="studentHistoryTitle">
    <header class="modalhead"><div><span class="student-history-kicker">STUDENT RECORD</span><h2 id="studentHistoryTitle">Activity history</h2><p class="muted">${esc(regNo)}</p></div><button class="modalclose" type="button" aria-label="Close">×</button></header>
    <div class="student-history-content" aria-live="polite"><div class="student-history-loading"><span class="student-history-spinner"></span> Loading activity…</div></div>
  </section>`;
  document.getElementById("modalRoot").appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector(".modalclose").onclick = close;
  modal.addEventListener("click", e => { if (e.target === modal) close(); });
  document.addEventListener("keydown", function onKey(e) {
    if (e.key === "Escape" && modal.isConnected) { close(); document.removeEventListener("keydown", onKey); }
    if (!modal.isConnected) document.removeEventListener("keydown", onKey);
  });
  try {
    const events = await getStudentAudit(regNo);
    const content = modal.querySelector(".student-history-content");
    if (!events.length) {
      content.innerHTML = '<div class="empty">No activity has been recorded for this student yet.</div>';
      return;
    }
    content.innerHTML = `<ol class="student-history-list">${events.map(renderStudentAudit).join("")}</ol>`;
  } catch (error) {
    modal.querySelector(".student-history-content").innerHTML = `<div class="notice student-history-error">Could not load activity history: ${esc(error.message)}</div>`;
  }
}

function renderStudentAudit(event) {
  const action = String(event.action || "UPDATE").toUpperCase();
  const labels = { ADD: "Student added", EDIT: "Student record edited", DELETE: "Student deleted" };
  const date = event.changedAt ? new Date(Number(event.changedAt)).toLocaleString() : "Unknown time";
  const details = HISTORY_FIELDS.map(([key, label]) => {
    const before = event.beforeValues?.[key];
    const after = event.afterValues?.[key];
    if (action === "EDIT" && String(before ?? "") === String(after ?? "")) return "";
    const value = v => (v === null || v === undefined || v === "") ? "—" : String(v);
    if (action === "ADD") return `<div class="student-history-change"><span>${label}</span><strong>${esc(value(after))}</strong></div>`;
    if (action === "DELETE") return `<div class="student-history-change"><span>${label}</span><strong>${esc(value(before))}</strong></div>`;
    return `<div class="student-history-change"><span>${label}</span><strong>${esc(value(before))}<i aria-hidden="true"> → </i>${esc(value(after))}</strong></div>`;
  }).filter(Boolean).join("");
  const kind = action.toLowerCase();
  return `<li class="student-history-item student-history-${esc(kind)}"><span class="student-history-dot" aria-hidden="true"></span><article>
    <div class="student-history-eventhead"><div><span class="student-history-action">${esc(labels[action] || action)}</span><span class="student-history-actor">by ${esc(event.actorName || "Staff")}</span></div><time>${esc(date)}</time></div>
    ${event.previousRegNo ? `<p class="student-history-renamed">Previous registration number: ${esc(event.previousRegNo)}</p>` : ""}
    <div class="student-history-changes">${details || '<p class="muted">No student field changes recorded.</p>'}</div>
  </article></li>`;
}

/* ---------- EXCEL UPLOAD (SheetJS) ---------- */
function downloadSampleExcel() {
  if (!window.XLSX) { alert("SheetJS library not loaded"); return; }
  const ws = XLSX.utils.aoa_to_sheet([[
    "Registration Number","Student Name","Phone Number","Date of Birth","Date of Joining","Gender","Batch","Remarks"
  ],["SSA001","Sample Student","9876543210","2012-05-14","2024-01-10","MALE","Batch A",""]]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Students");
  XLSX.writeFile(wb, "Student_Upload_Template.xlsx");
}

async function handleExcelUpload(ctx, e) {
  const file = e.target.files[0];
  if (!file) return;
  const msg = document.getElementById("bulkMsg");
  msg.innerHTML = '<div class="notice">Reading file…</div>';
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const json = XLSX.utils.sheet_to_json(ws, { defval: "" });

        const rows = [];
    const skipped = [];
    const existingRegNos = new Set(ctx.state.students.map(s => String(s.regNo || "").trim()));
    const seenRegNos = new Set();
    for (const r of json) {
      const regNo = String(r["Registration Number"] || "").trim();
      const name = String(r["Student Name"] || "").trim();
      if (!regNo || !name) continue;

      if (existingRegNos.has(regNo) || seenRegNos.has(regNo)) { skipped.push(regNo); continue; }
      seenRegNos.add(regNo);

      rows.push({
        regNo,
        name,
        mobile: String(r["Phone Number"] || "").trim(),
        dob: parseExcelDate(r["Date of Birth"]),
        joiningDate: parseExcelDate(r["Date of Joining"]),
        gender: String(r["Gender"] || "").trim().toUpperCase(),
        batch: normalizeBatch(r["Batch"]),
        remarks: String(r["Remarks"] || "").trim()
      });
    }
    if (!rows.length) throw new Error("No new valid rows found (or all duplicates).");
    const result = await bulkAddStudents(rows, studentActor(ctx));
    msg.innerHTML = `<div class="${result.auditSaved ? "success" : "notice"}">Uploaded ${result.count} students.${result.auditSaved ? " Activity recorded." : " Activity history could not be saved; contact an administrator."}${skipped.length ? ` Skipped duplicates: ${skipped.length}` : ""}</div>`;
  } catch (err) {
    msg.innerHTML = `<div class="error">${esc(err.message)}</div>`;
  } finally {
    e.target.value = ""; // reset file input
  }
}
function getFilteredStudents(ctx) {
  let list = sortStudentsByRegNo(ctx.state.students);
  if (activeBatchFilter === "All Active") list = list.filter(s => s.batch !== "Discontinued");
  else list = list.filter(s => s.batch === activeBatchFilter);
  return list;
}

function downloadBatchExcel(ctx) {
  const list = getFilteredStudents(ctx);
  const rows = list.map((s, i) => ({
    "S.No": i + 1,
    "Reg No": s.regNo,
    "Student Name": s.name,
    "Batch": s.batch,
    "Phone": s.mobile,
    "Joining Date": s.joiningDate || ""
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, activeBatchFilter || "Students");
  XLSX.writeFile(wb, `Students_${activeBatchFilter || "All"}.xlsx`);
}

function downloadBatchPdf(ctx) {
  const list = getFilteredStudents(ctx);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  doc.setFontSize(14);
  doc.text(`Singathamizhan Silambam Academy — ${activeBatchFilter || "All Students"}`, 14, 18);
  let y = 28;
  doc.setFontSize(10);
  doc.text("S.No", 14, y);
  doc.text("Reg No", 28, y);
  doc.text("Student Name", 50, y);
  doc.text("Batch", 130, y);
  doc.text("Phone", 160, y);
  y += 6;
  list.forEach((s, i) => {
    if (y > 280) { doc.addPage(); y = 20; }
    doc.text(String(i + 1), 14, y);
    doc.text(String(s.regNo), 28, y);
    doc.text(String(s.name).slice(0, 40), 50, y);
    doc.text(String(s.batch || ""), 130, y);
    doc.text(String(s.mobile || ""), 160, y);
    y += 6;
  });
  doc.save(`Students_${activeBatchFilter || "All"}.pdf`);
}
function downloadOverall(ctx) {
  const list = sortStudentsByRegNo(ctx.state.students);
  const rows = list.map((s, i) => ({
    "Serial Number": i + 1,
    "Registration Number": s.regNo,
    "Student Name": s.name,
    "Phone Number": s.mobile || "",
    "Date of Birth": s.dob || "",
    "Date of Joining": s.joiningDate || "",
    "Gender": s.gender || "",
    "Batch": s.batch || "",
    "Remarks": s.remarks || ""
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Overall Students");
  XLSX.writeFile(wb, "Overall_Student_List.xlsx");
}
