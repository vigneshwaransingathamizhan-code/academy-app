import { updatePayment, voidPayment } from "../../../api.js";
import { table, row, esc, money, fmtDate } from "../../../components/table.js";

export function init(ctx) {
  const el = document.getElementById("page-payment-history");
  el.innerHTML = `
    <div class="pagehead"><div><h1>Payment history</h1><p class="sub">Search previous transactions</p></div></div>
    <div class="toolbar">
      <input id="historySearch" placeholder="Search receipt, student, Reg No">
      <input id="historyFrom" type="date">
      <input id="historyTo" type="date">
      <button class="primary" id="historySearchBtn">Search</button>
    </div>
    <div class="card" id="historyTable"></div>`;

  document.getElementById("historySearchBtn").onclick = () => render(ctx);
  document.addEventListener("payments:updated", () => render(ctx));
  render(ctx);
}

function render(ctx) {
  const el = document.getElementById("historyTable");
  if (!el) return;
  const q = (document.getElementById("historySearch").value || "").toLowerCase();
  const from = document.getElementById("historyFrom").value;
  const to = document.getElementById("historyTo").value;

  const rows = ctx.state.payments.filter(p => {
    const hay = [p.receiptNo, p.regNo, p.studentName, p.receivedBy].join(" ").toLowerCase();
    if (q && !hay.includes(q)) return false;
    if (from && p.paymentDate < from) return false;
    if (to && p.paymentDate > to) return false;
    return true;
  });

  const isAdmin = ctx.currentRole() === "Admin";
  const headers = ["Receipt","Date","Reg No","Student","Amount","Mode","Received By","Status"];
  if (isAdmin) headers.push("Actions");

  const html = rows.map(p => {
    const cells = [
      esc(p.receiptNo), fmtDate(p.paymentDate), esc(p.regNo), esc(p.studentName),
      money(p.amount), esc(p.paymentMode), esc(p.receivedBy),
      p.transactionStatus === "VOID"
        ? '<span class="tag" style="background:#fff0ee;color:#c0392b">DELETED</span>'
        : '<span class="tag">ACTIVE</span>'
    ];
    if (isAdmin) {
      cells.push(p.transactionStatus === "VOID" ? "—"
        : `<button class="secondary" data-edit="${esc(p.txnId)}">Edit</button>
           <button class="danger" data-void="${esc(p.txnId)}">Delete</button>`);
    }
    return row(cells);
  });

  el.innerHTML = table(headers, html);
  el.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => openEdit(ctx, b.dataset.edit));
  el.querySelectorAll("[data-void]").forEach(b => b.onclick = () => openVoid(ctx, b.dataset.void));
}

function openEdit(ctx, txnId) {
  const p = ctx.state.payments.find(x => x.txnId === txnId);
  if (!p) return;
  const modal = document.createElement("div");
  modal.className = "modalback";
  modal.innerHTML = `
    <div class="modal">
      <div class="modalhead"><div><h2>Edit payment</h2></div><button class="modalclose">✕</button></div>
      <form id="editPaymentForm" class="formgrid">
        <div class="field"><label>RECEIPT</label><div class="readonlybox">${esc(p.receiptNo)}</div></div>
        <div class="field"><label>STUDENT</label><div class="readonlybox">${esc(p.studentName)} (${esc(p.regNo)})</div></div>
        <div class="field"><label>PAYMENT DATE *</label><input name="paymentDate" type="date" required value="${esc(p.paymentDate)}"></div>
        <div class="field"><label>AMOUNT (₹) *</label><input name="amount" type="number" min="1" step="0.01" required value="${p.amount}"></div>
        <div class="field full"><label>MODE *</label>
          <select name="paymentMode" required>
            <option value="">Select</option>
            ${["Cash","GPay","PhonePe","Paytm","Bank Transfer","Other"].map(m =>
              `<option ${p.paymentMode===m?"selected":""}>${m}</option>`).join("")}
          </select>
        </div>
        <div class="field full"><label>NOTES</label><textarea name="notes" rows="2">${esc(p.notes||"")}</textarea></div>
        <div class="field full"><label>REASON *</label><textarea name="reason" rows="2" required></textarea></div>
        <div class="field full"><div class="modalactions">
          <button type="button" class="secondary" id="cancelEdit">Cancel</button>
          <button type="submit" class="primary">Save</button>
        </div></div>
      </form>
    </div>`;
  document.getElementById("modalRoot").appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector(".modalclose").onclick = close;
  document.getElementById("cancelEdit").onclick = close;
  document.getElementById("editPaymentForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());
    try {
      await updatePayment(txnId, {
        paymentDate: f.paymentDate, amount: Number(f.amount),
        paymentMode: f.paymentMode, notes: f.notes
      }, f.reason, ctx.currentUserName());
      close();
    } catch (err) { alert(err.message); }
  });
}

function openVoid(ctx, txnId) {
  const p = ctx.state.payments.find(x => x.txnId === txnId);
  if (!p) return;
  const modal = document.createElement("div");
  modal.className = "modalback";
  modal.innerHTML = `
    <div class="modal">
      <div class="modalhead"><div><h2>Delete payment</h2></div><button class="modalclose">✕</button></div>
      <div class="notice">Marked as VOID. Stays in audit history; excluded from totals.</div>
      <div class="field"><label>DETAILS</label><div class="readonlybox">${esc(p.receiptNo)} · ${esc(p.studentName)} · ${fmtDate(p.paymentDate)} · ${money(p.amount)}</div></div>
      <div class="field" style="margin-top:14px"><label>REASON *</label><textarea id="voidReason" rows="3"></textarea></div>
      <div class="modalactions">
        <button type="button" class="secondary" id="cancelVoid">Cancel</button>
        <button type="button" class="danger-solid" id="confirmVoid">Delete</button>
      </div>
    </div>`;
  document.getElementById("modalRoot").appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector(".modalclose").onclick = close;
  document.getElementById("cancelVoid").onclick = close;
  document.getElementById("confirmVoid").onclick = async () => {
    const reason = document.getElementById("voidReason").value.trim();
    if (!reason) { alert("Enter a reason."); return; }
    try {
      await voidPayment(txnId, reason, ctx.currentUserName());
      close();
    } catch (err) { alert(err.message); }
  };
}
