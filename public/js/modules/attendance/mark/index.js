import {
  listenAttendanceSessions, listenAttendanceRecords,
  saveAttendance, editAttendanceWithRemark, getAttendanceAudit,
  sortStudentsByRegNo
} from "../../../api.js";
import { table, row, esc } from "../../../components/table.js";

let sessions = [];
let records = [];
let roster = [];
let selectedSessionId = "";
let originalStatuses = {};   // regNo → saved status (for edit diff)
let isEditingSession = false;

export function init(ctx) {
  const el = document.getElementById("page-attendance-mark");
  if (ctx.currentRole() !== "Admin" && ctx.state.staff?.canMarkAttendance !== true) {
    el.innerHTML = '<div class="pagehead"><div><h1>Mark Attendance</h1><p class="sub">Take roll call for a session</p></div></div><div class="notice">Your account does not have permission to mark attendance.</div>';
    return;
  }
  el.innerHTML = `
    <div class="pagehead"><div><h1>Mark Attendance</h1><p class="sub">Take roll call for a session</p></div></div>
    <div class="card" style="margin-bottom:16px">
      <div class="formgrid">
        <div class="field full"><label>SELECT SESSION *</label>
          <select id="markSessionSelect"><option value="">Select a loaded session</option></select>
        </div>
      </div>
      <div class="toolbar" style="margin-top:12px">
        <button class="secondary" id="markAllPresent">Mark Everyone Present</button>
        <button class="secondary" id="markAllAbsent">Mark Everyone Absent</button>
        <span class="muted" id="markCounter"></span>
      </div>
    </div>
    <div class="card" id="markTable"></div>
    <div id="markMsg" style="margin-top:12px"></div>
    <div class="card hidden" id="auditCard" style="margin-top:16px">
      <h3 class="sectiontitle">Edit History</h3>
      <div id="auditTable"></div>
    </div>
  `;

  document.getElementById("markSessionSelect").onchange = e => {
    selectedSessionId = e.target.value;
    loadRoster(ctx);
  };
  document.getElementById("markAllPresent").onclick = () => bulkToggle(true);
  document.getElementById("markAllAbsent").onclick = () => bulkToggle(false);

  listenAttendanceSessions(list => {
    sessions = list;
    populateSessionSelect();
  });
  listenAttendanceRecords(list => {
    records = list;
    if (selectedSessionId) loadRoster(ctx);
  });
}

function populateSessionSelect() {
  const sel = document.getElementById("markSessionSelect");
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">Select a loaded session</option>' +
    sessions.map(s => `<option value="${esc(s.sessionId)}">${esc(s.batch)} — ${esc(s.date)} at ${esc(s.time)}</option>`).join("");
  if (current) sel.value = current;
}

function loadRoster(ctx) {
  const session = sessions.find(s => s.sessionId === selectedSessionId);
  const el = document.getElementById("markTable");
  if (!session) { el.innerHTML = '<div class="empty">Select a session above.</div>'; return; }

  const students = sortStudentsByRegNo(ctx.state.students.filter(s => s.batch === session.batch));

  const existing = {};
  originalStatuses = {};
  records.filter(r => r.sessionId === selectedSessionId).forEach(r => {
    existing[r.regNo] = r.status;
    originalStatuses[r.regNo] = r.status;
  });

  // If records already exist for this session, we are in EDIT mode
  isEditingSession = Object.keys(existing).length > 0;

  roster = students.map(s => ({
    regNo: s.regNo,
    studentName: s.name,
    status: existing[s.regNo] || "Absent"
  }));

  renderMarkTable(ctx, session, isEditingSession);
  loadAuditHistory(session.sessionId);
}

function renderMarkTable(ctx, session, editing) {
  const el = document.getElementById("markTable");
  if (!roster.length) { el.innerHTML = '<div class="empty">No students in this batch.</div>'; return; }

  const headers = ["S.No","Reg No","Student Name","Present / Absent"];
  const rows = roster.map((r, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${esc(r.regNo)}</td>
      <td>${esc(r.studentName)}</td>
      <td>
        <div class="attendance-choice" role="radiogroup" aria-label="Attendance for ${esc(r.studentName)}">
          <label class="attendance-choice-option attendance-choice-present">
            <input type="radio" name="attendance-${esc(r.regNo)}" value="Present" data-reg="${esc(r.regNo)}" ${r.status === "Present" ? "checked" : ""}>
            <span class="attendance-radio-mark" aria-hidden="true"></span><span>Present</span>
          </label>
          <label class="attendance-choice-option attendance-choice-absent">
            <input type="radio" name="attendance-${esc(r.regNo)}" value="Absent" data-reg="${esc(r.regNo)}" ${r.status === "Absent" ? "checked" : ""}>
            <span class="attendance-radio-mark" aria-hidden="true"></span><span>Absent</span>
          </label>
        </div>
      </td>
    </tr>`).join("");

  el.innerHTML = `<div class="tablewrap"><table><thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>
    ${editing ? `
    <div class="card" style="margin-top:16px;background:#fff8e6;border:1px solid #f0d59b">
      <div class="notice" style="margin-bottom:10px;background:#fff3cd;border-color:#f0d59b;color:#7a5a00">
        This session was already marked. To change any attendance, you must enter a remark.
      </div>
      <div class="field full"><label>EDIT REMARK *</label><textarea id="editRemark" rows="2" placeholder="Why are you changing attendance?"></textarea></div>
    </div>` : ""}
    <div class="actions" style="margin-top:16px">
      <button class="primary" id="saveMarkBtn">${editing ? "Save Changes" : "Save Attendance"}</button>
    </div>`;

  el.querySelectorAll("input[type=radio][data-reg]").forEach(cb => {
    cb.onchange = () => {
      const rec = roster.find(r => r.regNo === cb.dataset.reg);
      if (rec && cb.checked) rec.status = cb.value;
      updateCounter();
    };
  });

  document.getElementById("saveMarkBtn").onclick = async () => {
    const msg = document.getElementById("markMsg");
    msg.innerHTML = "";
    const payload = roster.map(r => ({
      recordId: `REC-${selectedSessionId}-${r.regNo}`,
      regNo: r.regNo,
      studentName: r.studentName,
      status: r.status
    }));

    if (editing) {
      const remarkEl = document.getElementById("editRemark");
      const remark = remarkEl ? remarkEl.value.trim() : "";
      const changed = roster.some(r => originalStatuses[r.regNo] !== r.status);
      if (!changed) {
        msg.innerHTML = '<div class="notice">No changes to save.</div>';
        return;
      }
      if (!remark) {
        msg.innerHTML = '<div class="error">Please enter a remark for the attendance change.</div>';
        remarkEl.focus();
        return;
      }
      try {
        await editAttendanceWithRemark(session, payload, records.filter(r => r.sessionId === selectedSessionId), ctx.currentUserName(), remark, canUpdateSessionMetadata(ctx));
        msg.innerHTML = '<div class="success">Attendance updated with remark.</div>';
      } catch (err) {
        msg.innerHTML = '<div class="error">' + esc(err.message) + '</div>';
      }
    } else {
      try {
        await saveAttendance(session, payload, ctx.currentUserName(), canUpdateSessionMetadata(ctx));
        msg.innerHTML = '<div class="success">Attendance saved.</div>';
      } catch (err) {
        msg.innerHTML = '<div class="error">' + esc(err.message) + '</div>';
      }
    }
  };

  updateCounter();
}

function canUpdateSessionMetadata(ctx) {
  return ctx.currentRole() === "Admin" || ctx.state.staff?.canLoadAttendance === true;
}

function bulkToggle(present) {
  const status = present ? "Present" : "Absent";
  roster.forEach(r => r.status = status);
  document.querySelectorAll('#markTable input[type="radio"][data-reg]').forEach(input => {
    input.checked = input.value === status;
  });
  updateCounter();
}

function updateCounter() {
  const counter = document.getElementById("markCounter");
  if (!counter) return;
  const present = roster.filter(r => r.status === "Present").length;
  counter.textContent = `Present: ${present} | Absent: ${roster.length - present} | Total: ${roster.length}`;
}

async function loadAuditHistory(sessionId) {
  const card = document.getElementById("auditCard");
  const tbl = document.getElementById("auditTable");
  try {
    const list = await getAttendanceAudit(sessionId);
    if (!list.length) { card.classList.add("hidden"); return; }
    card.classList.remove("hidden");
    const html = list.map(a => row([
      new Date(a.editedAt).toLocaleString(),
      esc(a.editedByName),
      esc(a.remark),
      esc(a.changedStudents) + " student(s)"
    ]));
    tbl.innerHTML = table(["Edited At","Edited By","Remark","Changes"], html);
  } catch (e) {
    card.classList.add("hidden");
  }
}
