import { auth } from "../../../firebase-config.js";
import {
  updatePassword, reauthenticateWithCredential, EmailAuthProvider
} from "https://www.gstatic.com/firebasejs/10.7.0/firebase-auth.js";
import { esc } from "../../../components/table.js";

export function init(ctx) {
  const el = document.getElementById("page-password");
  el.innerHTML = `
    <div class="pagehead"><div><h1>Change password</h1><p class="sub">Update your own password</p></div></div>
    <div class="card" style="max-width:520px">
      <form id="passwordForm" class="formgrid">
        <div class="field full"><label>CURRENT PASSWORD</label><input name="oldPassword" type="password" required></div>
        <div class="field full"><label>NEW PASSWORD (min 10)</label><input name="newPassword" type="password" minlength="10" required></div>
        <div class="field full"><button class="primary" type="submit">Update password</button><div id="passwordMsg"></div></div>
      </form>
    </div>`;

  document.getElementById("passwordForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());
    const msg = document.getElementById("passwordMsg");
    try {
      const user = auth.currentUser;
      const cred = EmailAuthProvider.credential(user.email, f.oldPassword);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, f.newPassword);
      msg.innerHTML = '<div class="success">Password updated.</div>';
      e.target.reset();
    } catch (err) {
      msg.innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  });
}
