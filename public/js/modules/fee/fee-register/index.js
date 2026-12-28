import { computeAnnualTracker } from "../../../api.js";
import { table, row, esc, BATCHES } from "../../../components/table.js";

let lastRows = [];
let lastTitle = "";

export function init(ctx) {
  const el = document.getElementById("page-fee-register");
  el.innerHTML = `
    <div class="pagehead"><div><h1>Fee Register</h1><p class="sub">Batch-wise annual fee sheet</p></div></div>
    <div class="card" style="margin-bottom:16px">
      <div class="toolbar">
        <label>YEAR</label>
        <input id="frYear" type="number" min="2000" max="2100" style="max-width:110px">
        <label>BATCH</label>
        <select id="frBatch"></select>
        <button class="primary" id="frLoadBtn">Load</button>
        <button class="secondary" id="frExcelBtn">Download Excel</button>
        <button class="secondary" id="frPdfBtn">Download PDF</button>
      </div>
    </div>
    <div class="card" id="frTable"></div>
  `;

  document.getElementById("frYear").value = new Date().getFullYear();
  document.getElementById("frBatch").innerHTML =
    `<option value="All Active">All Active</option>` +
    BATCHES.map(b => `<option>${b}</option>`).join("");

  document.getElementById("frLoadBtn").onclick = () => render(ctx);
  document.getElementById("frExcelBtn").onclick = () => exportExcel();
  document.getElementById("frPdfBtn").onclick = () => exportPdf();
  render(ctx);
}

function render(ctx) {
  const year = Number(document.getElementById("frYear").value);
  const batch = document.getElementById("frBatch").value;
  const data = computeAnnualTracker(ctx.state.students, ctx.state.payments, year);

  let rows = data.rows;
  if (batch === "All Active") rows = rows.filter(r => r.batch !== "Discontinued");
  else rows = rows.filter(r => r.batch === batch);

  rows.sort((a, b) => String(a.regNo).localeCompare(String(b.regNo), undefined, { numeric: true }));

  lastRows = rows;
  lastTitle = `Singathamizhan Silambam Academy (${year}) — ${batch}`;

  const headers = ["REG NO", "NAME", ...data.monthNames.map((m, i) => `${m.toUpperCase()} (${i + 1})`)];
  const html = rows.map(r => row([
    esc(r.regNo),
    esc(r.name),
    ...r.months.map(p => p ? "✓" : "")
  ]));
  document.getElementById("frTable").innerHTML = table(headers, html);
}

function exportExcel() {
  if (!lastRows.length) return alert("No data to export.");
  const months = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  const aoa = [
    [lastTitle],
    ["REG NO", "NAME", ...months.map((m, i) => `${m} (${i + 1})`)]
  ];
  lastRows.forEach(r => {
    aoa.push([r.regNo, r.name, ...r.months.map(p => p ? "Paid" : "")]);
  });
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Fee Register");
  XLSX.writeFile(wb, `Fee_Register_${document.getElementById("frYear").value}.xlsx`);
}

function exportPdf() {
  if (!lastRows.length) return alert("No data to export.");
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(12);
  doc.text(lastTitle, 14, 15);
  const startY = 22;
  const cols = ["REG NO","NAME","JAN (1)","FEB (2)","MAR (3)","APR (4)","MAY (5)","JUN (6)","JUL (7)","AUG (8)","SEP (9)","OCT (10)","NOV (11)","DEC (12)"];
  const x = [14, 34, 100, 116, 132, 148, 164, 180, 196, 212, 228, 244, 260, 276];
  doc.setFontSize(8);
  cols.forEach((c, i) => doc.text(c, x[i], startY));
  let y = startY + 6;
  lastRows.forEach(r => {
    if (y > 195) { doc.addPage(); y = 20; }
    doc.text(String(r.regNo), x[0], y);
    doc.text(String(r.name).slice(0, 28), x[1], y);
    r.months.forEach((p, i) => { if (p) doc.text("✓", x[i + 2], y); });
    y += 5;
  });
  doc.save(`Fee_Register_${document.getElementById("frYear").value}.pdf`);
}
