import * as api from "../api.js";
import { $, esc, icon, fmtDate, tableHtml, badge, toast, modal, confirmDialog, formHtml, readForm, validateForm, todayISO, classSortKey } from "../ui.js";
import { pageHead } from "./shared.js";

export async function recordStudentEvent({ memberId, type, year = "", from = "", to = "", date = todayISO(), remarks = "" }) {
  const m = await api.getMember(memberId); if (!m || m.member_type !== "Student") throw new Error("Student record not found.");
  api.must(await api.sb.from("student_status_history").insert({ member_id: memberId, event_type: type, academic_year: year, from_class: from, to_class: to, event_date: date, remarks }));
  const active = type === "Drop Out" || type === "Completed" ? false : true;
  const upd = { student_status: type, academic_year: year, active }; if (to) upd.class_section = to;
  api.must(await api.sb.from("members").update(upd).eq("member_id", memberId));
}
export default {
  subtitle: "Promote classes and record drop-outs / completions (history is kept)",
  async mount(view) {
    view.innerHTML = pageHead("Promotions & student status", "Events are append-only. Drop Out and Completed make the student inactive; records are never deleted.", `<button class="btn" id="l-one">${icon("edit", 17)} Record single event</button><button class="btn primary" id="l-bulk">${icon("class", 17)} Promote a class</button>`) + `<div class="glass card"><h3>Recent events</h3><div id="l-table"><div class="spinner"></div></div></div>`;
    async function load() {
      try { const ev = api.must(await api.sb.from("student_status_history").select("*").order("id", { ascending: false }).limit(200)).data; const mm = await api.mapBy("members", "member_id", ev.map((e) => e.member_id));
        $("#l-table", view).innerHTML = tableHtml([{ label: "Date", render: (e) => fmtDate(e.event_date) || fmtDate(String(e.recorded_at).slice(0, 10)) }, { label: "Student", title: true, render: (e) => `<a href="#/history?id=${encodeURIComponent(e.member_id)}">${esc(mm.get(e.member_id)?.full_name || e.member_id)}</a> <small class="muted">${esc(e.member_id)}</small>` }, { label: "Event", render: (e) => badge(e.event_type, e.event_type === "Promotion" ? "ok" : e.event_type === "Student" ? "" : "warn") }, { label: "Class", render: (e) => esc([e.from_class, e.to_class].filter(Boolean).join(" → ") || "—") }, { label: "Year", key: "academic_year" }, { label: "Remarks", render: (e) => esc(e.remarks) }], ev, { empty: "No events yet." }); } catch (e) { $("#l-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    $("#l-one", view).onclick = () => modal({ title: "Record a student event", size: "sm", body: formHtml([{ name: "member_id", label: "Student ID", req: true, full: true }, { name: "type", label: "Event", type: "select", options: ["Promotion", "Drop Out", "Completed", "Student"], full: true }, { name: "to", label: "New class (promotion)", full: true }, { name: "year", label: "Academic year", full: true, placeholder: "2027-28" }, { name: "date", label: "Date", type: "date", value: todayISO(), full: true }, { name: "remarks", label: "Remarks", full: true }]),
      actions: [{ label: "Cancel" }, { label: "Save event", cls: "primary", keepOpen: true, onClick: async (m) => { if (!validateForm(m.body)) return false; const v = readForm(m.body); try { const mem = await api.getMember(v.member_id); if (v.type === "Promotion" && !v.to) throw new Error("Enter the new class for a promotion."); await recordStudentEvent({ memberId: v.member_id, type: v.type, year: v.year, from: mem?.class_section || "", to: v.type === "Promotion" ? v.to : "", date: v.date, remarks: v.remarks }); await api.log("Members", "Student event", `${v.member_id} • ${v.type}`); toast("ok", "Event recorded"); m.close(); load(); } catch (e) { toast("err", "Could not record", e.message); return false; } } }] });
    $("#l-bulk", view).onclick = async () => {
      const { data } = api.must(await api.sb.from("members").select("class_section").eq("member_type", "Student").eq("active", true)); const cl = [...new Set(data.map((r) => (r.class_section || "").trim()).filter(Boolean))].sort((a, b) => classSortKey(a).localeCompare(classSortKey(b)));
      modal({ title: "Promote a whole class", size: "sm", body: formHtml([{ name: "from", label: "From class", type: "select", options: cl.length ? cl : [""], full: true }, { name: "to", label: "To class", req: true, full: true, placeholder: "e.g. VII-A" }, { name: "year", label: "New academic year", full: true, placeholder: "2027-28" }]) + '<p class="muted">Every active student in the source class is moved. Each gets a Promotion history entry.</p>',
        actions: [{ label: "Cancel" }, { label: "Promote", cls: "primary", keepOpen: true, onClick: async (m) => {
          if (!validateForm(m.body)) return false; const v = readForm(m.body); if (!v.from || v.from === v.to) { toast("warn", "Choose different source and target classes"); return false; }
          try { const studs = api.must(await api.sb.from("members").select("member_id").eq("member_type", "Student").eq("active", true).eq("class_section", v.from)).data; if (!studs.length) throw new Error("No active students in that class.");
            if (!(await confirmDialog(`Promote ${studs.length} student(s) from ${v.from} to ${v.to}?`, { okLabel: "Promote" }))) return false;
            for (const s of studs) await recordStudentEvent({ memberId: s.member_id, type: "Promotion", year: v.year, from: v.from, to: v.to }); await api.log("Members", "Class promoted", `${v.from} → ${v.to} (${studs.length} students)`); toast("ok", "Class promoted", `${studs.length} students moved to ${v.to}.`); m.close(); load(); } catch (e) { toast("err", "Could not promote", e.message); return false; }
        } }] });
    };
    await load();
  },
};
