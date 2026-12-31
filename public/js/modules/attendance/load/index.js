import {
  listenAttendanceSessions, listenAttendanceRecords, createAttendanceSession, deleteAttendanceSession
} from "../../../api.js";
import { table, row, esc, todayISO, ACTIVE_BATCHES } from "../../../components/table.js";

let sessions = [];
let records = [];

export function init(ctx) {
  const el = document.getElementById("page-attendance-load");
  if (ctx.currentRole() !== "Admin" && ctx.state.staff?.canLoadAttendance !== true) {
    el.innerHTML = '<div class="pagehead"><div><h1>Load Attendance</h1><p class="sub">Create attendance sessions</p></div></div><div class="notice">Your account does not have permission to load attendance.</div>';
    return;
  }
  el.innerHTML = `
    <div class="pagehead"><div><h1>Load Attendance</h1><p class="sub">Create attendance sessions</p></div></div>
    <div class="card" style="margin-bottom:18px">
      <form id="loadSessionForm" class="formgrid">
        <div class="field"><label>DATE *</label><input name="date" type="date" required></div>
        <div class="field"><label>TIME *</label><input name="time" type="time" required></div>
        <div class="field"><label>BATCH *</label>
          <select name="batch" required>
            <option value="">Select batch</option>
            ${ACTIVE_BATCHES.map(b => `<option>${b}</option>`).join("")}
          </select>
        </div>
        <div class="field full"><button class="primary" type="submit">Load Attendance</button><div id="loadMsg"></div></div>
      </form>
    </div>
    <div class="card" id="sessionsTable"></div>
  `;

  document.getElementById("loadSessionForm").elements.date.value = todayISO();

  document.getElementById("loadSessionForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());
    try {
      // Format time nicely
      const [hh, mm] = f.time.split(":");
      const h = Number(hh);
      const ampm = h >= 12 ? "PM" : "AM";
      const h12 = ((h + 11) % 12) + 1;
      const timeStr = `${String(h12).padStart(2,"0")}:${mm} ${ampm}`;

      await createAttendanceSession({
        date: f.date, time: timeStr, batch: f.batch,
        loadedByName: ctx.currentUserName()
      });
      document.getElementById("loadMsg").innerHTML = '<div class="success">Session created.</div>';
      e.target.reset();
      document.getElementById("loadSessionForm").elements.date.value = todayISO();
    } catch (err) {
      document.getElementById("loadMsg").innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  });

  listenAttendanceSessions(list => {
    sessions = list;
    render();
  });
  listenAttendanceRecords(list => {
    records = list;
    render();
  });
}

function render() {
  const el = document.getElementById("sessionsTable");
  if (!el) return;
  const headers = ["S.No","Date","Time","Batch","Loaded By","Status","Action"];
  const html = sessions.map((s, i) => row([
    i + 1,
    esc(s.date), esc(s.time), esc(s.batch), esc(s.loadedByName || ""),
    s.status === "Completed" || records.some(r => r.sessionId === s.sessionId)
      ? '<span class="badge-present">Completed</span>'
      : '<span class="tag">Pending</span>',
    `<button class="danger del-session-btn" data-id="${esc(s.sessionId)}">Delete</button>`
  ]));
  el.innerHTML = table(headers, html);
  el.querySelectorAll(".del-session-btn").forEach(b => b.onclick = async () => {
    if (confirm("Delete this session and all its attendance records?")) {
      try {
        await deleteAttendanceSession(b.dataset.id);
      } catch (err) {
        alert("Could not delete this session. You may need permission to delete its attendance records. " + err.message);
      }
    }
  });
}
