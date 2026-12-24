import { login, logout, onUserChange } from "./auth.js";
import { listenStaffProfile, listenStudents, listenPayments, getPlansOnce } from "./api.js";
import { renderSidebar, markActive } from "./components/sidebar.js";

import * as Dashboard from "./modules/dashboard/index.js";
import * as Students from "./modules/students/index.js";
import * as CollectFee from "./modules/fee/collect-fee/index.js";
import * as PaymentHistory from "./modules/fee/payment-history/index.js";
import * as AnnualTracker from "./modules/fee/annual-tracker/index.js";
import * as Staff from "./modules/staff/index.js";
import * as Password from "./modules/password/index.js";
import * as AttendanceLoad from "./modules/attendance/load/index.js";
import * as AttendanceMark from "./modules/attendance/mark/index.js";
import * as AttendanceHistory from "./modules/attendance/history/index.js";
import * as AttendanceReports from "./modules/attendance/reports/index.js";
import * as FeePlans from "./modules/fee/plans/index.js";
/* ---------- MODULE REGISTRY ---------- */
// To add a new module:
//   1. Create public/js/modules/<name>/index.js exporting init(ctx)
//   2. Import it above
//   3. Add an entry here
//   4. Add <section id="page-<id>" class="page hidden"></section> in index.html
export const MODULES = [
  { id: "dashboard", label: "Dashboard", icon: "▦", page: Dashboard },
  { id: "students",  label: "Students",  icon: "♙", page: Students },
  { id: "attendance", label: "Attendance", icon: "✓", children: [
      { id: "attendance-load",    label: "Load Attendance",    icon: "＋", page: AttendanceLoad },
      { id: "attendance-mark",    label: "Mark Attendance",    icon: "✓", page: AttendanceMark },
      { id: "attendance-history", label: "Attendance History", icon: "▤", page: AttendanceHistory },
      { id: "attendance-reports", label: "Attendance Reports", icon: "▦", page: AttendanceReports }
  ]},
  { id: "fee", label: "Fee", icon: "₹", children: [
      { id: "collect-fee",     label: "Collect Fee",        icon: "＋", page: CollectFee },
      { id: "fee-plans",       label: "Fee Plans",          icon: "⚙", page: FeePlans },
      { id: "payment-history", label: "Payment History",    icon: "▤", page: PaymentHistory },
      { id: "annual-tracker",  label: "Annual Fee Tracker", icon: "▦", page: AnnualTracker }
  ]},
  { id: "staff",    label: "Staff Accounts",  icon: "♧", adminOnly: true, page: Staff },
  { id: "password", label: "Change Password", icon: "⚿", page: Password }
];

/* ---------- SHARED STATE ---------- */
export const state = {
  user: null,
  staff: null,
  students: [],
  payments: [],
  plans: [],
  pageInits: {}      // id → init function
};

const $ = id => document.getElementById(id);

/* ---------- ROUTER ---------- */
let currentPage = null;

export function showPage(pageId) {
  // Find the page module (could be nested inside a group)
  let pageModule = null;
  for (const m of MODULES) {
    if (m.id === pageId && m.page) pageModule = m.page;
    if (m.children) {
      const c = m.children.find(x => x.id === pageId);
      if (c && c.page) pageModule = c.page;
    }
  }
  if (!pageModule) { console.warn("Unknown page:", pageId); return; }

  document.querySelectorAll(".page").forEach(p => p.classList.add("hidden"));
  const target = $("page-" + pageId);
  if (target) target.classList.remove("hidden");

  markActive($("sidebar"), pageId);

  // Lazy-init the page once
  if (!state.pageInits[pageId]) {
    state.pageInits[pageId] = true;
    try { pageModule.init({ state, showPage, currentUserName, currentRole, onPageChange }); }
    catch (e) { console.error("Init failed for", pageId, e); }
  }

  currentPage = pageId;
  // Notify the active page it's now visible
  document.dispatchEvent(new CustomEvent("page:shown", { detail: { pageId } }));
}

function onPageChange(pageId) { showPage(pageId); }

export function currentUserName() {
  return state.staff ? (state.staff.username || state.staff.name || state.user.email) : "";
}
export function currentRole() {
  return state.staff ? state.staff.role : "";
}

/* ---------- LOGIN / LOGOUT ---------- */
$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("loginError").textContent = "";
  try {
    await login($("loginEmail").value.trim(), $("loginPass").value);
  } catch {
    $("loginError").textContent = "Invalid email or password.";
  }
});
$("logoutBtn").onclick = async () => { await logout(); location.reload(); };

/* ---------- AUTH GATE ---------- */
onUserChange(async user => {
  if (!user) {
    $("loginView").classList.remove("hidden");
    $("appView").classList.add("hidden");
    return;
  }
     state.user = user;
  listenStaffProfile(user.uid, async staff => {
    if (!staff || staff.active === false) {
      await logout();
      $("loginError").textContent = "Your account is inactive. Contact the administrator.";
      return;
    }
    state.staff = { uid: user.uid, ...staff };
    $("loginView").classList.add("hidden");
    $("appView").classList.remove("hidden");
    $("userLabel").textContent = `${staff.name || user.email} · ${staff.role || "Coach"}`;

    document.querySelectorAll(".admin-only").forEach(el =>
      el.classList.toggle("hidden", staff.role !== "Admin")
    );

    if (!state.booted) {
      state.booted = true;

      renderSidebar($("sidebar"), MODULES, showPage);
      if (staff.role !== "Admin") {
        $("sidebar").querySelectorAll('[data-page="staff"]').forEach(el => el.classList.add("hidden"));
      }

      let studentsLoaded = false, paymentsLoaded = false;
      const maybeShow = () => {
        if (studentsLoaded && paymentsLoaded) showPage("dashboard");
      };

      listenStudents(list => {
        state.students = list;
        studentsLoaded = true;
        document.dispatchEvent(new CustomEvent("students:updated"));
        maybeShow();
      });
      listenPayments(list => {
        state.payments = list;
        paymentsLoaded = true;
        document.dispatchEvent(new CustomEvent("payments:updated"));
        maybeShow();
      });
      state.plans = await getPlansOnce();
      document.dispatchEvent(new CustomEvent("app:ready"));
    }
  });

  $("loginView").classList.add("hidden");
  $("appView").classList.remove("hidden");
  $("userLabel").textContent = `${staff.name || user.email} · ${staff.role || "Coach"}`;

  // Hide admin-only sidebar entries
  document.querySelectorAll(".admin-only").forEach(el =>
    el.classList.toggle("hidden", staff.role !== "Admin")
  );

  // Render sidebar
  renderSidebar($("sidebar"), MODULES, showPage);
  if (staff.role !== "Admin") {
    $("sidebar").querySelectorAll('[data-page="staff"]').forEach(el => el.classList.add("hidden"));
  }

   // Wait for first data snapshot before showing dashboard
  let studentsLoaded = false, paymentsLoaded = false;
  function maybeShow() {
    if (studentsLoaded && paymentsLoaded && !state.booted) {
      state.booted = true;
      showPage("dashboard");
    }
  }

  listenStudents(list => {
    state.students = list;
    studentsLoaded = true;
    document.dispatchEvent(new CustomEvent("students:updated"));
    maybeShow();
  });

  listenPayments(list => {
    state.payments = list;
    paymentsLoaded = true;
    document.dispatchEvent(new CustomEvent("payments:updated"));
    maybeShow();
  });

  state.plans = await getPlansOnce();
  document.dispatchEvent(new CustomEvent("app:ready"));

  // Default page
  showPage("dashboard");
});
