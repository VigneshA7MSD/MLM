import * as api from "../api.js";
import { $, $$, esc, icon, toast } from "../ui.js";
import { pageHead } from "./shared.js";
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export default {
  subtitle: "Period times used by reading logs and the dashboard clock",
  async mount(view) {
    view.innerHTML = pageHead("Class timetable", "Mon–Thu allow up to 10 periods, Fri–Sat up to 7. Leave times empty for unused periods.", `<button class="btn primary" id="t-save">${icon("check", 17)} Save timetable</button>`) + `<div class="tabs" id="t-tabs">${DAYS.map((d, i) => `<button data-d="${i}" class="${i ? "" : "active"}">${d.slice(0, 3)}</button>`).join("")}</div><div class="glass card"><div id="t-grid" class="tt-grid"><div class="spinner"></div></div><p class="muted" style="margin-bottom:0">Tip: use “Copy to all days” to reuse a day's layout.</p><div class="actions" style="margin-top:10px"><button class="btn" id="t-copy">Copy this day to Mon–Sat</button></div></div>`;
    let data = api.must(await api.sb.from("class_timetable").select("*").order("weekday").order("period_no")).data; let day = 0;
    const max = (d) => (d < 4 ? 10 : 7);
    function grab() { $$("[data-p]", view).forEach((tr) => { const r = data.find((x) => x.weekday === day && x.period_no === Number(tr.dataset.p)); if (!r) return; r.period_name = $("[name=n]", tr).value.trim(); r.start_time = $("[name=s]", tr).value; r.end_time = $("[name=e]", tr).value; r.class_section = $("[name=c]", tr).value.trim(); r.is_break = $("[name=b]", tr).checked; }); }
    function paint() {
      const rows = data.filter((r) => r.weekday === day && r.period_no <= max(day));
      $("#t-grid", view).innerHTML = `<table class="t"><thead><tr><th>#</th><th>Name</th><th>Start</th><th>End</th><th>Class</th><th>Break</th></tr></thead><tbody>${rows.map((r) => `<tr data-p="${r.period_no}"><td data-label="#">${r.period_no}</td><td data-label="Name"><input name="n" value="${esc(r.period_name)}"></td><td data-label="Start"><input name="s" type="time" value="${esc(r.start_time)}"></td><td data-label="End"><input name="e" type="time" value="${esc(r.end_time)}"></td><td data-label="Class"><input name="c" value="${esc(r.class_section)}" placeholder="optional"></td><td data-label="Break"><input name="b" type="checkbox" ${r.is_break ? "checked" : ""}></td></tr>`).join("")}</tbody></table>`;
    }
    $("#t-tabs", view).onclick = (e) => { const b = e.target.closest("[data-d]"); if (!b) return; grab(); day = Number(b.dataset.d); $$("#t-tabs button", view).forEach((x) => x.classList.toggle("active", x === b)); paint(); };
    $("#t-copy", view).onclick = () => { grab(); const src = data.filter((r) => r.weekday === day); data.forEach((r) => { if (r.weekday !== day) { const s = src.find((x) => x.period_no === r.period_no); if (s && r.period_no <= max(r.weekday)) Object.assign(r, { period_name: s.period_name, start_time: s.start_time, end_time: s.end_time, is_break: s.is_break, class_section: s.class_section }); } }); toast("ok", "Copied", "Review other days, then Save."); };
    $("#t-save", view).onclick = async () => {
      grab(); for (const r of data) { if ((r.start_time && !r.end_time) || (!r.start_time && r.end_time)) return toast("warn", "Incomplete times", `${DAYS[r.weekday]} period ${r.period_no} needs both start and end.`); if (r.start_time && r.end_time <= r.start_time) return toast("warn", "Invalid times", `${DAYS[r.weekday]} period ${r.period_no}: end must be after start.`); }
      try { api.must(await api.sb.from("class_timetable").upsert(data.map(({ weekday, period_no, period_name, start_time, end_time, is_break, class_section }) => ({ weekday, period_no, period_name, start_time, end_time, is_break, class_section })), { onConflict: "weekday,period_no" })); await api.log("Settings", "Timetable saved", ""); toast("ok", "Timetable saved"); } catch (e) { toast("err", "Could not save", e.message); }
    };
    paint();
  },
};
