import { db, firebaseConfig } from "../../firebase-config.js";
import { ref, onValue, set } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-database.js";
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-app.js";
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
          <label><input type="checkbox" name="canManageFees" style="width:auto"> Can manage fee plans</label>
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
      secondaryApp = initializeApp(firebaseConfig, `staff-creation-${crypto.randomUUID()}`);
      const secondaryAuth = getAuth(secondaryApp);
      const cred = await createUserWithEmailAndPassword(secondaryAuth, f.email.trim(), f.password);
      createdUser = cred.user;

      await set(ref(db, `staff/${createdUser.uid}`), {
        username: f.email.trim(),
        name: f.name,
        role: f.role,
        canRegister: f.canRegister === "on",
        canPay: f.canPay === "on",
        canLoadAttendance: f.canLoadAttendance === "on",
        canMarkAttendance: f.canMarkAttendance === "on",
        canManageFees: f.canManageFees === "on",
        active: true,
        email: f.email.trim(),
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
      msg.innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    } finally {
      if (secondaryApp) await deleteApp(secondaryApp);
      submitButton.disabled = false;
    }
  });

  loadStaffRealtime();
}

function loadStaffRealtime() {
  onValue(ref(db, "staff"), snap => {
    const data = snap.val() || {};
    const staff = Object.entries(data).map(([uid, s]) => ({ uid, ...s }));
    const html = staff.map(s => row([
      esc(s.email || s.username), esc(s.name), esc(s.role),
      s.canRegister ? "Yes" : "No", s.canPay ? "Yes" : "No",
      s.canLoadAttendance ? "Yes" : "No", s.canMarkAttendance ? "Yes" : "No",
      s.active ? "Yes" : "No",
      `<button class="secondary staff-edit-btn" data-uid="${esc(s.uid)}">Edit</button>
       <button class="danger staff-del-btn" data-uid="${esc(s.uid)}">Delete</button>`
    ]));
    const el = document.getElementById("staffTable");
    el.innerHTML = table(
      ["Email","Name","Role","Register","Payments","Load Att.","Mark Att.","Active","Action"], html
    );
    el.querySelectorAll(".staff-edit-btn").forEach(b => b.onclick = () => openStaffEdit(b.dataset.uid));
    el.querySelectorAll(".staff-del-btn").forEach(b => b.onclick = async () => {
      const target = staff.find(item => item.uid === b.dataset.uid);
      if (!target) return;
      alert(`To delete this staff account and free its email, run this in the project folder:\n\nnpm run staff:delete -- ${target.email || target.username}`);
    });
  });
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
          <label><input type="checkbox" name="canManageFees" ${s.canManageFees?"checked":""} style="width:auto"> Can manage fee plans</label>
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
        canManageFees: f.canManageFees === "on"
      });
      close();
    } catch (err) {
      document.getElementById("staffEditMsg").innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  });
}
