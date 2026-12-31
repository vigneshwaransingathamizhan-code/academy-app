import { login, logout, onUserChange } from "./auth.js";
import { listenStaffProfile, listenStudents, listenPayments, getPlansOnce } from "./api.js";
import { renderSidebar, markActive } from "./components/sidebar.js";

import * as FeeRegister from "./modules/fee/fee-register/index.js";
import * as Dashboard from "./modules/dashboard/index.js";
import * as Students from "./modules/students/index.js";
import * as StudentHistory from "./modules/students/history/index.js";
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
  { id: "student-management", label: "Students", icon: "♙", children: [
      { id: "students", label: "Student Records", icon: "▤", page: Students },
      { id: "student-history", label: "Student History", icon: "H", adminOnly: true, page: StudentHistory }
  ]},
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
      { id: "annual-tracker",  label: "Annual Fee Tracker", icon: "▦", page: AnnualTracker },
      { id: "fee-register", label: "Fee Register", icon: "▤", page: FeeRegister }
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
$("logoutBtn").onclick = async () => {
  localStorage.removeItem("academyAuthSession");
  $("loginError").textContent = "You have signed out.";
  await logout();
};

/* ---------- AUTH GATE ---------- */
onUserChange(async user => {
  if (!user) {
    $("authLoading").classList.add("hidden");
    const sessionWasActive = localStorage.getItem("academyAuthSession") === "active";
    localStorage.removeItem("academyAuthSession");
    $("loginView").classList.remove("hidden");
    $("appView").classList.add("hidden");
    if (sessionWasActive) {
      $("loginError").textContent = "Your sign-in session has ended. Please sign in again.";
    }
    return;
  }
  localStorage.setItem("academyAuthSession", "active");
  state.user = user;
  $("authLoading").querySelector("h1").textContent = "Checking staff access";
  $("authLoading").querySelector(".sub").textContent = "Your sign-in is restored. Loading your account…";
  listenStaffProfile(user.uid, async staff => {
    if (!staff || staff.active === false) {
      localStorage.removeItem("academyAuthSession");
      await logout();
      $("authLoading").classList.add("hidden");
      $("loginView").classList.remove("hidden");
      $("loginError").textContent = "Your account is inactive. Contact the administrator.";
      return;
    }
    state.staff = { uid: user.uid, ...staff };
    $("authLoading").classList.add("hidden");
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
        $("sidebar").querySelectorAll('[data-page="staff"],[data-page="student-history"]').forEach(el => el.classList.add("hidden"));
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
});

