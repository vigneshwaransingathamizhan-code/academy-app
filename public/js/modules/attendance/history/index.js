import { listenAttendanceSessions, listenAttendanceRecords } from "../../../api.js";
import { table, row, esc } from "../../../components/table.js";

let sessions = [];
let records = [];
let filterBatch = "", filterFrom = "", filterTo = "";

export function init() {
  const el = document.getElementById("page-attendance-history");
  el.innerHTML = `
    <div class="pagehead"><div><h1>Attendance History</h1><p class="sub">Audit log of loaded sessions and marked roll calls</p></div></div>
    <div class="toolbar">
      <input id="histFrom" type="date">
      <input id="histTo" type="date">
      <input id="histBatch" placeholder="Filter by batch">
      <button class="primary" id="histSearchBtn">Filter</button>
    </div>
    <div class="card" id="histTable"></div>
  `;
  document.getElementById("histSearchBtn").onclick = () => {
    filterFrom = document.getElementById("histFrom").value;
    filterTo = document.getElementById("histTo").value;
    filterBatch = document.getElementById("histBatch").value.trim();
    render();
  };
  listenAttendanceSessions(list => { sessions = list; render(); });
  listenAttendanceRecords(list => { records = list; render(); });
}

function render() {
  const el = document.getElementById("histTable");
  if (!el) return;
  const filtered = sessions.filter(s => {
    if (filterFrom && s.date < filterFrom) return false;
    if (filterTo && s.date > filterTo) return false;
    if (filterBatch && !String(s.batch).toLowerCase().includes(filterBatch.toLowerCase())) return false;
    return true;
  });

  const headers = ["S.No","Date & Time","Batch","Loaded By","Marked By","Summary"];
  const html = filtered.map((s, i) => {
    const sRecs = records.filter(r => r.sessionId === s.sessionId);
    const present = sRecs.filter(r => r.status === "Present").length;
    const absent = sRecs.filter(r => r.status === "Absent").length;
    const markedBy = s.markedByName
      ? `${esc(s.markedByName)}<br><span class="muted" style="font-size:10px">${new Date(s.markedAt).toLocaleString()}</span>`
      : sRecs.length
        ? '<span class="badge-present">Marked</span>'
        : '<span class="tag">Pending</span>';
    return row([
      i + 1,
      `${esc(s.date)} ${esc(s.time)}`,
      esc(s.batch),
      `${esc(s.loadedByName)}<br><span class="muted" style="font-size:10px">${new Date(s.loadedAt).toLocaleString()}</span>`,
      markedBy,
      sRecs.length ? `<span class="badge-present">${present} Present</span> <span class="badge-absent">${absent} Absent</span>` : "—"
    ]);
  });
  el.innerHTML = table(headers, html);
}
