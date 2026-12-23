import { db, auth } from "../../firebase-config.js";
import { ref, get, set } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-database.js";
import {
  createUserWithEmailAndPassword, signOut, getAuth
} from "https://www.gstatic.com/firebasejs/10.7.0/firebase-auth.js";
import { listStaff } from "../../api.js";
import { table, row, esc } from "../../components/table.js";

export function init(ctx) {
  const el = document.getElementById("page-staff");
  el.innerHTML = `
    <div class="pagehead"><div><h1>Staff accounts</h1><p class="sub">Create and manage staff</p></div></div>
    <div class="grid twocol">
      <div class="card">
        <h3 class="sectiontitle">Add staff</h3>
        <form id="staffForm" class="formgrid">
          <div class="field"><label>EMAIL *</label><input name="email" type="email" required></div>
          <div class="field"><label>DISPLAY NAME *</label><input name="name" required></div>
          <div class="field"><label>ROLE</label><select name="role"><option>Coach</option><option>Admin</option></select></div>
          <div class="field"><label>PASSWORD * (min 10)</label><input name="password" type="password" minlength="10" required></div>
          <div class="field full">
            <label><input type="checkbox" name="canRegister" checked style="width:auto"> Can register students</label>
            <label><input type="checkbox" name="canPay" checked style="width:auto"> Can enter payments</label>
          </div>
          <div class="field full"><button class="primary" type="submit">Create account</button><div id="staffMsg"></div></div>
        </form>
      </div>
      <div class="card"><h3 class="sectiontitle">Staff</h3><div id="staffTable"></div></div>
    </div>`;

  document.getElementById("staffForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());
    const msg = document.getElementById("staffMsg");
    try {
      const cred = await createUserWithEmailAndPassword(auth, f.email.trim(), f.password);
      const newUid = cred.user.uid;
      await set(ref(db, `staff/${newUid}`), {
        username: f.email.trim(), name: f.name, role: f.role,
        canRegister: f.canRegister === "on", canPay: f.canPay === "on",
        active: true, email: f.email.trim(), createdAt: Date.now()
      });
      // createUserWithEmailAndPassword signs in the new user — sign out so admin can log back in
      await signOut(auth);
      msg.innerHTML = '<div class="success">Account created. Please sign in again as admin.</div>';
      setTimeout(() => location.reload(), 2000);
    } catch (err) {
      msg.innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  });

  loadStaff();
}

async function loadStaff() {
  const staff = await listStaff();
  const html = staff.map(s => row([
    esc(s.email || s.username), esc(s.name), esc(s.role),
    s.canRegister ? "Yes" : "No", s.canPay ? "Yes" : "No",
    s.active ? "Yes" : "No"
  ]));
  document.getElementById("staffTable").innerHTML =
    table(["Email","Name","Role","Register","Payments","Active"], html);
}
