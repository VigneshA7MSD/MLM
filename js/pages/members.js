import * as api from "../api.js";
import { $, esc, icon, fmtDate, tableHtml, statusBadge, badge, toast, modal, confirmDialog, formHtml, readForm, validateForm, debounce, downloadCSV, parseCSV, pickFile, readText, todayISO, classSortKey } from "../ui.js";
import { pageHead } from "./shared.js";

const PAGE = 25;
const HEADERS = ["member_id", "full_name", "member_type", "class_section", "phone", "email", "active"];

export default {
  subtitle: "Students and staff who can borrow books",
  async mount(view, { params }) {
    const st = { q: params.q || "", type: "", cls: "", active: "", page: 0, total: 0 };
    view.innerHTML = pageHead("Members", "Member IDs are permanent keys referenced by loans and reading records.",
      `<button class="btn" id="m-import">${icon("upload", 17)} Import</button><button class="btn" id="m-export">${icon("download", 17)} Export</button><button class="btn primary" id="m-new">${icon("plus", 17)} Add member</button>`) +
      `<div class="glass card"><div class="toolbar"><div class="grow"><input type="search" id="m-q" placeholder="Search name, ID, phone or email…" value="${esc(st.q)}" aria-label="Search members"></div>
        <select id="m-type" aria-label="Type"><option value="">All types</option><option>Student</option><option>Staff</option></select>
        <select id="m-cls" aria-label="Class"><option value="">All classes</option></select>
        <select id="m-act" aria-label="Status"><option value="">Any status</option><option value="1">Active</option><option value="0">Inactive</option></select></div>
        <div id="m-table"><div class="spinner"></div></div><div class="pager" id="m-pager"></div></div>`;
    // class filter options
    try { const { data } = api.must(await api.sb.from("members").select("class_section").neq("class_section", "")); const cl = [...new Set(data.map((r) => (r.class_section || "").trim()).filter(Boolean))].sort((a, b) => classSortKey(a).localeCompare(classSortKey(b))); $("#m-cls", view).innerHTML += cl.map((c) => `<option>${esc(c)}</option>`).join(""); } catch { /* optional */ }

    async function load() {
      let q = api.sb.from("members").select("*", { count: "exact" });
      if (st.q) { const t = api.safeLike(st.q); if (t) q = q.or(`full_name.ilike.%${t}%,member_id.ilike.%${t}%,phone.ilike.%${t}%,email.ilike.%${t}%`); }
      if (st.type) q = q.eq("member_type", st.type); if (st.cls) q = q.eq("class_section", st.cls); if (st.active !== "") q = q.eq("active", st.active === "1");
      try {
        const { data, count } = api.must(await q.order("member_id").range(st.page * PAGE, st.page * PAGE + PAGE - 1)); st.total = count ?? data.length;
        $("#m-table", view).innerHTML = tableHtml([
          { label: "ID", key: "member_id", cls: "nowrap" },
          { label: "Name", title: true, render: (m) => `<a href="#/history?id=${encodeURIComponent(m.member_id)}"><b>${esc(m.full_name)}</b></a>` },
          { label: "Type", render: (m) => badge(m.member_type, m.member_type === "Staff" ? "info" : "") }, { label: "Class", render: (m) => esc(m.class_section || "—") },
          { label: "Phone", render: (m) => esc(m.phone || "—") }, { label: "Status", render: (m) => statusBadge(m.active ? "Active" : "Inactive") + (m.member_type === "Student" && m.student_status && m.student_status !== "Student" ? " " + badge(m.student_status, "warn") : "") },
          { label: "", cls: "right", render: (m) => `<div class="row-actions"><button class="btn sm" data-edit="${esc(m.member_id)}" aria-label="Edit ${esc(m.full_name)}">${icon("edit", 15)}</button>${api.isAdmin() ? `<button class="btn sm danger" data-del="${esc(m.member_id)}" aria-label="Delete ${esc(m.full_name)}">${icon("trash", 15)}</button>` : ""}</div>` },
        ], data, { empty: "No members found." });
        const from = st.total ? st.page * PAGE + 1 : 0, to = Math.min(st.total, (st.page + 1) * PAGE);
        $("#m-pager", view).innerHTML = `<span>${from}–${to} of ${st.total.toLocaleString()} members</span><div class="actions"><button class="btn sm" id="pg-prev" ${st.page === 0 ? "disabled" : ""}>${icon("chevL", 15)} Prev</button><button class="btn sm" id="pg-next" ${to >= st.total ? "disabled" : ""}>Next ${icon("chevR", 15)}</button></div>`;
      } catch (e) { $("#m-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    const reload = (reset = true) => { if (reset) st.page = 0; return load(); };
    $("#m-q", view).addEventListener("input", debounce((e) => { st.q = e.target.value; reload(); }, 300));
    $("#m-type", view).onchange = (e) => { st.type = e.target.value; reload(); }; $("#m-cls", view).onchange = (e) => { st.cls = e.target.value; reload(); }; $("#m-act", view).onchange = (e) => { st.active = e.target.value; reload(); };
    view.addEventListener("click", async (e) => {
      if (e.target.closest("#pg-prev")) { st.page--; load(); } else if (e.target.closest("#pg-next")) { st.page++; load(); }
      const ed = e.target.closest("[data-edit]"); if (ed) { const { data } = api.must(await api.sb.from("members").select("*").eq("member_id", ed.dataset.edit).maybeSingle()); memberForm(data, reload); }
      const del = e.target.closest("[data-del]");
      if (del && (await confirmDialog(`Delete member ${del.dataset.del}? Members with loans or reading records cannot be deleted — mark them Inactive instead.`, { danger: true, okLabel: "Delete" }))) {
        try { api.must(await api.sb.from("members").delete().eq("member_id", del.dataset.del)); await api.log("Members", "Member deleted", del.dataset.del); toast("ok", "Member deleted"); reload(false); } catch (err) { toast("err", "Could not delete", err.message); }
      }
    });
    $("#m-new", view).onclick = () => memberForm(null, reload);
    $("#m-export", view).onclick = async () => { try { const rows = await api.fetchAll(() => api.sb.from("members").select("*").order("member_id")); downloadCSV(`members_${todayISO()}.csv`, HEADERS, rows.map((r) => HEADERS.map((h) => (h === "active" ? (r.active ? "Active" : "Inactive") : r[h])))); await api.log("Reports", "Exported members", `${rows.length} rows`); } catch (e) { toast("err", "Export failed", e.message); } };
    $("#m-import", view).onclick = () => importMembers(reload);
    if (params.new) memberForm(null, reload);
    await load();
  },
};

function memberForm(m, done) {
  const edit = !!m; m = m || { member_type: "Student", active: true };
  modal({ title: edit ? `Edit member ${m.member_id}` : "Add a member", body: formHtml([
    { name: "member_id", label: "Member ID", req: true, value: m.member_id, attrs: edit ? "readonly" : "", hint: edit ? "IDs cannot be changed." : "e.g. S2001 (student) or T101 (staff)" },
    { name: "full_name", label: "Full name", req: true, value: m.full_name },
    { name: "member_type", label: "Type", type: "select", options: ["Student", "Staff"], value: m.member_type },
    { name: "class_section", label: "Class / Section", value: m.class_section, hint: "e.g. VI-A (students)" },
    { name: "phone", label: "Phone", type: "tel", value: m.phone }, { name: "email", label: "Email", type: "email", value: m.email },
    { name: "academic_year", label: "Academic year", value: m.academic_year, placeholder: "2026-27" },
    { name: "active", label: "Active member", type: "checkbox", value: m.active },
  ]), actions: [{ label: "Cancel" }, { label: edit ? "Save changes" : "Add member", cls: "primary", icon: "check", keepOpen: true, onClick: async (mm) => {
    if (!validateForm(mm.body)) return false; const v = readForm(mm.body);
    const row = { full_name: v.full_name, member_type: v.member_type, class_section: v.class_section, phone: v.phone, email: v.email, academic_year: v.academic_year, active: v.active };
    try {
      if (edit) api.must(await api.sb.from("members").update(row).eq("member_id", m.member_id)); else api.must(await api.sb.from("members").insert({ member_id: v.member_id, student_status: "Student", ...row }));
      await api.log("Members", edit ? "Member updated" : "Member added", `${v.member_id || m.member_id} • ${v.full_name} • ${v.member_type} ${v.class_section}`); toast("ok", edit ? "Member updated" : "Member added"); mm.close(); done(false);
    } catch (e) { toast("err", "Could not save member", e.message); return false; }
  } }] });
}

function importMembers(done) {
  let rows = [];
  const m = modal({ title: "Import members from CSV", body: `<p class="muted" style="margin-top:0">Required columns: <b>member_id</b>, <b>full_name</b>, <b>member_type</b> (Student/Staff). Optional: class_section, phone, email, active. Existing IDs are updated.</p>
    <p><button class="btn sm" id="tpl">${icon("download", 15)} Download template</button> <button class="btn sm" id="pick">${icon("upload", 15)} Choose CSV file</button></p><div class="inline-info" id="imp-res">No file selected.</div>`,
    actions: [{ label: "Close" }, { label: "Import", cls: "primary", keepOpen: true, onClick: async () => {
      if (!rows.length) { toast("warn", "Choose a CSV file first"); return false; } const out = $("#imp-res", m.el); let ok = 0; const errs = [];
      for (let i = 0; i < rows.length; i += 100) { const chunk = rows.slice(i, i + 100); const r = await api.sb.from("members").upsert(chunk, { onConflict: "member_id" }); if (r.error) { for (const x of chunk) { const one = await api.sb.from("members").upsert(x, { onConflict: "member_id" }); one.error ? errs.push(`${x.member_id}: ${api.friendly(one.error)}`) : ok++; } } else ok += chunk.length; }
      await api.log("Import", "Members imported", `${ok} rows, ${errs.length} errors`); out.className = "inline-info " + (errs.length ? "bad" : "ok"); out.innerHTML = `Imported <b>${ok}</b> members.` + (errs.length ? `<br>${errs.slice(0, 8).map(esc).join("<br>")}` : ""); toast(errs.length ? "warn" : "ok", "Import finished", `${ok} imported`); done(); return false;
    } }] });
  $("#tpl", m.el).onclick = () => downloadCSV("members_template.csv", HEADERS, [["S2001", "Aarav Sharma", "Student", "VI-A", "9800000000", "", "Active"], ["T101", "Mrs. Lakshmi Devi", "Staff", "", "", "", "Active"]]);
  $("#pick", m.el).onclick = async () => {
    const f = await pickFile(".csv,text/csv"); if (!f) return; const out = $("#imp-res", m.el);
    try {
      const t = parseCSV(await readText(f)); const head = t[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_").replace(/^id$/, "member_id").replace(/^name$/, "full_name").replace(/^type$/, "member_type").replace(/^class$/, "class_section"));
      for (const need of ["member_id", "full_name", "member_type"]) if (!head.includes(need)) throw new Error(`Missing column: ${need}`);
      rows = []; const seen = new Set(); let skipped = 0;
      for (const r of t.slice(1)) { const o = {}; head.forEach((h, i) => { if (HEADERS.includes(h)) o[h] = (r[i] ?? "").trim(); });
        const type = /^staff/i.test(o.member_type) ? "Staff" : /^student/i.test(o.member_type) ? "Student" : ""; if (!o.member_id || !o.full_name || !type || seen.has(o.member_id)) { skipped++; continue; }
        seen.add(o.member_id); rows.push({ ...o, member_type: type, active: !/^(inactive|0|false|no)$/i.test(o.active || "active") }); }
      out.className = "inline-info ok"; out.innerHTML = `<b>${esc(f.name)}</b>: ${rows.length} valid rows${skipped ? `, ${skipped} skipped` : ""}.`;
    } catch (e) { rows = []; out.className = "inline-info bad"; out.textContent = e.message; }
  };
}
