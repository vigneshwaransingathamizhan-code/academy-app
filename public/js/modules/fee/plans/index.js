import { getAllPlansOnce, savePlan, deletePlan } from "../../../api.js";
import { table, row, esc, money, BATCHES } from "../../../components/table.js";

export function init(ctx) {
  const canManagePlans = ctx.currentRole() === "Admin" || ctx.state.staff?.canManageFees === true;
  const el = document.getElementById("page-fee-plans");
  el.innerHTML = `
    <div class="pagehead"><div><h1>Fee Plans</h1><p class="sub">Add, edit, or remove fee structure plans</p></div>
      <button class="primary" id="showPlanForm">＋ Add plan</button>
    </div>
    <div id="planFormCard" class="card hidden" style="margin-bottom:18px">
      <h3 class="sectiontitle" id="planFormTitle">Add fee plan</h3>
      <form id="planForm" class="formgrid">
        <input type="hidden" name="originalId">
        <div class="field"><label>PLAN ID *</label><input name="planId" required placeholder="e.g. CH-3M"></div>
        <div class="field"><label>PLAN NAME *</label><input name="name" required></div>
        <div class="field"><label>DURATION (MONTHS) *</label><input name="durationMonths" type="number" min="0" max="120" required></div>
        <div class="field"><label>CATEGORY *</label>
          <select name="category"><option>All</option><option>Children</option><option>Adult</option></select>
        </div>
        <div class="field"><label>AMOUNT (₹)</label><input name="amount" type="number" min="0" step="0.01"></div>
        <div class="field"><label>ACTIVE</label>
          <select name="active"><option value="true">Yes</option><option value="false">No</option></select>
        </div>
        <div class="field full actions">
          <button class="primary" type="submit">Save plan</button>
          <button class="secondary" type="button" id="cancelPlan">Cancel</button>
        </div>
      </form>
      <div id="planMsg"></div>
    </div>
    <div class="card" id="plansTable"></div>
  `;

  document.getElementById("showPlanForm").classList.toggle("hidden", !canManagePlans);
  document.getElementById("showPlanForm").onclick = () => openForm();
  document.getElementById("cancelPlan").onclick = () => {
    document.getElementById("planFormCard").classList.add("hidden");
    document.getElementById("planForm").reset();
  };

  document.getElementById("planForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());
    const oldId = f.originalId;
    try {
      await savePlan(f.planId, {
        name: f.name,
        durationMonths: Number(f.durationMonths),
        category: f.category,
        amount: Number(f.amount || 0),
        active: f.active === "true"
      }, oldId);
      document.getElementById("planFormCard").classList.add("hidden");
      await refreshPlans(ctx, canManagePlans);
    } catch (err) {
      document.getElementById("planMsg").innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  });

  refreshPlans(ctx, canManagePlans);
}

async function refreshPlans(ctx, canManagePlans) {
  const plans = await getAllPlansOnce();
  ctx.state.plans = plans.filter(p => p.active !== false);
  document.dispatchEvent(new CustomEvent("plans:updated"));
  const el = document.getElementById("plansTable");
  const headers = ["Plan ID","Name","Months","Category","Amount","Active"];
  if (canManagePlans) headers.push("Action");
  const html = plans.map(p => row([
    esc(p.planId), esc(p.name), p.durationMonths, esc(p.category),
    money(p.amount), p.active !== false ? "Yes" : "No",
    ...(canManagePlans ? [`<button class="secondary plan-edit-btn" data-id="${esc(p.planId)}">Edit</button>
     <button class="danger plan-del-btn" data-id="${esc(p.planId)}">Delete</button>`] : [])
  ]));
  el.innerHTML = table(headers, html);
  el.querySelectorAll(".plan-edit-btn").forEach(b => b.onclick = () => openForm(b.dataset.id));
  el.querySelectorAll(".plan-del-btn").forEach(b => b.onclick = async () => {
    if (!confirm("Delete plan " + b.dataset.id + "?")) return;
    try {
      await deletePlan(b.dataset.id);
      await refreshPlans(ctx, canManagePlans);
    } catch (err) {
      alert(err.message);
    }
  });
}

async function openForm(planId) {
  const plans = await getAllPlansOnce();
  const p = plans.find(x => x.planId === planId);
  const f = document.getElementById("planForm");
  f.reset();
  f.elements.originalId.value = p ? p.planId : "";
  f.elements.planId.value = p ? p.planId : "";
  f.elements.name.value = p ? p.name : "";
  f.elements.durationMonths.value = p ? p.durationMonths : 1;
  f.elements.category.value = p ? p.category : "Children";
  f.elements.amount.value = p ? p.amount : 0;
  f.elements.active.value = p ? String(p.active !== false) : "true";
  document.getElementById("planFormTitle").textContent = p ? "Edit fee plan" : "Add fee plan";
  document.getElementById("planFormCard").classList.remove("hidden");
}
