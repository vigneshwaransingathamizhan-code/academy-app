import { addPayment, computeCoverage, getMembershipSummary } from "../../../api.js";
import { esc, money, todayISO } from "../../../components/table.js";

let selectedCategory = "";

export function init(ctx) {
  const el = document.getElementById("page-collect-fee");
  if (ctx.currentRole() !== "Admin" && ctx.state.staff?.canPay !== true) {
    el.innerHTML = '<div class="pagehead"><div><h1>Collect fee</h1><p class="sub">Record a payment</p></div></div><div class="notice">Your account does not have permission to record payments.</div>';
    return;
  }
  el.innerHTML = `
    <div class="pagehead"><div><h1>Collect fee</h1><p class="sub">Record a payment</p></div></div>
    <div class="notice">Choose a student and plan. Amount auto-fills; edit for discount.</div>
    <div class="card">
      <form id="paymentForm" class="formgrid">
        <div class="field full"><label>FIND STUDENT *</label>
          <input id="paymentStudentSearch" placeholder="Type registration number, name or phone" autocomplete="off">
          <div id="studentSuggestions" class="card hidden" style="padding:0;max-height:210px;overflow:auto"></div>
        </div>
        <div class="field"><label>REGISTRATION NUMBER</label><input id="payRegNo" readonly></div>
        <div class="field"><label>SELECTED STUDENT</label><input id="payStudentName" readonly></div>
        <div class="field"><label>FEE PLAN *</label><select id="payPlan" required><option value="">Select plan</option></select></div>
        <div class="field"><label>PAYMENT DATE *</label><input id="payDate" type="date" required></div>
        <div class="field"><label>AMOUNT (₹)</label><input id="payAmount" type="number" min="1" step="0.01" required></div>
        <div class="field"><label>PAYMENT MODE *</label>
          <select id="payMode" required>
            <option value="">Select mode</option>
            <option>Cash</option><option>GPay</option><option>PhonePe</option>
            <option>Paytm</option><option>Bank Transfer</option><option>Other</option>
          </select>
        </div>
        <div class="field full"><label>NOTES</label><textarea id="payNotes" rows="2"></textarea></div>
        <div class="field full">
          <button class="primary" id="recordPaymentBtn" type="submit">Record payment</button>
          <div id="paymentMsg"></div>
        </div>
      </form>
    </div>`;

  document.getElementById("payDate").value = todayISO();
  populatePlans(ctx);

  document.getElementById("paymentStudentSearch").addEventListener("input", () => {
    const q = document.getElementById("paymentStudentSearch").value.toLowerCase();
    const found = ctx.state.students.filter(s =>
      (s.regNo + " " + s.name + " " + s.mobile).toLowerCase().includes(q)
    ).slice(0, 12);
    const box = document.getElementById("studentSuggestions");
    box.classList.toggle("hidden", !q || !found.length);
    box.innerHTML = found.map(s => `
      <button type="button" class="navbtn" style="border-radius:0;border-bottom:1px solid var(--line)" data-reg="${esc(s.regNo)}">
        <b>${esc(s.regNo)}</b> · ${esc(s.name)} <span class="muted">(${esc(s.batch||"")})</span>
      </button>`).join("");
    box.querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        const s = ctx.state.students.find(x => x.regNo === b.dataset.reg);
        selectedCategory = s.category || "";
        document.getElementById("payRegNo").value = s.regNo;
        document.getElementById("payStudentName").value = s.name;
        document.getElementById("paymentStudentSearch").value = s.regNo + " · " + s.name;
        box.classList.add("hidden");
        populatePlans(ctx, selectedCategory);
      };
    });
  });

  document.getElementById("payPlan").onchange = () => {
    const p = ctx.state.plans.find(x => x.planId === document.getElementById("payPlan").value);
    document.getElementById("payAmount").value = p && p.amount > 0 ? p.amount : "";
  };

  document.getElementById("paymentForm").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = document.getElementById("recordPaymentBtn");
    btn.disabled = true; btn.textContent = "Processing…";
    document.getElementById("paymentMsg").textContent = "";
    try {
      const regNo = document.getElementById("payRegNo").value;
      const planId = document.getElementById("payPlan").value;
      const paymentDate = document.getElementById("payDate").value;
      const mode = document.getElementById("payMode").value;
      const notes = document.getElementById("payNotes").value;
      const amount = Number(document.getElementById("payAmount").value);

      const student = ctx.state.students.find(s => s.regNo === regNo);
      if (!student) throw new Error("Select a student.");
      const plan = ctx.state.plans.find(p => p.planId === planId);
      if (!plan) throw new Error("Select a plan.");

      const currentMembership = getMembershipSummary(student, ctx.state.payments);
      const coverage = computeCoverage(paymentDate, plan.durationMonths, ctx.state.payments, regNo, currentMembership.expiry);

      await addPayment({
        paymentDate, regNo, studentName: student.name,
        planId, planName: plan.name, durationMonths: plan.durationMonths,
        amount, paymentMode: mode, receivedBy: ctx.currentUserName(),
        membershipStart: coverage.start, membershipEnd: coverage.end,
        notes
      });

      document.getElementById("paymentMsg").innerHTML = '<div class="success">Payment recorded: ' + money(amount) + '</div>';
      e.target.reset();
      document.getElementById("payDate").value = todayISO();
    } catch (err) {
      document.getElementById("paymentMsg").innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    } finally {
      btn.disabled = false; btn.textContent = "Record payment";
    }
  });

  document.addEventListener("app:ready", () => populatePlans(ctx, selectedCategory));
  document.addEventListener("plans:updated", () => populatePlans(ctx, selectedCategory));
}

function populatePlans(ctx, category) {
  const sel = document.getElementById("payPlan");
  if (!sel) return;
  const available = category
    ? ctx.state.plans.filter(p => p.category === "All" || p.category === category)
    : ctx.state.plans;
  sel.innerHTML = '<option value="">Select plan</option>' + available.map(p =>
    `<option value="${esc(p.planId)}">${esc(p.name)} · ${p.amount > 0 ? money(p.amount) : "Enter amount"}</option>`
  ).join("");
}
