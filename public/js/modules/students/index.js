import { addStudent, updateStudent } from "../../api.js";
import { table, row, esc, fmtDate } from "../../components/table.js";

export function init(ctx) {
  const el = document.getElementById("page-students");
  el.innerHTML = `
    <div class="pagehead">
      <div><h1>Students</h1><p class="sub">Search and register academy students</p></div>
      <button class="primary" id="showStudentForm">＋ Add student</button>
    </div>
    <div id="studentFormCard" class="card hidden" style="margin-bottom:18px">
      <h3 class="sectiontitle">Register new student</h3>
      <form id="studentForm" class="formgrid">
        <div class="field"><label>REGISTRATION NUMBER *</label><input name="regNo" required placeholder="e.g. SSA001"></div>
        <div class="field"><label>STUDENT NAME *</label><input name="name" required></div>
        <div class="field"><label>SERIAL NUMBER</label><input name="serialNumber"></div>
        <div class="field"><label>CATEGORY *</label><select name="category" required><option value="">Select</option><option>Children</option><option>Adult</option></select></div>
        <div class="field"><label>BATCH</label><input name="batch" placeholder="A / B / C / D"></div>
        <div class="field"><label>MOBILE NUMBER *</label><input name="mobile" required inputmode="tel"></div>
        <div class="field"><label>WHATSAPP NUMBER</label><input name="whatsapp" inputmode="tel"></div>
        <div class="field"><label>ADDITIONAL PHONE NUMBERS</label><textarea name="additionalPhones" rows="2"></textarea></div>
        <div class="field"><label>DATE OF BIRTH</label><input name="dob" type="date"></div>
        <div class="field"><label>GENDER</label><select name="gender"><option value="">Select</option><option>MALE</option><option>FEMALE</option><option>OTHER</option></select></div>
        <div class="field full"><label>REMARKS</label><textarea name="remarks" rows="2"></textarea></div>
        <div class="field"><label>JOINING DATE</label><input name="joiningDate" type="date"></div>
        <div class="field full actions"><button class="primary" type="submit">Save student</button><button class="secondary" type="button" id="cancelStudent">Cancel</button></div>
      </form>
      <div id="studentMsg"></div>
    </div>
    <div class="toolbar"><input id="studentSearch" placeholder="Search name, Reg No or phone"><span class="muted" id="studentCount"></span></div>
    <div class="card" id="studentsTable"></div>
  `;

  document.getElementById("showStudentForm").onclick = () =>
    document.getElementById("studentFormCard").classList.toggle("hidden");
  document.getElementById("cancelStudent").onclick = () => {
    document.getElementById("studentFormCard").classList.add("hidden");
    document.getElementById("studentForm").reset();
  };
  document.getElementById("studentForm").addEventListener("submit", async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    try {
      await addStudent(data.regNo.trim(), data);
      e.target.reset();
      document.getElementById("studentFormCard").classList.add("hidden");
      document.getElementById("studentMsg").innerHTML = '<div class="success">Student registered.</div>';
    } catch (err) {
      document.getElementById("studentMsg").innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  });
  document.getElementById("studentSearch").addEventListener("input", () => render(ctx));
  document.addEventListener("students:updated", () => render(ctx));
  render(ctx);
}

function render(ctx) {
  const el = document.getElementById("studentsTable");
  if (!el) return;
  const q = (document.getElementById("studentSearch")?.value || "").toLowerCase();
  const list = ctx.state.students.filter(s =>
    (s.regNo + " " + s.name + " " + s.mobile).toLowerCase().includes(q)
  );
  document.getElementById("studentCount").textContent = list.length + " shown";

  const headers = ["S. No.","Reg No","Student","Phone","DOB","Joining","Gender","Batch","Remarks","Coverage Until","Status"];
  const isAdmin = ctx.currentRole() === "Admin";
  if (isAdmin) headers.push("Action");

  const rows = list.map(s => {
    const cells = [
      esc(s.serialNumber), esc(s.regNo), esc(s.name), esc(s.mobile),
      fmtDate(s.dob), fmtDate(s.joiningDate), esc(s.gender), esc(s.batch), esc(s.remarks),
      fmtDate(s.currentExpiry), '<span class="tag">' + esc(s.membershipStatus || "Not Started") + '</span>'
    ];
    if (isAdmin) cells.push(`<button class="secondary student-edit-btn" data-reg="${esc(s.regNo)}">Edit</button>`);
    return row(cells);
  });

  el.innerHTML = table(headers, rows);
  el.querySelectorAll(".student-edit-btn").forEach(b =>
    b.onclick = () => openEdit(ctx, b.dataset.reg)
  );
}

function openEdit(ctx, regNo) {
  const s = ctx.state.students.find(x => x.regNo === regNo);
  if (!s) return;
  const modal = document.createElement("div");
  modal.className = "modalback";
  modal.innerHTML = `
    <div class="modal" style="width:min(760px,100%)">
      <div class="modalhead"><div><h2>Edit student</h2></div><button class="modalclose">✕</button></div>
      <form id="studentEditForm" class="formgrid">
        <div class="field"><label>SERIAL NUMBER</label><input name="serialNumber" value="${esc(s.serialNumber||"")}"></div>
        <div class="field"><label>REGISTRATION NUMBER *</label><input name="regNo" required value="${esc(s.regNo)}"></div>
        <div class="field"><label>STUDENT NAME *</label><input name="name" required value="${esc(s.name)}"></div>
        <div class="field"><label>CATEGORY *</label><select name="category" required>
          <option ${s.category==="Children"?"selected":""}>Children</option>
          <option ${s.category==="Adult"?"selected":""}>Adult</option>
        </select></div>
        <div class="field"><label>MOBILE *</label><input name="mobile" required value="${esc(s.mobile)}"></div>
        <div class="field"><label>WHATSAPP</label><input name="whatsapp" value="${esc(s.whatsapp||"")}"></div>
        <div class="field full"><label>ADDITIONAL PHONES</label><textarea name="additionalPhones" rows="2">${esc(s.additionalPhones||"")}</textarea></div>
        <div class="field"><label>DOB</label><input name="dob" type="date" value="${esc(s.dob||"")}"></div>
        <div class="field"><label>JOINING DATE</label><input name="joiningDate" type="date" value="${esc(s.joiningDate||"")}"></div>
        <div class="field"><label>GENDER</label><select name="gender">
          <option value="">Select</option>
          <option ${s.gender==="MALE"?"selected":""}>MALE</option>
          <option ${s.gender==="FEMALE"?"selected":""}>FEMALE</option>
          <option ${s.gender==="OTHER"?"selected":""}>OTHER</option>
        </select></div>
        <div class="field"><label>BATCH</label><input name="batch" value="${esc(s.batch||"")}"></div>
        <div class="field full"><label>REMARKS</label><textarea name="remarks" rows="2">${esc(s.remarks||"")}</textarea></div>
        <div class="field full"><div id="studentEditMsg"></div>
          <div class="modalactions">
            <button type="button" class="secondary" id="studentEditCancel">Cancel</button>
            <button type="submit" class="primary">Save</button>
          </div>
        </div>
      </form>
    </div>`;
  document.getElementById("modalRoot").appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector(".modalclose").onclick = close;
  document.getElementById("studentEditCancel").onclick = close;
  modal.addEventListener("click", e => { if (e.target === modal) close(); });

  document.getElementById("studentEditForm").addEventListener("submit", async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    try {
      await updateStudent(regNo, data.regNo.trim(), data);
      close();
    } catch (err) {
      document.getElementById("studentEditMsg").innerHTML = '<div class="error">' + esc(err.message) + '</div>';
    }
  });
}
