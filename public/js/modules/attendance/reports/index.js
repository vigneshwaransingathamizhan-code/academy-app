import { listenAttendanceSessions, listenAttendanceRecords } from "../../../api.js";
import { table, row, esc, BATCHES } from "../../../components/table.js";

let sessions = [];
let records = [];
let activeTab = "batch";

export function init(ctx) {
  const el = document.getElementById("page-attendance-reports");
  el.innerHTML = `
    <div class="pagehead"><div><h1>Attendance Reports</h1><p class="sub">Batch-wise and individual student analytics</p></div></div>
    <div class="toolbar">
      <span class="pill active" data-tab="batch">Batch-wise</span>
      <span class="pill" data-tab="student">Individual Student</span>
    </div>
    <div id="reportBody"></div>
  `;
  el.querySelectorAll(".pill").forEach(p => p.onclick = () => {
    activeTab = p.dataset.tab;
    el.querySelectorAll(".pill").forEach(x => x.classList.remove("active"));
    p.classList.add("active");
    render(ctx);
  });
  listenAttendanceSessions(list => { sessions = list; render(ctx); });
  listenAttendanceRecords(list => { records = list; render(ctx); });
  render(ctx);
}

function render(ctx) {
  if (activeTab === "batch") renderBatch(ctx);
  else renderStudent(ctx);
}

/* -------- Batch View -------- */
function renderBatch(ctx) {
  const el = document.getElementById("reportBody");
  el.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="toolbar">
        <label>BATCH</label>
        <select id="rbBatch">
          <option value="">Select batch</option>
          ${BATCHES.map(b => `<option>${b}</option>`).join("")}
        </select>
        <label>MONTH</label>
        <input id="rbMonth" type="month">
        <button class="primary" id="rbLoadBtn">Load</button>
      </div>
      <div id="rbSummary"></div>
    </div>
    <div class="card" id="rbTable"></div>`;

  document.getElementById("rbLoadBtn").onclick = () => computeBatch(ctx);
}

function computeBatch(ctx) {
  const batch = document.getElementById("rbBatch").value;
  const month = document.getElementById("rbMonth").value; // "YYYY-MM" or ""
  if (!batch) { alert("Select a batch."); return; }

  const sessionsWithRecords = new Set(records.map(r => r.sessionId));
  const batchSessions = sessions.filter(s =>
    s.batch === batch &&
    (!month || String(s.date).startsWith(month)) &&
    (s.status === "Completed" || sessionsWithRecords.has(s.sessionId))
  );

  const students = ctx.state.students
    .filter(s => s.batch === batch)
    .sort((a, b) => String(a.regNo).localeCompare(String(b.regNo), undefined, { numeric: true }));

  const rows = students.map(s => {
    const eligibleSessions = batchSessions.filter(bs => !s.joiningDate || bs.date >= s.joiningDate);
    const studentRecs = records.filter(r =>
      r.regNo === s.regNo && eligibleSessions.some(bs => bs.sessionId === r.sessionId)
    );
    const present = studentRecs.filter(r => r.status === "Present").length;
    const pct = eligibleSessions.length ? Math.round((present / eligibleSessions.length) * 100) : 0;
    return { s, present, total: eligibleSessions.length, pct };
  });

  const studentsWithEligibleSessions = rows.filter(r => r.total > 0);
  const avg = studentsWithEligibleSessions.length
    ? Math.round(studentsWithEligibleSessions.reduce((a, r) => a + r.pct, 0) / studentsWithEligibleSessions.length)
    : 0;

  document.getElementById("rbSummary").innerHTML = `
    <div class="grid stats" style="margin:12px 0 0">
      <div class="card"><div class="statlabel">CLASSES CONDUCTED</div><div class="statvalue">${batchSessions.length}</div></div>
      <div class="card"><div class="statlabel">AVERAGE ATTENDANCE</div><div class="statvalue">${avg}%</div></div>
      <div class="card"><div class="statlabel">STUDENTS IN BATCH</div><div class="statvalue">${students.length}</div></div>
    </div>`;

  const headers = ["S.No","Reg No","Student Name","Attended","Total","Attendance %"];
  const html = rows.map((r, i) => row([
    i + 1, esc(r.s.regNo), esc(r.s.name),
    r.present, r.total,
    `<span class="tag">${r.pct}%</span>`
  ]));
  document.getElementById("rbTable").innerHTML = table(headers, html);
}

/* -------- Individual Student View -------- */
function renderStudent(ctx) {
  const el = document.getElementById("reportBody");
  el.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="toolbar">
        <input id="rsSearch" placeholder="Search by Reg No or Name" style="max-width:320px">
        <button class="primary" id="rsLoadBtn">Search</button>
      </div>
      <div id="rsSummary"></div>
    </div>
    <div class="card" id="rsTable"></div>`;

  document.getElementById("rsLoadBtn").onclick = () => computeStudent(ctx);
}

function computeStudent(ctx) {
  const q = document.getElementById("rsSearch").value.trim().toLowerCase();
  if (!q) { alert("Enter a search term."); return; }
  const s = ctx.state.students.find(x =>
    x.regNo.toLowerCase() === q || x.name.toLowerCase().includes(q)
  );
  if (!s) { document.getElementById("rsSummary").innerHTML = '<div class="empty">Student not found.</div>'; return; }

  const studentRecs = records.filter(r => r.regNo === s.regNo);
  const present = studentRecs.filter(r => r.status === "Present").length;
  const total = studentRecs.length;
  const pct = total ? Math.round((present / total) * 100) : 0;

  document.getElementById("rsSummary").innerHTML = `
    <div class="grid stats" style="margin:12px 0 0">
      <div class="card"><div class="statlabel">STUDENT</div><div class="statvalue" style="font-size:18px">${esc(s.name)} (${esc(s.regNo)})</div><div class="statfoot">Batch: ${esc(s.batch || "—")}</div></div>
      <div class="card"><div class="statlabel">TOTAL CLASSES</div><div class="statvalue">${total}</div></div>
      <div class="card"><div class="statlabel">ATTENDED</div><div class="statvalue">${present}</div></div>
      <div class="card"><div class="statlabel">OVERALL %</div><div class="statvalue">${pct}%</div></div>
    </div>`;

  // Month-by-month breakdown
  const byMonth = {};
  studentRecs.forEach(r => {
    const m = String(r.date).slice(0, 7); // YYYY-MM
    if (!byMonth[m]) byMonth[m] = { present: 0, absent: 0, batch: r.batch || "" };
    if (r.status === "Present") byMonth[m].present++;
    else byMonth[m].absent++;
  });

  const headers = ["Month","Batch Attended","Present","Absent","Total","Monthly %"];
  const html = Object.entries(byMonth)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([m, d], i) => {
      const totalM = d.present + d.absent;
      const pctM = totalM ? Math.round((d.present / totalM) * 100) : 0;
      return row([m, esc(d.batch), d.present, d.absent, totalM, `<span class="tag">${pctM}%</span>`]);
    });
  document.getElementById("rsTable").innerHTML = table(headers, html);
}
