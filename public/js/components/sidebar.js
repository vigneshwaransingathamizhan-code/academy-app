// Renders the sidebar from a MODULES registry.
// MODULES shape: [{ id, label, icon, children?: [{id,label,icon}] }]
// Adding a new module = add one entry in app.js MODULES. Nothing changes here.

export function renderSidebar(container, MODULES, showPage) {
  let html = '<div class="navlabel">WORKSPACE</div>';

  MODULES.forEach(m => {
    if (m.children && m.children.length) {
      html += `
        <div class="navgroup" data-group="${m.id}">
          <button class="navbtn navgroup-toggle" type="button">
            <span class="navicon">${m.icon || "▦"}</span>${m.label}
            <span class="navgroup-caret">▸</span>
          </button>
          <div class="navgroup-children">
            ${m.children.map(c => `
              <button class="navbtn" data-page="${c.id}" data-parent="${m.id}">
                <span class="navicon">${c.icon || "•"}</span>${c.label}
              </button>`).join("")}
          </div>
        </div>`;
    } else {
      html += `
        <button class="navbtn" data-page="${m.id}">
          <span class="navicon">${m.icon || "▦"}</span>${m.label}
        </button>`;
    }
  });

  container.innerHTML = html;

  // Group toggle
  container.querySelectorAll(".navgroup-toggle").forEach(btn => {
    btn.addEventListener("click", () => btn.closest(".navgroup").classList.toggle("open"));
  });

  // Page buttons
  container.querySelectorAll(".navbtn[data-page]").forEach(btn => {
    btn.addEventListener("click", () => showPage(btn.dataset.page));
  });

  // Hide admin-only items
  container.querySelectorAll("[data-admin-only]").forEach(el => el.classList.add("hidden"));
}

export function markActive(container, pageId) {
  container.querySelectorAll(".navbtn[data-page]").forEach(b =>
    b.classList.toggle("active", b.dataset.page === pageId)
  );
  // Auto-open parent group
  const active = container.querySelector(`.navbtn[data-page="${pageId}"]`);
  if (active && active.dataset.parent) {
    const grp = container.querySelector(`.navgroup[data-group="${active.dataset.parent}"]`);
    if (grp) grp.classList.add("open");
  }
}
