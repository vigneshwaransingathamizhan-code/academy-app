import { getAllStudentAudit } from "../../../api.js";
import { table, row, esc } from "../../../components/table.js";

let searchText = "";
let actionFilter = "ALL";
let auditEvents = [];

const FIELDS = [
  ["regNo", "Registration number"], ["serialNumber", "Serial number"], ["name", "Name"],
  ["category", "Category"], ["batch", "Batch"], ["mobile", "Mobile"],
  ["whatsapp", "WhatsApp"], ["additionalPhones", "Additional phones"], ["dob", "Date of birth"],
  ["gender", "Gender"], ["joiningDate", "Joining date"], ["remarks", "Remarks"],
  ["currentExpiry", "Coverage until"], ["membershipStatus", "Membership status"]
];

export function openStudentHistory(ctx, regNo = "") {
  searchText = String(regNo || "");
  ctx.showPage("student-history");
  const input = document.getElementById("studentHistorySearch");
  if (input) input.value = searchText;
  render(ctx);
}

export function init(ctx) {
  const el = document.getElementById("page-student-history");
  el.innerHTML = `
    <div class="pagehead">
      <div><span class="eyebrow">RECORD MANAGEMENT</span><h1>Student History</h1><p class="sub">A timeline of student additions, edits, and deletions.</p></div>
      <div class="history-summary"><span class="history-summary-icon">↺</span><div><strong id="studentHistoryTotal">—</strong><span>recorded events</span></div></div>
    </div>
    <section class="history-filter-panel">
      <div class="history-filter-heading"><div><h2>Activity timeline</h2><p>Search by student, registration number, staff member, or action.</p></div><span class="history-access-badge">Admin access</span></div>
      <div class="history-filter-controls">
        <label class="history-search"><span aria-hidden="true">⌕</span><input id="studentHistorySearch" type="search" placeholder="Search student or staff name" autocomplete="off"></label>
        <select id="studentHistoryAction" aria-label="Filter by action"><option value="ALL">All actions</option><option value="ADD">Student added</option><option value="EDIT">Record edited</option><option value="DELETE">Student deleted</option></select>
        <button class="secondary" id="studentHistoryRefresh" type="button">Refresh</button>
      </div>
    </section>
    <section class="card history-table-card"><div id="studentHistoryTable"><div class="history-loading"><span class="student-history-spinner"></span> Loading student activity…</div></div></section>
    <div id="studentHistoryModalRoot"></div>`;

  const search = el.querySelector("#studentHistorySearch");
  const action = el.querySelector("#studentHistoryAction");
  search.value = searchText;
  action.value = actionFilter;
  search.addEventListener("input", () => { searchText = search.value; render(ctx); });
  action.addEventListener("change", () => { actionFilter = action.value; render(ctx); });
  el.querySelector("#studentHistoryRefresh").onclick = () => load(ctx);
  el.addEventListener("click", event => {
    const button = event.target.closest(".student-history-details-btn");
    if (!button) return;
    const entry = auditEvents.find(item => item.auditId === button.dataset.auditId);
    if (entry) showDetails(el, entry);
  });
  document.addEventListener("student-audit:updated", () => {
    if (document.getElementById("page-student-history")?.classList.contains("hidden") === false) load(ctx);
  });
  load(ctx);
}

async function load(ctx) {
  const target = document.getElementById("studentHistoryTable");
  if (!target) return;
  target.innerHTML = '<div class="history-loading"><span class="student-history-spinner"></span> Loading student activity…</div>';
  try {
    auditEvents = await getAllStudentAudit();
    render(ctx);
  } catch (error) {
    target.innerHTML = `<div class="history-load-error"><strong>Student history could not be loaded.</strong><span>${esc(error.message)}</span><button class="secondary" id="studentHistoryRetry" type="button">Try again</button></div>`;
    target.querySelector("#studentHistoryRetry").onclick = () => load(ctx);
  }
}

function render(ctx) {
  const target = document.getElementById("studentHistoryTable");
  if (!target) return;
  const normalized = searchText.trim().toLowerCase();
  const list = auditEvents.filter(item => {
    if (actionFilter !== "ALL" && String(item.action).toUpperCase() !== actionFilter) return false;
    const haystack = [item.regNo, item.previousRegNo, item.beforeValues?.name, item.afterValues?.name, item.actorName, item.action].join(" ").toLowerCase();
    return !normalized || haystack.includes(normalized);
  });
  document.getElementById("studentHistoryTotal").textContent = auditEvents.length.toLocaleString();
  if (!list.length) {
    target.innerHTML = `<div class="history-empty"><span class="history-empty-icon">⌕</span><strong>${auditEvents.length ? "No matching activity" : "No student history yet"}</strong><span>${auditEvents.length ? "Change the search or action filter to see more events." : "New student additions, edits, and deletions will appear here."}</span></div>`;
    return;
  }
  const rows = list.map(item => {
    const actionName = ({ ADD: "Added", EDIT: "Edited", DELETE: "Deleted" })[String(item.action).toUpperCase()] || String(item.action || "Updated");
    const studentName = item.afterValues?.name || item.beforeValues?.name || "—";
    const timestamp = item.changedAt ? new Date(Number(item.changedAt)).toLocaleString() : "Unknown time";
    const kind = String(item.action || "edit").toLowerCase();
    return row([
      `<span class="history-action-chip history-action-${esc(kind)}">${esc(actionName)}</span>`,
      `<span class="history-student-cell"><strong>${esc(studentName)}</strong><small>${esc(item.regNo || "")}</small></span>`,
      esc(item.actorName || "Staff"),
      `<time class="history-time">${esc(timestamp)}</time>`,
      `<button class="secondary student-history-details-btn" data-audit-id="${esc(item.auditId)}" type="button">View details</button>`
    ]);
  });
  target.innerHTML = table(["Action", "Student", "Changed by", "Date and time", ""], rows);
}

function showDetails(page, event) {
  const root = page.querySelector("#studentHistoryModalRoot");
  const action = String(event.action || "UPDATE").toUpperCase();
  const labels = { ADD: "Student added", EDIT: "Student record edited", DELETE: "Student deleted" };
  const date = event.changedAt ? new Date(Number(event.changedAt)).toLocaleString() : "Unknown time";
  const fields = FIELDS.map(([key, label]) => {
    const before = event.beforeValues?.[key];
    const after = event.afterValues?.[key];
    if (action === "EDIT" && String(before ?? "") === String(after ?? "")) return "";
    const format = value => value === undefined || value === null || value === "" ? "—" : String(value);
    let value;
    if (action === "ADD") value = `<strong>${esc(format(after))}</strong>`;
    else if (action === "DELETE") value = `<strong>${esc(format(before))}</strong>`;
    else value = `<strong>${esc(format(before))}<i> → </i>${esc(format(after))}</strong>`;
    return `<div class="student-history-change"><span>${label}</span>${value}</div>`;
  }).filter(Boolean).join("");

  root.innerHTML = `<div class="modalback student-history-backdrop"><section class="modal student-history-modal" role="dialog" aria-modal="true" aria-labelledby="studentHistoryDetailTitle">
    <header class="modalhead"><div><span class="student-history-kicker">${esc(event.regNo || "STUDENT RECORD")}</span><h2 id="studentHistoryDetailTitle">${esc(labels[action] || action)}</h2><p class="muted">${esc(date)} · ${esc(event.actorName || "Staff")}</p></div><button class="modalclose" type="button" aria-label="Close">×</button></header>
    ${event.previousRegNo ? `<div class="notice">Registration number changed from <strong>${esc(event.previousRegNo)}</strong>.</div>` : ""}
    <div class="student-history-changes">${fields || '<p class="muted">No student field changes recorded.</p>'}</div>
  </section></div>`;
  root.querySelector(".modalclose").onclick = () => { root.innerHTML = ""; };
  root.querySelector(".modalback").onclick = e => { if (e.target === e.currentTarget) root.innerHTML = ""; };
}
