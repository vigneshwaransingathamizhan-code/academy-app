import {
  listenAttendanceSessions, listenAttendanceRecords, saveAttendance,
  sortStudentsByRegNo
} from "../../../api.js";
import { table, row, esc } from "../../../components/table.js";

let sessions = [];
let records = [];
let roster = [];
let selectedSessionId = "";

export function init(ctx) {
  const el = document.getElementById("page-attendance-mark");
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
    sessions
      .filter(s => s.status !== "Deleted")
      .map(s => `<option value="${esc(s.sessionId)}">${esc(s.batch)} — ${esc(s.date)} at ${esc(s.time)}</option>`)
      .join("");
  if (current) sel.value = current;
}

function loadRoster(ctx) {
  const session = sessions.find(s => s.sessionId === selectedSessionId);
  const el = document.getElementById("markTable");
  if (!session) { el.innerHTML = '<div class="empty">Select a session above.</div>'; return; }

  // Students in that batch, sorted by Reg No
  const students = sortStudentsByRegNo(
    ctx.state.students.filter(s => s.batch === session.batch)
  );

  // Existing records for this session
  const existing = {};
  records.filter(r => r.sessionId === selectedSessionId).forEach(r => {
    existing[r.regNo] = r.status;
  });

  roster = students.map(s => ({
    regNo: s.regNo,
    studentName: s.name,
    status: existing[s.regNo] || "Absent" // default Absent
  }));

  renderMarkTable(ctx, session);
}

function renderMarkTable(ctx, session) {
  const el = document.getElementById("markTable");
  if (!roster.length) { el.innerHTML = '<div class="empty">No students in this batch.</div>'; return; }

  const headers = ["S.No","Reg No","Student Name","Present / Absent"];
  const rows = roster.map((r, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${esc(r.regNo)}</td>
      <td>${esc(r.studentName)}</td>
      <td>
        <label class="switch">
          <input type="checkbox" data-reg="${esc(r.regNo)}" ${r.status === "Present" ? "checked" : ""}>
          <span class="slider"></span>
        </label>
      </td>
    </tr>`).join("");

  el.innerHTML = `<div class="tablewrap"><table><thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>
    <div class="actions" style="margin-top:16px">
      <button class="primary" id="saveMarkBtn">Save Attendance</button>
    </div>`;

  el.querySelectorAll("input[type=checkbox]").forEach(cb => {
    cb.onchange = () => {
      const rec = roster.find(r => r.regNo === cb.dataset.reg);
      if (rec) rec.status = cb.checked ? "Present" : "Absent";
      updateCounter();
    };
  });

  document.getElementById("saveMarkBtn").onclick = async () => {
    const payload = roster.map(r => ({
      recordId: `REC-${selectedSessionId}-${r.regNo}`,
      regNo: r.regNo,
      studentName: r.studentName,
      status: r.status
    }));
    try {
      await saveAttendance(session, payload, ctx.currentUserName());
      document.getElementById("markMsg").innerHTML = '<div class="success">Attendance saved.</div>';
    } catch (err) {
      document.getElementById("markMsg").innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  };
  updateCounter();
}

function bulkToggle(present) {
  roster.forEach(r => r.status = present ? "Present" : "Absent");
  document.querySelectorAll("#markTable input[type=checkbox]").forEach(cb => {
    cb.checked = present;
  });
  updateCounter();
}

function updateCounter() {
  const counter = document.getElementById("markCounter");
  if (!counter) return;
  const present = roster.filter(r => r.status === "Present").length;
  const absent = roster.length - present;
  counter.textContent = `Present: ${present} | Absent: ${absent} | Total: ${roster.length}`;
}
