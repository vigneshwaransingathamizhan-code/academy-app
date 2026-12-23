import { computeAnnualTracker } from "../../../api.js";
import { table, row, esc, money } from "../../../components/table.js";

let annualData = null;
let activeCtx = null;

export function init(ctx) {
  activeCtx = ctx;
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
  document.addEventListener("payments:updated", () => { if (annualData) load(activeCtx); });
  document.addEventListener("students:updated", () => { if (annualData) load(activeCtx); });
  load(ctx);
}

function load(ctx) {
  if (!ctx) return;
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
  if (!annualData || !activeCtx) return;
  const year = annualData.year;
  const q = (document.getElementById("annualSearch").value || "").toLowerCase();
  const rows = annualData.rows.filter(r =>
    (r.regNo + " " + r.name + " " + (r.batch || "")).toLowerCase().includes(q)
  );

  const headers = ["Reg No", "Student", "Batch", ...annualData.monthNames, "Paid Months"];
  const html = rows.map(r => {
    // --- 1. Joining month in this year ---
    const joinDate = r.joiningDate ? new Date(r.joiningDate + "T12:00:00") : null;
    const joinYear = joinDate ? joinDate.getFullYear() : null;
    const joinMonth = joinDate ? joinDate.getMonth() : 0;
    const joinedThisYear = joinYear === year;

    // --- 2. Latest active payment start month in this year ---
    const studentPayments = activeCtx.state.payments.filter(p =>
      p.regNo === r.regNo &&
      p.transactionStatus !== "VOID" &&
      Number(p.durationMonths || 0) > 0 &&
      p.membershipStart &&
      String(p.membershipStart).startsWith(String(year) + "-")
    );
    let latestStart = null;
    studentPayments.forEach(p => {
      const m = new Date(p.membershipStart + "T12:00:00").getMonth();
      if (latestStart === null || m > latestStart) latestStart = m;
    });

    // --- 3. Determine the first visible month ---
    // If joined this year: hide everything before joinMonth.
    // If renewed this year: hide everything before latestStart.
    // If joined before this year and no payment this year: show all 12.
    let showFrom = 0;
    if (joinedThisYear) showFrom = joinMonth;
    if (latestStart !== null) showFrom = Math.max(showFrom, latestStart);

    // --- 4. Build month cells ---
    const monthCells = r.months.map((isPaid, i) => {
      if (i < showFrom) {
        return `<td><span class="month-hidden">·</span></td>`;
      }
      if (joinedThisYear && i === joinMonth) {
        return `<td><span class="joined-tag">Joined</span></td>`;
      }
      if (isPaid) {
        return `<td><span class="month-paid">Paid</span></td>`;
      }
      return `<td><span class="month-unpaid">—</span></td>`;
    }).join("");

    // Paid count = only months shown & paid
    const visiblePaid = r.months.filter((p, i) => i >= showFrom && p).length;

    return row([
      esc(r.regNo), esc(r.name), esc(r.batch || ""),
      monthCells,
      visiblePaid + "/12"
    ]);
  });

  document.getElementById("annualTable").innerHTML = table(headers, html);
}
