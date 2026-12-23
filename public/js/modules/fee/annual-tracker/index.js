import { computeAnnualTracker } from "../../../api.js";
import { table, row, esc, money } from "../../../components/table.js";

let annualData = null;

export function init(ctx) {
  const el = document.getElementById("page-annual-tracker");
  el.innerHTML = `
    <div class="pagehead">
      <div><h1>Annual fee tracker</h1><p class="sub">Paid months from payment history</p></div>
    </div>
    <div class="card" style="margin-bottom:16px">
      <div class="toolbar">
        <label>YEAR</label>
        <input id="annualYear" type="number" min="2000" max="2100" style="max-width:130px">
        <button class="primary" id="annualLoadBtn">Load tracker</button>
        <input id="annualSearch" placeholder="Search student, Reg No or batch" style="max-width:300px">
        <span class="muted" id="annualSummary"></span>
      </div>
      <div id="annualCollection" class="grid stats" style="margin:0"></div>
    </div>
    <div class="card" id="annualTable"></div>`;

  document.getElementById("annualYear").value = new Date().getFullYear();
  document.getElementById("annualLoadBtn").onclick = () => load(ctx);
  document.getElementById("annualSearch").oninput = () => renderTable();
  document.addEventListener("payments:updated", () => { if (annualData) load(ctx); });
  load(ctx);
}

function load(ctx) {
  const year = Number(document.getElementById("annualYear").value);
  annualData = computeAnnualTracker(ctx.state.students, ctx.state.payments, year);
  document.getElementById("annualSummary").textContent =
    annualData.rows.length + " students · " + money(annualData.totalCollection) + " during " + year;
  document.getElementById("annualCollection").innerHTML = [
    ["YEAR COLLECTION", money(annualData.totalCollection)],
    ["PAID STUDENTS", annualData.rows.filter(r => r.paidCount > 0).length],
    ["FULL YEAR PAID", annualData.rows.filter(r => r.paidCount === 12).length],
    ["NO PAID MONTHS", annualData.rows.filter(r => r.paidCount === 0).length]
  ].map(x => `<div class="card"><div class="statlabel">${x[0]}</div><div class="statvalue" style="font-size:20px">${x[1]}</div></div>`).join("");
  renderTable();
}

function renderTable() {
  if (!annualData) return;
  const q = (document.getElementById("annualSearch").value || "").toLowerCase();
  const rows = annualData.rows.filter(r =>
    (r.regNo + " " + r.name + " " + (r.batch||"")).toLowerCase().includes(q)
  );
  const headers = ["Reg No","Student","Batch", ...annualData.monthNames, "Paid Months"];
  const html = rows.map(r => row([
    esc(r.regNo), esc(r.name), esc(r.batch || ""),
    ...r.months.map(p => p ? '<span class="month-paid">Paid</span>' : '<span class="month-unpaid">—</span>'),
    r.paidCount + "/12"
  ]));
  document.getElementById("annualTable").innerHTML = table(headers, html);
}
