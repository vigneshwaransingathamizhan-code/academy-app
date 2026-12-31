import { table, row, money, fmtDate, esc, todayISO } from "../../components/table.js";
import { getMembershipSummaries, isPaymentActive } from "../../api.js";

export function init(ctx) {
  render(ctx);
  document.addEventListener("students:updated", () => render(ctx));
  document.addEventListener("payments:updated", () => render(ctx));
}

function render(ctx) {
  const s = ctx.state;
  const el = document.getElementById("page-dashboard");
  if (!el) return;

  const today = todayISO();
  const month = today.slice(0, 7);
  const active = s.payments.filter(isPaymentActive)
    .sort((a, b) => String(b.paymentDate || "").localeCompare(String(a.paymentDate || "")) || Number(b.createdAt || 0) - Number(a.createdAt || 0));
  const totalStudents = s.students.length;
  const memberships = getMembershipSummaries(s.students, s.payments, today);
  const activeMemberships = [...memberships.values()].filter(x => x.status === "Active").length;
  const expired = [...memberships.values()].filter(x => x.status === "Expired").length;
  const todayTotal = active.filter(p => p.paymentDate === today).reduce((a, p) => a + Number(p.amount || 0), 0);
  const monthTotal = active.filter(p => p.paymentDate?.slice(0,7) === month).reduce((a, p) => a + Number(p.amount || 0), 0);
  const allTotal = active.reduce((a, p) => a + Number(p.amount || 0), 0);
  const recent = active.slice(0, 8);

  el.innerHTML = `
    <div class="pagehead">
      <div><h1>Dashboard</h1><p class="sub">Academy fee collection overview</p></div>
      <span class="tag">${new Date().toLocaleDateString("en-IN", { dateStyle: "full" })}</span>
    </div>
    <div class="grid stats">
      <div class="card"><div class="statlabel">TOTAL STUDENTS</div><div class="statvalue">${totalStudents}</div><div class="statfoot">Registered student records</div></div>
      <div class="card"><div class="statlabel">ACTIVE MEMBERSHIPS</div><div class="statvalue">${activeMemberships}</div><div class="statfoot">Based on paid calendar-month coverage</div></div>
      <div class="card"><div class="statlabel">TODAY'S COLLECTION</div><div class="statvalue">${money(todayTotal)}</div><div class="statfoot">Payments recorded today</div></div>
      <div class="card"><div class="statlabel">THIS MONTH</div><div class="statvalue">${money(monthTotal)}</div><div class="statfoot">Current month collection</div></div>
    </div>
    <div class="grid twocol">
      <div class="card">
        <h3 class="sectiontitle">Recent payments</h3>
        ${table(["Date","Student","Amount","Mode"], recent.map(p =>
          row([fmtDate(p.paymentDate), esc(p.studentName), money(p.amount), esc(p.paymentMode)])
        ))}
      </div>
      <div class="card">
        <h3 class="sectiontitle">Membership snapshot</h3>
        <div style="display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--line)"><span class="muted">Expired memberships</span><b>${expired}</b></div>
        <div style="display:flex;justify-content:space-between;padding:12px 0"><span class="muted">All-time collection</span><b>${money(allTotal)}</b></div>
      </div>
    </div>
  `;
}
