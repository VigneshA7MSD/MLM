import * as api from "../api.js";
import { $, esc, icon, fmtDate, tableHtml, badge, toast, confirmDialog, formHtml, readForm, validateForm, downloadCSV, todayISO, addDaysISO, debounce } from "../ui.js";
import { pageHead, ACTIVITIES } from "./shared.js";

export async function periodTimes(dateISO, period) {
  const wd = (new Date(dateISO + "T00:00:00").getDay() + 6) % 7; if (wd > 5) return null;
  const { data } = await api.sb.from("class_timetable").select("*").eq("weekday", wd).eq("period_no", Number(period)).maybeSingle(); return data || null;
}
export default {
  subtitle: "One reading-activity record per class period",
  async mount(view) {
    const f = { from: addDaysISO(-30), to: todayISO(), cls: "" };
    view.innerHTML = pageHead("Classroom reading", "A reading-activity log — not a book loan. The selected book stays available unless separately issued.", `<button class="btn" id="c-export">${icon("download", 17)} Export</button>`) + `
      <div class="glass card"><h3>${icon("plus", 18)} New reading session</h3>${formHtml([
        { name: "session_date", label: "Date", type: "date", req: true, value: todayISO() }, { name: "class_section", label: "Class / Section", req: true, placeholder: "VI-A" },
        { name: "period_no", label: "Period no.", type: "select", options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], value: 1 }, { name: "period_minutes", label: "Minutes", type: "number", value: 40, attrs: 'min="1" max="240"' },
        { name: "teacher_name", label: "Teacher" }, { name: "book", label: "Book accession / barcode", hint: "Optional" },
        { name: "total_students", label: "Total students", type: "number", value: 0, attrs: 'min="0"' }, { name: "students_present", label: "Present", type: "number", value: 0, attrs: 'min="0"' },
        { name: "activity", label: "Activity", type: "select", options: ACTIVITIES }, { name: "notes", label: "Notes", full: true }])}
        <div id="c-time" class="inline-info">Period times come from the Class Timetable.</div>
        <div class="actions" style="margin-top:12px"><button class="btn primary" id="c-save">${icon("check", 17)} Save session</button></div></div>
      <div class="glass card"><div class="toolbar"><label class="muted">From <input type="date" id="cf-from" value="${f.from}"></label><label class="muted">To <input type="date" id="cf-to" value="${f.to}"></label><input type="search" id="cf-cls" placeholder="Class filter" style="width:140px"></div><div id="c-table"><div class="spinner"></div></div></div>`;
    const form = $(".form", view); let times = null;
    async function refreshTime() { const d = form.session_date.value, p = form.period_no.value; times = d ? await periodTimes(d, p) : null; const el = $("#c-time", view); el.textContent = times && times.start_time ? `${times.period_name}: ${times.start_time}–${times.end_time}${times.is_break ? " (break)" : ""}` : "No timetable times set for this day/period."; }
    form.session_date.onchange = refreshTime; form.period_no.onchange = refreshTime; refreshTime();
    let rows = [];
    async function load() {
      try {
        let q = api.sb.from("classroom_reading_sessions").select("*").gte("session_date", f.from).lte("session_date", f.to); if (f.cls) q = q.ilike("class_section", `%${api.safeLike(f.cls)}%`);
        rows = api.must(await q.order("session_date", { ascending: false }).order("period_no", { ascending: false }).limit(500)).data;
        const bm = await api.mapBy("books", "accession_no", rows.map((r) => r.book_accession_no));
        $("#c-table", view).innerHTML = tableHtml([{ label: "Date", render: (r) => fmtDate(r.session_date), cls: "nowrap" }, { label: "Class", key: "class_section", title: true }, { label: "Period", render: (r) => `P${r.period_no} <small class="muted">${esc(r.start_time)}${r.end_time ? "–" + esc(r.end_time) : ""}</small>` }, { label: "Teacher", render: (r) => esc(r.teacher_name || "—") }, { label: "Book", render: (r) => esc(bm.get(r.book_accession_no)?.title || r.book_accession_no || "—") }, { label: "Present", render: (r) => `${r.students_present}/${r.total_students}` }, { label: "Activity", render: (r) => badge(r.activity, "info") },
          { label: "", cls: "right", render: (r) => `<button class="btn sm danger" data-del="${r.id}" aria-label="Delete session">${icon("trash", 15)}</button>` }], rows, { empty: "No sessions in this range." });
      } catch (e) { $("#c-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    $("#c-save", view).onclick = async () => {
      if (!validateForm(form)) return; const v = readForm(form);
      try {
        const total = parseInt(v.total_students || 0, 10), pres = parseInt(v.students_present || 0, 10); if (pres > total) throw new Error("Students present cannot exceed total students.");
        let acc = null; if (v.book) { const b = await api.resolveBook(v.book); if (!b) throw new Error("Book code was not found."); acc = b.accession_no; }
        api.must(await api.sb.from("classroom_reading_sessions").insert({ session_date: v.session_date, class_section: v.class_section, period_no: Number(v.period_no), period_minutes: Number(v.period_minutes || 40), start_time: times?.start_time || "", end_time: times?.end_time || "", teacher_name: v.teacher_name, book_accession_no: acc, total_students: total, students_present: pres, activity: v.activity, notes: v.notes }));
        await api.log("Reading", "Classroom session saved", `${v.class_section} • P${v.period_no} • ${v.session_date}`); toast("ok", "Session saved"); form.book.value = ""; form.notes.value = ""; load();
      } catch (e) { toast("err", "Could not save", e.message); }
    };
    view.addEventListener("click", async (e) => { const d = e.target.closest("[data-del]"); if (d && (await confirmDialog("Delete this reading session?", { danger: true, okLabel: "Delete" }))) { try { api.must(await api.sb.from("classroom_reading_sessions").delete().eq("id", Number(d.dataset.del))); await api.log("Reading", "Classroom session deleted", d.dataset.del); load(); } catch (err) { toast("err", "Could not delete", err.message); } } });
    $("#cf-from", view).onchange = (e) => { f.from = e.target.value; load(); }; $("#cf-to", view).onchange = (e) => { f.to = e.target.value; load(); }; $("#cf-cls", view).addEventListener("input", debounce((e) => { f.cls = e.target.value; load(); }, 300));
    $("#c-export", view).onclick = () => downloadCSV(`classroom_reading_${todayISO()}.csv`, ["Date", "Class", "Period", "Start", "End", "Teacher", "Book", "Total", "Present", "Activity", "Notes"], rows.map((r) => [r.session_date, r.class_section, r.period_no, r.start_time, r.end_time, r.teacher_name, r.book_accession_no, r.total_students, r.students_present, r.activity, r.notes]));
    await load();
  },
};
