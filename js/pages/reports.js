import * as api from "../api.js";
import { $, esc, icon, fmtDate, tableHtml, statusBadge, badge, toast, downloadCSV, todayISO, addDaysISO, classSortKey } from "../ui.js";
import { pageHead } from "./shared.js";

export default {
  subtitle: "Daily, monthly and annual circulation reports with CSV export and print",
  async mount(view) {
    const now = new Date(); const pad = (n) => String(n).padStart(2, "0");
    view.innerHTML = pageHead("Reports & export", "Generate a period report, print it as PDF from your browser, or export data.", `<button class="btn" id="r-print">${icon("print", 17)} Print / PDF</button><button class="btn primary" id="r-csv">${icon("download", 17)} Export report CSV</button>`) + `
      <div class="glass card no-print"><div class="toolbar"><select id="r-type"><option>Monthly</option><option>Daily</option><option>Annual</option></select><input type="month" id="r-month" value="${now.getFullYear()}-${pad(now.getMonth() + 1)}"><input type="date" id="r-day" value="${todayISO()}" class="hidden"><input type="number" id="r-year" value="${now.getFullYear()}" min="1990" max="2200" class="hidden" style="width:110px"><button class="btn primary" id="r-go">${icon("chart", 17)} Generate</button></div>
        <div class="actions"><span class="muted">Full exports:</span><button class="btn sm" data-x="books">All books</button><button class="btn sm" data-x="members">All members</button><button class="btn sm" data-x="loans">Full loan history</button><button class="btn sm" data-x="active">Active loans</button></div></div>
      <div id="r-out"><div class="glass card muted">Choose a period and click Generate.</div></div>`;
    let report = null;
    const sync = () => { const t = $("#r-type", view).value; $("#r-month", view).classList.toggle("hidden", t !== "Monthly"); $("#r-day", view).classList.toggle("hidden", t !== "Daily"); $("#r-year", view).classList.toggle("hidden", t !== "Annual"); };
    $("#r-type", view).onchange = sync;
    function bounds() {
      const t = $("#r-type", view).value;
      if (t === "Daily") { const d = $("#r-day", view).value; if (!d) throw new Error("Choose a date."); return [d, addDaysISO(1, d), d]; }
      if (t === "Monthly") { const m = $("#r-month", view).value; if (!m) throw new Error("Choose a month."); const [y, mo] = m.split("-").map(Number); const s = `${y}-${pad(mo)}-01`; const e = mo === 12 ? `${y + 1}-01-01` : `${y}-${pad(mo + 1)}-01`; return [s, e, m]; }
      const y = Number($("#r-year", view).value); if (!(y >= 1900 && y <= 2200)) throw new Error("Enter a valid four-digit year."); return [`${y}-01-01`, `${y + 1}-01-01`, String(y)];
    }
    async function generate() {
      const out = $("#r-out", view); out.innerHTML = '<div class="spinner"></div>';
      try {
        const [s, e, label] = bounds(); const today = todayISO();
        const loans = await api.fetchAll(() => api.sb.from("loans").select("*").gte("issue_date", s).lt("issue_date", e).order("issue_date").order("id"));
        const [bm, mm] = await Promise.all([api.mapBy("books", "accession_no", loans.map((l) => l.accession_no)), api.mapBy("members", "member_id", loans.map((l) => l.member_id))]);
        const rows = loans.map((l) => ({ ...l, title: bm.get(l.accession_no)?.title || "", category: bm.get(l.accession_no)?.category || "", name: mm.get(l.member_id)?.full_name || "", mtype: mm.get(l.member_id)?.member_type, cls: (mm.get(l.member_id)?.class_section || "").trim(), status: l.return_date ? (String(l.note || "").startsWith("Lost") ? "Lost" : "Returned") : l.due_date < today ? "OVERDUE" : "Issued" }));
        const [returned, overdue, added, madded, missing] = await Promise.all([api.count(api.sb.from("loans").select("id", { count: "exact", head: true }).gte("return_date", s).lt("return_date", e)), api.count(api.sb.from("loans").select("id", { count: "exact", head: true }).is("return_date", null).lt("due_date", today)), api.count(api.sb.from("books").select("accession_no", { count: "exact", head: true }).gte("created_at", s).lt("created_at", e)), api.count(api.sb.from("members").select("member_id", { count: "exact", head: true }).gte("created_at", s).lt("created_at", e)), api.count(api.sb.from("books").select("accession_no", { count: "exact", head: true }).eq("status", "Missing"))]);
        // class usage
        const students = await api.fetchAll(() => api.sb.from("members").select("member_id,class_section").eq("member_type", "Student").eq("active", true).order("member_id")); const cs = {}; students.forEach((m) => { const c = (m.class_section || "").trim(); if (c) (cs[c] ||= { students: 0, loans: 0, b: new Set(), titles: new Set(), cats: {} }).students++; });
        rows.filter((r) => r.mtype === "Student" && r.cls).forEach((r) => { const c = (cs[r.cls] ||= { students: 0, loans: 0, b: new Set(), titles: new Set(), cats: {} }); c.loans++; c.b.add(r.member_id); c.titles.add(r.title.toLowerCase()); const k = r.category || "Uncategorised"; c.cats[k] = (c.cats[k] || 0) + 1; });
        const usage = Object.entries(cs).sort((a, b) => classSortKey(a[0]).localeCompare(classSortKey(b[0]))).map(([cls, c]) => ({ cls, students: c.students, loans: c.loans, borrowers: c.b.size, pct: c.students ? Math.round((100 * c.b.size) / c.students) : 0, per: c.students ? (c.loans / c.students).toFixed(2) : "0.00", titles: c.titles.size, top: Object.entries(c.cats).sort((a, b) => b[1] - a[1])[0]?.[0] || "—" }));
        report = { label, s, e, rows, usage, summary: { issued: rows.length, returned, overdue, added, madded, missing } };
        const sm = report.summary;
        out.innerHTML = `<div class="print-only"><h2>${esc(api.state.schoolName)} — Library report (${esc(label)})</h2></div>
          <div class="metrics" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${[["Issued", sm.issued, "#7c5cff"], ["Returned", sm.returned, "#22c55e"], ["Overdue now", sm.overdue, "#f43f5e"], ["Books added", sm.added, "#0ea5e9"], ["Members added", sm.madded, "#a855f7"], ["Missing", sm.missing, "#f59e0b"]].map(([l, v, c]) => `<div class="metric glass" style="--tone:${c}"><div class="val">${v}</div><div class="lbl">${l}</div></div>`).join("")}</div>
          <div class="glass card"><h3>Loans issued ${esc(fmtDate(s))} → ${esc(fmtDate(addDaysISO(-1, e)))}</h3>${tableHtml([{ label: "Loan #", key: "id" }, { label: "Accession", key: "accession_no" }, { label: "Title", title: true, render: (r) => esc(r.title) }, { label: "Member", render: (r) => `${esc(r.name)} <small class="muted">${esc(r.member_id)}</small>` }, { label: "Issued", render: (r) => fmtDate(r.issue_date) }, { label: "Due", render: (r) => fmtDate(r.due_date) }, { label: "Returned", render: (r) => fmtDate(r.return_date) || "—" }, { label: "Status", render: (r) => statusBadge(r.status) }, { label: "By", render: (r) => esc(r.issued_by) }], rows, { empty: "No loans in this period." })}</div>
          <div class="glass card"><h3>Class-wise book usage</h3>${tableHtml([{ label: "Class", key: "cls", title: true }, { label: "Students", key: "students" }, { label: "Borrowed", key: "loans" }, { label: "Borrowers", key: "borrowers" }, { label: "% borrowing", render: (r) => r.pct + "%" }, { label: "Per student", key: "per" }, { label: "Titles", key: "titles" }, { label: "Top category", key: "top" }], usage, { empty: "No class data." })}</div>`;
      } catch (err) { out.innerHTML = `<div class="glass card"><p class="muted">${esc(err.message)}</p></div>`; }
    }
    $("#r-go", view).onclick = generate;
    $("#r-print", view).onclick = () => (report ? window.print() : toast("info", "Generate a report first"));
    $("#r-csv", view).onclick = () => { if (!report) return toast("info", "Generate a report first"); downloadCSV(`library_report_${report.label}.csv`, ["Loan #", "Accession", "Title", "Member ID", "Member", "Issued", "Due", "Returned", "Status", "Issued by", "Returned by"], report.rows.map((r) => [r.id, r.accession_no, r.title, r.member_id, r.name, r.issue_date, r.due_date, r.return_date, r.status, r.issued_by, r.returned_by])); api.log("Reports", "Exported report", report.label); };
    view.addEventListener("click", async (e) => {
      const x = e.target.closest("[data-x]"); if (!x) return; const k = x.dataset.x;
      try {
        if (k === "books") { const r = await api.fetchAll(() => api.sb.from("books").select("*").order("accession_no")); downloadCSV(`all_books_${todayISO()}.csv`, ["accession_no", "barcode", "title", "subtitle", "author", "publisher", "publication_year", "isbn", "category", "language", "shelf_location", "price", "currency_code", "status"], r.map((b) => ["accession_no", "barcode", "title", "subtitle", "author", "publisher", "publication_year", "isbn", "category", "language", "shelf_location", "price", "currency_code", "status"].map((h) => b[h]))); }
        else if (k === "members") { const r = await api.fetchAll(() => api.sb.from("members").select("*").order("member_id")); downloadCSV(`all_members_${todayISO()}.csv`, ["member_id", "full_name", "member_type", "class_section", "phone", "email", "active", "student_status", "academic_year"], r.map((m) => [m.member_id, m.full_name, m.member_type, m.class_section, m.phone, m.email, m.active ? "Active" : "Inactive", m.student_status, m.academic_year])); }
        else { const r = await api.fetchAll(() => { let q = api.sb.from("loans").select("*").order("id"); return k === "active" ? q.is("return_date", null) : q; }); downloadCSV(`${k === "active" ? "active_loans" : "loan_history"}_${todayISO()}.csv`, ["Loan #", "Accession", "Member ID", "Issued", "Due", "Returned", "Note", "Issued by", "Returned by"], r.map((l) => [l.id, l.accession_no, l.member_id, l.issue_date, l.due_date, l.return_date, l.note, l.issued_by, l.returned_by])); }
        api.log("Reports", "Exported data", k);
      } catch (err) { toast("err", "Export failed", err.message); }
    });
    generate();
  },
};
