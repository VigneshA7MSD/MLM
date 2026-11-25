import * as api from "../api.js";
import { $, esc, icon, fmtDate, tableHtml, statusBadge, toast, confirmDialog, formHtml, readForm, validateForm, downloadCSV, todayISO, addDaysISO, debounce } from "../ui.js";
import { pageHead, ACTIVITIES } from "./shared.js";
import { periodTimes } from "./classroom.js";

export default {
  subtitle: "Per-student reading progress, comprehension and support needs",
  async mount(view) {
    const f = { from: addDaysISO(-30), to: todayISO(), cls: "", status: "", q: "" };
    view.innerHTML = pageHead("Individual reading", "One record per student per period. 'Completed' records count towards books read.", `<button class="btn" id="i-export">${icon("download", 17)} Export</button>`) + `
      <div class="glass card"><h3>${icon("plus", 18)} New record</h3>${formHtml([
        { name: "reading_date", label: "Date", type: "date", req: true, value: todayISO() }, { name: "period_no", label: "Period no.", type: "select", options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], value: 1 },
        { name: "member_id", label: "Student ID", req: true }, { name: "book", label: "Book accession / barcode" },
        { name: "teacher_name", label: "Teacher" }, { name: "activity", label: "Activity", type: "select", options: ACTIVITIES },
        { name: "reading_status", label: "Status", type: "select", options: api.READING_STATUSES }, { name: "pages_read", label: "Pages read", placeholder: "e.g. 12-40 or 28" },
        { name: "comprehension_score", label: "Comprehension (1–5)", type: "select", options: [["", "—"], 1, 2, 3, 4, 5] }, { name: "period_minutes", label: "Minutes", type: "number", value: 40 }, { name: "notes", label: "Notes", full: true }])}
        <div class="inline-info" id="i-who">Enter a student ID to see the name and class.</div><div class="actions" style="margin-top:12px"><button class="btn primary" id="i-save">${icon("check", 17)} Save record</button></div></div>
      <div class="glass card"><div class="toolbar"><label class="muted">From <input type="date" id="if-from" value="${f.from}"></label><label class="muted">To <input type="date" id="if-to" value="${f.to}"></label><input type="search" id="if-q" placeholder="Student ID" style="width:140px"><input type="search" id="if-cls" placeholder="Class" style="width:110px"><select id="if-st"><option value="">All statuses</option>${api.READING_STATUSES.map((s) => `<option>${s}</option>`).join("")}</select></div><div id="i-table"><div class="spinner"></div></div></div>`;
    const form = $(".form", view); let mem = null;
    form.member_id.addEventListener("input", debounce(async () => { const id = form.member_id.value.trim(); const w = $("#i-who", view); if (!id) { mem = null; w.className = "inline-info"; w.textContent = "Enter a student ID to see the name and class."; return; } try { mem = await api.getMember(id); } catch { mem = null; } w.className = "inline-info " + (mem ? (mem.member_type === "Student" ? "ok" : "bad") : "bad"); w.innerHTML = mem ? `👤 <b>${esc(mem.full_name)}</b> · ${esc(mem.member_type)} ${esc(mem.class_section || "")}` : "Student not found."; }, 250));
    let rows = [];
    async function load() {
      try {
        let q = api.sb.from("individual_student_reading").select("*").gte("reading_date", f.from).lte("reading_date", f.to); if (f.status) q = q.eq("reading_status", f.status); if (f.q) q = q.eq("member_id", f.q); if (f.cls) q = q.ilike("class_section", `%${api.safeLike(f.cls)}%`);
        rows = api.must(await q.order("reading_date", { ascending: false }).order("period_no", { ascending: false }).limit(500)).data;
        const [mm, bm] = await Promise.all([api.mapBy("members", "member_id", rows.map((r) => r.member_id)), api.mapBy("books", "accession_no", rows.map((r) => r.book_accession_no))]);
        $("#i-table", view).innerHTML = tableHtml([{ label: "Date", render: (r) => fmtDate(r.reading_date), cls: "nowrap" }, { label: "Student", title: true, render: (r) => `<a href="#/history?id=${encodeURIComponent(r.member_id)}">${esc(mm.get(r.member_id)?.full_name || r.member_id)}</a> <small class="muted">${esc(r.class_section)}</small>` }, { label: "P", render: (r) => r.period_no }, { label: "Book", render: (r) => esc(bm.get(r.book_accession_no)?.title || "—") },
          { label: "Status", render: (r) => `<select data-st="${r.id}" aria-label="Status" style="min-width:130px">${api.READING_STATUSES.map((s) => `<option ${s === r.reading_status ? "selected" : ""}>${s}</option>`).join("")}</select>` }, { label: "Pages", render: (r) => esc(r.pages_read || "—") }, { label: "Score", render: (r) => r.comprehension_score ?? "—" },
          { label: "", cls: "right", render: (r) => `<button class="btn sm danger" data-del="${r.id}" aria-label="Delete record">${icon("trash", 15)}</button>` }], rows, { empty: "No records in this range." });
      } catch (e) { $("#i-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    $("#i-save", view).onclick = async () => {
      if (!validateForm(form)) return; const v = readForm(form);
      try {
        const m = await api.getMember(v.member_id); if (!m) throw new Error("Student ID was not found."); if (m.member_type !== "Student") throw new Error("Individual reading is for students.");
        let acc = null; if (v.book) { const b = await api.resolveBook(v.book); if (!b) throw new Error("Book code was not found."); acc = b.accession_no; }
        const t = await periodTimes(v.reading_date, v.period_no);
        api.must(await api.sb.from("individual_student_reading").insert({ reading_date: v.reading_date, class_section: m.class_section || "", period_no: Number(v.period_no), period_minutes: Number(v.period_minutes || 40), start_time: t?.start_time || "", end_time: t?.end_time || "", teacher_name: v.teacher_name, member_id: m.member_id, book_accession_no: acc, activity: v.activity, reading_status: v.reading_status, pages_read: v.pages_read, comprehension_score: v.comprehension_score ? Number(v.comprehension_score) : null, notes: v.notes }));
        await api.log("Reading", "Individual reading saved", `${m.member_id} • P${v.period_no} • ${v.reading_date} • ${v.reading_status}`); toast("ok", "Record saved"); form.member_id.value = ""; form.book.value = ""; form.pages_read.value = ""; form.notes.value = ""; $("#i-who", view).textContent = "Enter a student ID to see the name and class."; form.member_id.focus(); load();
      } catch (e) { toast("err", /unique|duplicate/i.test(e.message) ? "Duplicate" : "Could not save", /unique|duplicate|already exists/i.test(e.message) ? "This student already has a record for that date and period." : e.message); }
    };
    view.addEventListener("click", async (e) => { const d = e.target.closest("[data-del]"); if (d && (await confirmDialog("Delete this reading record?", { danger: true, okLabel: "Delete" }))) { try { api.must(await api.sb.from("individual_student_reading").delete().eq("id", Number(d.dataset.del))); await api.log("Reading", "Individual reading deleted", d.dataset.del); load(); } catch (err) { toast("err", "Could not delete", err.message); } } });
    view.addEventListener("change", async (e) => { const s = e.target.closest("[data-st]"); if (!s) return; try { api.must(await api.sb.from("individual_student_reading").update({ reading_status: s.value }).eq("id", Number(s.dataset.st))); toast("ok", "Status updated"); } catch (err) { toast("err", "Could not update", err.message); load(); } });
    $("#if-from", view).onchange = (e) => { f.from = e.target.value; load(); }; $("#if-to", view).onchange = (e) => { f.to = e.target.value; load(); }; $("#if-st", view).onchange = (e) => { f.status = e.target.value; load(); };
    $("#if-q", view).addEventListener("input", debounce((e) => { f.q = e.target.value.trim(); load(); }, 300)); $("#if-cls", view).addEventListener("input", debounce((e) => { f.cls = e.target.value; load(); }, 300));
    $("#i-export", view).onclick = () => downloadCSV(`individual_reading_${todayISO()}.csv`, ["Date", "Period", "Class", "Student ID", "Book", "Activity", "Status", "Pages", "Score", "Teacher", "Notes"], rows.map((r) => [r.reading_date, r.period_no, r.class_section, r.member_id, r.book_accession_no, r.activity, r.reading_status, r.pages_read, r.comprehension_score, r.teacher_name, r.notes]));
    await load();
  },
};
