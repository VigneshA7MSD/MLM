import * as api from "../api.js";
import { $, esc, icon, fmtDate, money, tableHtml, statusBadge, badge, toast, downloadCSV, todayISO, daysBetween, debounce } from "../ui.js";
import { pageHead } from "./shared.js";

export default {
  subtitle: "Complete borrowing, reading and fine record for one member",
  async mount(view, { params }) {
    view.innerHTML = pageHead("Student history", "Search by name or ID to see everything about a member.", `<button class="btn" id="h-print">${icon("print", 17)} Print</button><button class="btn" id="h-csv">${icon("download", 17)} Loans CSV</button>`) + `
      <div class="glass card no-print"><div class="field"><label for="h-q">Find a member</label><input id="h-q" type="search" placeholder="Name or ID…" autocomplete="off" value="${esc(params.id || "")}"></div><div id="h-res" style="margin-top:8px"></div></div><div id="h-out"></div>`;
    let cur = null;
    $("#h-q", view).addEventListener("input", debounce(async (e) => {
      const t = api.safeLike(e.target.value); const box = $("#h-res", view); if (t.length < 2) { box.innerHTML = ""; return; }
      const { data } = await api.sb.from("members").select("member_id,full_name,member_type,class_section,active").or(`full_name.ilike.%${t}%,member_id.ilike.%${t}%`).order("full_name").limit(12);
      box.innerHTML = (data || []).map((m) => `<button class="btn sm" data-id="${esc(m.member_id)}" style="margin:3px">${esc(m.full_name)} <small class="muted">${esc(m.member_id)} ${esc(m.class_section || "")}</small></button>`).join("") || '<span class="muted">No matches.</span>';
    }, 250));
    view.addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) { $("#h-res", view).innerHTML = ""; load(b.dataset.id); } });
    async function load(id) {
      const out = $("#h-out", view); out.innerHTML = '<div class="spinner"></div>';
      try {
        const m = await api.getMember(id); if (!m) { out.innerHTML = `<div class="glass card muted">No member with ID “${esc(id)}”.</div>`; return; }
        await api.syncFines(m.member_id); const today = todayISO();
        const loans = api.must(await api.sb.from("loans").select("*").eq("member_id", m.member_id).order("issue_date", { ascending: false }).order("id", { ascending: false })).data;
        const bm = await api.mapBy("books", "accession_no", loans.map((l) => l.accession_no));
        const hist = loans.map((l) => { const end = l.return_date || today; const late = Math.max(0, daysBetween(l.due_date, end)); const status = String(l.note || "").startsWith("Lost") ? "Lost" : l.return_date ? (late ? "Returned late" : "Returned") : l.due_date < today ? "OVERDUE" : "Issued"; return { ...l, title: bm.get(l.accession_no)?.title || "", author: bm.get(l.accession_no)?.author || "", late, status }; });
        const reading = api.must(await api.sb.from("individual_student_reading").select("*").eq("member_id", m.member_id).order("reading_date", { ascending: false })).data; const rbm = await api.mapBy("books", "accession_no", reading.map((r) => r.book_accession_no));
        const fines = api.must(await api.sb.from("fine_charges").select("*").eq("member_id", m.member_id).order("id", { ascending: false })).data;
        const events = api.must(await api.sb.from("student_status_history").select("*").eq("member_id", m.member_id).order("id", { ascending: false })).data;
        const read = new Set([...hist.filter((x) => x.return_date && x.status !== "Lost").map((x) => x.accession_no), ...reading.filter((r) => r.reading_status === "Completed" && r.book_accession_no).map((r) => r.book_accession_no)]);
        const scores = reading.filter((r) => r.comprehension_score != null).map((r) => r.comprehension_score); const bal = fines.reduce((a, f) => a + Math.max(0, f.amount - f.paid_amount), 0);
        cur = { m, hist };
        out.innerHTML = `<div class="print-only"><h2>${esc(api.state.schoolName)} — Member history</h2></div>
          <div class="glass card"><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><div class="avatar" style="width:64px;height:64px;font-size:22px">${esc(m.full_name.split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase())}</div><div style="flex:1;min-width:200px"><h2 style="font-size:22px">${esc(m.full_name)}</h2><div class="muted">${esc(m.member_id)} · ${esc(m.member_type)} ${esc(m.class_section || "")} ${m.active ? badge("Active", "ok") : badge("Inactive")} ${m.student_status && m.student_status !== "Student" ? badge(m.student_status, "warn") : ""}</div></div></div></div>
          <div class="metrics" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${[["Total loans", hist.length, "#7c5cff"], ["On loan now", hist.filter((x) => ["Issued", "OVERDUE"].includes(x.status)).length, "#0ea5e9"], ["Overdue", hist.filter((x) => x.status === "OVERDUE").length, "#f43f5e"], ["Late returns", hist.filter((x) => x.status === "Returned late").length, "#f59e0b"], ["Books read", read.size, "#22c55e"], ["Reading sessions", reading.length, "#a855f7"], ["Avg comprehension", scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : "—", "#14b8a6"], ["Fine balance", money(bal), "#ef4444"]].map(([l, v, c]) => `<div class="metric glass" style="--tone:${c}"><div class="val" style="font-size:22px">${v}</div><div class="lbl">${l}</div></div>`).join("")}</div>
          <div class="glass card"><h3>Borrowing history</h3>${tableHtml([{ label: "Loan", key: "id" }, { label: "Book", title: true, render: (r) => `${esc(r.title)}<br><small class="muted">${esc(r.accession_no)} · ${esc(r.author)}</small>` }, { label: "Issued", render: (r) => fmtDate(r.issue_date) }, { label: "Due", render: (r) => fmtDate(r.due_date) }, { label: "Returned", render: (r) => fmtDate(r.return_date) || "—" }, { label: "Days late", key: "late" }, { label: "Status", render: (r) => statusBadge(r.status) }], hist, { empty: "No loans yet." })}</div>
          <div class="glass card"><h3>Reading record</h3>${tableHtml([{ label: "Date", render: (r) => fmtDate(r.reading_date) }, { label: "P", key: "period_no" }, { label: "Book", title: true, render: (r) => esc(rbm.get(r.book_accession_no)?.title || "—") }, { label: "Activity", key: "activity" }, { label: "Status", render: (r) => statusBadge(r.reading_status) }, { label: "Pages", render: (r) => esc(r.pages_read || "—") }, { label: "Score", render: (r) => r.comprehension_score ?? "—" }], reading, { empty: "No individual reading records." })}</div>
          <div class="grid cols-2"><div class="glass card"><h3>Fines & charges</h3>${tableHtml([{ label: "Type", render: (f) => badge(f.charge_type, f.charge_type === "Overdue" ? "warn" : "bad") }, { label: "Description", render: (f) => esc(f.description) }, { label: "Amount", cls: "right", render: (f) => money(f.amount) }, { label: "Balance", cls: "right", render: (f) => money(Math.max(0, f.amount - f.paid_amount)) }], fines, { empty: "No charges." })}</div>
          <div class="glass card"><h3>Status & promotion history</h3>${tableHtml([{ label: "Date", render: (e) => fmtDate(e.event_date) }, { label: "Event", render: (e) => badge(e.event_type, e.event_type === "Promotion" ? "ok" : e.event_type === "Student" ? "" : "warn") }, { label: "Class", render: (e) => esc([e.from_class, e.to_class].filter(Boolean).join(" → ") || "—") }, { label: "Year", key: "academic_year" }], events, { empty: "No events recorded." })}</div></div>`;
      } catch (e) { out.innerHTML = `<div class="glass card"><p class="muted">${esc(e.message)}</p></div>`; }
    }
    $("#h-print", view).onclick = () => (cur ? window.print() : toast("info", "Select a member first"));
    $("#h-csv", view).onclick = () => cur ? downloadCSV(`history_${cur.m.member_id}.csv`, ["Loan", "Accession", "Title", "Issued", "Due", "Returned", "Days late", "Status"], cur.hist.map((r) => [r.id, r.accession_no, r.title, r.issue_date, r.due_date, r.return_date, r.late, r.status])) : toast("info", "Select a member first");
    if (params.id) load(params.id);
  },
};
