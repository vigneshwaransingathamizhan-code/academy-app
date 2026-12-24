export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}
export function formatPhones(v) {
  return String(v || "")
    .split(/[,;]+/)
    .map(x => x.trim())
    .filter(Boolean)
    .map(esc)
    .join("<br>");
}
export function money(n) { return "₹" + Number(n || 0).toLocaleString("en-IN"); }
export function fmtDate(s) { return s || "—"; }
export function table(headers, rows) {
  if (!rows.length) return '<div class="empty">No records found.</div>';
  return '<div class="tablewrap"><table><thead><tr>'
    + headers.map(h => '<th>' + h + '</th>').join("")
    + '</tr></thead><tbody>' + rows.join("") + '</tbody></table></div>';
}
export function row(cells) { return "<tr>" + cells.map(c => "<td>" + c + "</td>").join("") + "</tr>"; }
export function todayISO() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}
export const BATCHES = ["Batch A", "Batch B", "Batch C", "Batch D", "Senior", "Coach", "Discontinued"];
export const ACTIVE_BATCHES = ["Batch A", "Batch B", "Batch C", "Batch D", "Senior", "Coach"];

// Natural sort: REG-2 before REG-10
export function naturalCompare(a, b) {
  return String(a ?? "").localeCompare(String(b ?? ""), undefined, { numeric: true, sensitivity: "base" });
}
export function attachSuggestions(inputEl, getItems, onPick) {
  let box = inputEl.parentElement.querySelector(".suggestion-box");
  if (!box) {
    inputEl.parentElement.classList.add("search-wrap");
    box = document.createElement("div");
    box.className = "suggestion-box hidden";
    inputEl.parentElement.appendChild(box);
  }
  inputEl.addEventListener("input", () => {
    const q = inputEl.value.trim().toLowerCase();
    if (!q) { box.classList.add("hidden"); return; }
    const items = getItems().filter(x =>
      (x.label || "").toLowerCase().includes(q)
    ).slice(0, 10);
    if (!items.length) { box.classList.add("hidden"); return; }
    box.innerHTML = items.map((x, i) =>
      `<button type="button" data-idx="${i}">${x.label}</button>`).join("");
    box.classList.remove("hidden");
    box.querySelectorAll("button").forEach(b => b.onclick = () => {
      const item = items[Number(b.dataset.idx)];
      inputEl.value = item.label;
      box.classList.add("hidden");
      onPick(item);
    });
  });
}
