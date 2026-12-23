
import { computeAnnualTracker } from "../../../api.js";
import { table, row, esc, money } from "../../../components/table.js";

let annualData = null;
let activeCtx = null;

export function init(ctx) {
  activeCtx = ctx;

  const el = document.getElementById("page-annual-tracker");

  el.innerHTML = `
    <div class="pagehead">
      <div>
        <h1>Annual fee tracker</h1>
        <p class="sub">Paid months from payment history</p>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="toolbar">
        <label>YEAR</label>
        <input
          id="annualYear"
          type="number"
          min="2000"
          max="2100"
          style="max-width:130px"
        >

        <button class="primary" id="annualLoadBtn">
          Load tracker
        </button>

        <input
          id="annualSearch"
          placeholder="Search student, Reg No or batch"
          style="max-width:300px"
        >

        <span class="muted" id="annualSummary"></span>
      </div>

      <div id="annualCollection" class="grid stats" style="margin:0"></div>
    </div>

    <div class="card" id="annualTable"></div>
  `;

  document.getElementById("annualYear").value =
    new Date().getFullYear();

  document.getElementById("annualLoadBtn").onclick = () => load(activeCtx);

  document.getElementById("annualSearch").oninput = renderTable;

  document.addEventListener("payments:updated", refreshTracker);
  document.addEventListener("students:updated", refreshTracker);

  load(ctx);
}

function refreshTracker() {
  if (annualData && activeCtx) {
    load(activeCtx);
  }
}

function load(ctx) {
  if (!ctx) return;

  const year = Number(
    document.getElementById("annualYear").value
  );

  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    document.getElementById("annualSummary").textContent =
      "Please enter a valid year.";
    return;
  }

  annualData = computeAnnualTracker(
    ctx.state.students,
    ctx.state.payments,
    year
  );
  const activeStudents = ctx.state.students.filter(s => s.batch !== "Discontinued");
annualData = computeAnnualTracker(activeStudents, ctx.state.payments, year);

  const paidStudents = annualData.rows.filter(
    r => r.paidCount > 0
  ).length;

  const fullYearPaid = annualData.rows.filter(
    r => r.paidCount === 12
  ).length;

  const noPaidMonths = annualData.rows.filter(
    r => r.paidCount === 0
  ).length;

  document.getElementById("annualSummary").textContent =
    `${annualData.rows.length} students · ${money(annualData.totalCollection)} during ${year}`;

  document.getElementById("annualCollection").innerHTML = [
    ["YEAR COLLECTION", money(annualData.totalCollection)],
    ["PAID STUDENTS", paidStudents],
    ["FULL YEAR PAID", fullYearPaid],
    ["NO PAID MONTHS", noPaidMonths]
  ].map(x => `
    <div class="card">
      <div class="statlabel">${x[0]}</div>
      <div class="statvalue" style="font-size:20px">${x[1]}</div>
    </div>
  `).join("");

  renderTable();
}

function renderTable() {
  if (!annualData || !activeCtx) return;

  const year = annualData.year;

  const q = (
    document.getElementById("annualSearch").value || ""
  ).trim().toLowerCase();

  const rows = annualData.rows.filter(r =>
    `${r.regNo} ${r.name || ""} ${r.batch || ""}`
      .toLowerCase()
      .includes(q)
  );

  const headers = [
    "Reg No",
    "Student",
    "Batch",
    ...annualData.monthNames,
    "Paid Months"
  ];

  const html = rows.map(r => {
    const joinDate = r.joiningDate
      ? new Date(r.joiningDate + "T12:00:00")
      : null;

    const validJoinDate =
      joinDate && !isNaN(joinDate.getTime());

    const joinedThisYear =
      validJoinDate &&
      joinDate.getFullYear() === year;

    const joinMonth = joinedThisYear
      ? joinDate.getMonth()
      : -1;

    // Hide only months before the joining month.
    const showFrom = joinedThisYear ? joinMonth : 0;

    const monthCells = r.months.map((isPaid, i) => {
      if (i < showFrom) {
        return `<td><span class="month-hidden">·</span></td>`;
      }

      if (isPaid) {
        return `<td><span class="month-paid">Paid</span></td>`;
      }

      if (joinedThisYear && i === joinMonth) {
        return `<td><span class="joined-tag">Joined</span></td>`;
      }

      return `<td><span class="month-unpaid">—</span></td>`;
    }).join("");

    const applicableMonths = 12 - showFrom;

    const visiblePaid = r.months.filter(
      (paid, i) => i >= showFrom && paid
    ).length;

    return row([
      esc(r.regNo),
      esc(r.name || ""),
      esc(r.batch || ""),
      monthCells,
      `${visiblePaid}/${applicableMonths}`
    ]);
  });

  document.getElementById("annualTable").innerHTML =
    table(headers, html);
}
