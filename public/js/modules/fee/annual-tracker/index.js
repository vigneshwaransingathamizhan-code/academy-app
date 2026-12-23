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
  document.addEventListener("payments:updated", () => { if (annual
