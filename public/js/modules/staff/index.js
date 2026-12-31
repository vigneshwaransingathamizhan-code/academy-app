import { db, firebaseConfig } from "../../firebase-config.js";
import { ref, onValue, set } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-database.js";
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-app.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-functions.js";
import {
  createUserWithEmailAndPassword, deleteUser, getAuth
} from "https://www.gstatic.com/firebasejs/10.7.0/firebase-auth.js";
import { listStaff, updateStaff } from "../../api.js";
import { table, row, esc } from "../../components/table.js";

export function init(ctx) {
  const el = document.getElementById("page-staff");
  el.innerHTML = `
    <div class="pagehead">
      <div><h1>Staff accounts</h1><p class="sub">Create and manage staff</p></div>
    </div>

    <div class="card" style="margin-bottom:18px">
      <h3 class="sectiontitle">Add staff</h3>
      <form id="staffForm" class="formgrid">
        <div class="field"><label>EMAIL *</label><input name="email" type="email" required></div>
        <div class="field"><label>DISPLAY NAME *</label><input name="name" required></div>
        <div class="field"><label>ROLE</label><select name="role"><option>Coach</option><option>Admin</option></select></div>
        <div class="field"><label>PASSWORD * (min 10)</label><input name="password" type="password" autocomplete="new-password" minlength="10" required></div>
        <div class="field full">
          <label><input type="checkbox" name="canRegister" checked style="width:auto"> Can register students</label>
          <label><input type="checkbox" name="canPay" checked style="width:auto"> Can enter payments</label>
          <label><input type="checkbox" name="canLoadAttendance" checked style="width:auto"> Can load attendance</label>
          <label><input type="checkbox" name="canMarkAttendance" checked style="width:auto"> Can mark attendance</label>
        </div>
        <div class="field full">
          <button class="primary" type="submit">Create account</button>
          <div id="staffMsg"></div>
        </div>
      </form>
    </div>

    <div class="card">
      <h3 class="sectiontitle">Staff</h3>
      <div id="staffTable"></div>
    </div>
  `;

  document.getElementById("staffForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());
    const msg = document.getElementById("staffMsg");
    const submitButton = e.target.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    msg.innerHTML = "";
    let secondaryApp;
    let createdUser = null;
    try {
      const email = f.email.trim().toLowerCase();
      const existingProfile = (await listStaff()).find(item =>
        String(item.email || item.username || "").trim().toLowerCase() === email
      );
      if (existingProfile) {
        throw new Error("A staff profile with this email still exists in Realtime Database. Remove that profile and its matching Firebase Authentication user before creating it again.");
      }
      secondaryApp = initializeApp(firebaseConfig, `staff-creation-${crypto.randomUUID()}`);
      const secondaryAuth = getAuth(secondaryApp);
      const cred = await createUserWithEmailAndPassword(secondaryAuth, email, f.password);
      createdUser = cred.user;

      await set(ref(db, `staff/${createdUser.uid}`), {
        username: email,
        name: f.name.trim(),
        role: f.role,
        canRegister: f.canRegister === "on",
        canPay: f.canPay === "on",
        canLoadAttendance: f.canLoadAttendance === "on",
        canMarkAttendance: f.canMarkAttendance === "on",
        active: true,
        email,
        createdAt: Date.now()
      });

      msg.innerHTML = '<div class="success">Staff account created.</div>';
      e.target.reset();
    } catch (err) {
      if (createdUser) {
        try { await deleteUser(createdUser); } catch (cleanupError) {
          console.error("Could not remove the partially created auth account", cleanupError);
        }
      }
      msg.innerHTML = '<div class="error staff-form-error">' + esc(staffCreationErrorMessage(err)) + '</div>';
    } finally {
      if (secondaryApp) await deleteApp(secondaryApp);
      submitButton.disabled = false;
    }
  });

  loadStaffRealtime(ctx);
}

function staffCreationErrorMessage(error) {
  const code = String(error?.code || "").replace(/^auth\//, "");
  if (code === "email-already-in-use") {
    return "Firebase Authentication still has a user with this email. Deleting only the staff profile in Realtime Database does not release the email. Check Firebase Console → Authentication → Users for project singathamizhansilambamacademy1. If it is already absent there, make sure the console is on this same project and reload the app.";
  }
  if (code === "invalid-email") return "Enter a valid email address.";
  if (code === "weak-password") return "Use a password with at least 10 characters.";
  if (code === "network-request-failed") return "Firebase could not be reached. Check the connection and try again.";
  return error?.message || "The staff account could not be created.";
}

function loadStaffRealtime(ctx) {
  onValue(ref(db, "staff"), snap => {
    const data = snap.val() || {};
    const staff = Object.entries(data).map(([uid, s]) => ({ uid, ...s }));
    const html = staff.map(s => row([
      esc(s.email || s.username), esc(s.name), esc(s.role),
      s.canRegister ? "Yes" : "No", s.canPay ? "Yes" : "No",
      s.canLoadAttendance ? "Yes" : "No", s.canMarkAttendance ? "Yes" : "No",
      s.active ? "Yes" : "No",
      `<button class="secondary staff-edit-btn" data-uid="${esc(s.uid)}">Edit</button>
       <button class="danger staff-del-btn" data-uid="${esc(s.uid)}" ${s.uid === ctx.state.user?.uid ? 'disabled title="You cannot delete your own account"' : ""}>Delete</button>`
    ]));
    const el = document.getElementById("staffTable");
    el.innerHTML = table(
      ["Email","Name","Role","Register","Payments","Load Att.","Mark Att.","Active","Action"], html
    );
    el.querySelectorAll(".staff-edit-btn").forEach(b => b.onclick = () => openStaffEdit(b.dataset.uid));
    el.querySelectorAll(".staff-del-btn").forEach(b => b.onclick = async () => {
      const target = staff.find(item => item.uid === b.dataset.uid);
      if (!target) return;
      openDeleteStaff(target);
    });
  });
}

function openDeleteStaff(target) {
  const email = String(target.email || target.username || "").trim();
  if (!email) {
    showToast("error", "Account email missing", "This staff profile does not have an email address to confirm.");
    return;
  }

  const modal = document.createElement("div");
  modal.className = "modalback staff-delete-backdrop";
  modal.innerHTML = `
    <section class="modal staff-delete-modal" role="dialog" aria-modal="true" aria-labelledby="staffDeleteTitle" aria-describedby="staffDeleteDescription">
      <div class="staff-delete-topline">
        <span class="staff-delete-kicker">STAFF ACCESS</span>
        <button type="button" class="modalclose staff-delete-close" aria-label="Close dialog">✕</button>
      </div>
      <div class="staff-delete-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </div>
      <h2 id="staffDeleteTitle">Delete this staff account?</h2>
      <p id="staffDeleteDescription" class="staff-delete-description">This permanently removes the Firebase sign-in and staff profile. The person will lose access, and this email can be used for another account.</p>
      <div class="staff-delete-identity">
        <div class="staff-delete-avatar">${esc(String(target.name || email).trim().charAt(0).toUpperCase())}</div>
        <div class="staff-delete-person"><strong>${esc(target.name || "Staff member")}</strong><span>${esc(email)}</span></div>
        <span class="staff-delete-role">${esc(target.role || "Coach")}</span>
      </div>
      <label class="staff-delete-confirm-label" for="staffDeleteEmailCheck">Type the email address to confirm</label>
      <input id="staffDeleteEmailCheck" class="staff-delete-confirm-input" type="text" autocomplete="off" spellcheck="false" placeholder="${esc(email)}">
      <div id="staffDeleteStatus" class="staff-delete-status" role="status" aria-live="polite"></div>
      <div class="staff-delete-actions">
        <button type="button" class="secondary" id="cancelStaffDelete">Keep account</button>
        <button type="button" class="staff-delete-submit" id="confirmStaffDelete" disabled>
          <span class="staff-delete-submit-icon">⌫</span> Delete account
        </button>
      </div>
    </section>`;
  document.getElementById("modalRoot").appendChild(modal);

  const input = modal.querySelector("#staffDeleteEmailCheck");
  const confirmButton = modal.querySelector("#confirmStaffDelete");
  const cancelButton = modal.querySelector("#cancelStaffDelete");
  const status = modal.querySelector("#staffDeleteStatus");
  let busy = false;
  const close = () => {
    if (busy) return;
    window.removeEventListener("keydown", onKeyDown);
    modal.remove();
  };
  const onKeyDown = event => {
    if (event.key === "Escape") close();
  };
  input.addEventListener("input", () => {
    confirmButton.disabled = input.value.trim().toLowerCase() !== email.toLowerCase() || busy;
  });
  modal.querySelector(".staff-delete-close").onclick = close;
  cancelButton.onclick = close;
  modal.addEventListener("click", event => {
    if (event.target === modal) close();
  });
  window.addEventListener("keydown", onKeyDown);
  input.focus();

  confirmButton.onclick = async () => {
    if (confirmButton.disabled || busy) return;
    busy = true;
    input.disabled = true;
    cancelButton.disabled = true;
    modal.querySelector(".staff-delete-close").disabled = true;
    confirmButton.disabled = true;
    confirmButton.innerHTML = '<span class="staff-delete-spinner"></span> Deleting account…';
    status.className = "staff-delete-status";
    status.textContent = "Removing sign-in and staff access securely.";
    try {
      const deleteAccount = httpsCallable(getFunctions(), "deleteStaffAccount");
      await deleteAccount({ uid: target.uid });
      busy = false;
      window.removeEventListener("keydown", onKeyDown);
      modal.remove();
      showToast("success", "Staff account deleted", `${email} no longer has access.`);
    } catch (err) {
      busy = false;
      input.disabled = false;
      cancelButton.disabled = false;
      modal.querySelector(".staff-delete-close").disabled = false;
      confirmButton.innerHTML = '<span class="staff-delete-submit-icon">⌫</span> Delete account';
      confirmButton.disabled = input.value.trim().toLowerCase() !== email.toLowerCase();
      status.className = "staff-delete-status is-error";
      status.textContent = staffDeletionErrorMessage(err, email);
    }
  };
}

function staffDeletionErrorMessage(error, email) {
  const code = String(error?.code || "").replace(/^functions\//, "");
  if (code === "internal") {
    return error.message && error.message !== "internal"
      ? error.message
      : "The server could not delete this account. Check that the staff deletion function is deployed and has Firebase Authentication Admin permission.";
  }
  if (code === "not-found") {
    return `In-site deletion needs Firebase Blaze, and this project is not on that plan. To delete now, run: npm run staff:delete -- ${email}`;
  }
  if (code === "unavailable" || code === "deadline-exceeded") return "Firebase is temporarily unavailable. Try again in a moment.";
  return error?.message || "The account could not be deleted. Please try again.";
}

function showToast(kind, title, message) {
  const toast = document.createElement("div");
  toast.className = `app-toast app-toast-${kind}`;
  toast.setAttribute("role", kind === "error" ? "alert" : "status");
  toast.innerHTML = `
    <span class="app-toast-mark" aria-hidden="true">${kind === "success" ? "✓" : "!"}</span>
    <span class="app-toast-copy"><strong>${esc(title)}</strong><span>${esc(message)}</span></span>
    <button type="button" aria-label="Dismiss notification">✕</button>`;
  document.body.appendChild(toast);
  const dismiss = () => {
    toast.classList.add("is-leaving");
    setTimeout(() => toast.remove(), 180);
  };
  toast.querySelector("button").onclick = dismiss;
  setTimeout(dismiss, 5000);
}

async function openStaffEdit(uid) {
  const staffList = await listStaff();
  const s = staffList.find(x => x.uid === uid);
  if (!s) return;
  const modal = document.createElement("div");
  modal.className = "modalback";
  modal.innerHTML = `
    <div class="modal">
      <div class="modalhead"><div><h2>Edit staff</h2></div><button class="modalclose">✕</button></div>
      <form id="staffEditForm" class="formgrid">
        <div class="field full"><label>DISPLAY NAME *</label><input name="name" required value="${esc(s.name)}"></div>
        <div class="field"><label>ROLE</label><select name="role">
          <option ${s.role==="Coach"?"selected":""}>Coach</option>
          <option ${s.role==="Admin"?"selected":""}>Admin</option>
        </select></div>
        <div class="field"><label>ACTIVE</label><select name="active">
          <option value="true" ${s.active?"selected":""}>Yes</option>
          <option value="false" ${!s.active?"selected":""}>No</option>
        </select></div>
        <div class="field full">
          <label><input type="checkbox" name="canRegister" ${s.canRegister?"checked":""} style="width:auto"> Can register students</label>
          <label><input type="checkbox" name="canPay" ${s.canPay?"checked":""} style="width:auto"> Can enter payments</label>
          <label><input type="checkbox" name="canLoadAttendance" ${s.canLoadAttendance?"checked":""} style="width:auto"> Can load attendance</label>
          <label><input type="checkbox" name="canMarkAttendance" ${s.canMarkAttendance?"checked":""} style="width:auto"> Can mark attendance</label>
        </div>
        <div class="field full"><div id="staffEditMsg"></div>
          <div class="modalactions">
            <button type="button" class="secondary" id="staffEditCancel">Cancel</button>
            <button type="submit" class="primary">Save</button>
          </div>
        </div>
      </form>
    </div>`;
  document.getElementById("modalRoot").appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector(".modalclose").onclick = close;
  document.getElementById("staffEditCancel").onclick = close;
  document.getElementById("staffEditForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());
    try {
      await updateStaff(uid, {
        name: f.name,
        role: f.role,
        active: f.active === "true",
        canRegister: f.canRegister === "on",
        canPay: f.canPay === "on",
        canLoadAttendance: f.canLoadAttendance === "on",
        canMarkAttendance: f.canMarkAttendance === "on",
      });
      close();
    } catch (err) {
      document.getElementById("staffEditMsg").innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  });
}
