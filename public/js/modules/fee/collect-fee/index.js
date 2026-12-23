import { db } from "../../firebase-config.js";
import { ref, get, set } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-database.js";
import { esc } from "../../components/table.js";

export function init(ctx) {
  const el = document.getElementById("page-settings");
  el.innerHTML = `
    <div class="pagehead"><div><h1>Settings</h1><p class="sub">Academy configuration</p></div></div>
    <div class="card" style="max-width:640px">
      <form id="settingsForm" class="formgrid">
        <div class="field full"><label>ACADEMY NAME</label><input name="academyName" required></div>
        <div class="field"><label>RECEIPT PREFIX</label><input name="receiptPrefix" required placeholder="SSA"></div>
        <div class="field"><label>CURRENCY SYMBOL</label><input name="currency" required placeholder="₹"></div>
        <div class="field full"><button class="primary" type="submit">Save settings</button><div id="settingsMsg"></div></div>
      </form>
    </div>`;

  loadSettings();

  document.getElementById("settingsForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());
    try {
      await set(ref(db, "settings"), {
        academyName: f.academyName,
        receiptPrefix: f.receiptPrefix,
        currency: f.currency
      });
      document.getElementById("settingsMsg").innerHTML = '<div class="success">Settings saved.</div>';
    } catch (err) {
      document.getElementById("settingsMsg").innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  });
}

async function loadSettings() {
  const data = (await get(ref(db, "settings"))).val() || {};
  const f = document.getElementById("settingsForm");
  if (!f) return;
  f.elements.academyName.value = data.academyName || "Singathamizhan Silambam Academy";
  f.elements.receiptPrefix.value = data.receiptPrefix || "SSA";
  f.elements.currency.value = data.currency || "₹";
}
