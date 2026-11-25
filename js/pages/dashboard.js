import * as api from "../api.js";
import { $, esc, icon, money, fmtDate, tableHtml, statusBadge, badge, toast, fmtDateTime } from "../ui.js";
import { pageHead } from "./shared.js";

const TILES = [["books", "Book copies", "books", "#7c5cff"], ["available", "Available", "check", "#22c55e"], ["issued", "Currently issued", "swap", "#0ea5e9"], ["overdue", "Overdue", "alert", "#f43f5e"], ["members", "Active members", "users", "#a855f7"], ["missing", "Marked missing", "search", "#f59e0b"]];

export default {
  subtitle: "Live overview of catalogue, loans and overdue books",
  async mount(view, { navigate }) {
    view.innerHTML = pageHead("Library overview", "A quick view of your catalogue, circulation and follow-ups.", `<a class="btn primary" href="#/circulation">${icon("swap", 18)} Issue / Return</a>`) +
      `<div class="metrics">${TILES.map(([k, l, ic, c]) => `<div class="metric glass" style="--tone:${c}"><div class="ico">${icon(ic, 19)}</div><div class="val" data-m="${k}">–</div><div class="lbl">${l}</div></div>`).join("")}</div>
      <div class="glass card" id="period-card"></div>
      <div class="grid side">
        <div class="glass card"><h3>${icon("alert", 18)} Overdue books requiring follow-up</h3><div id="overdue"><div class="spinner"></div></div></div>
        <div>
          <div class="glass card"><h3>Quick actions</h3><div style="display:grid;gap:8px">
            <a class="btn" href="#/books?new=1">${icon("plus", 17)} Add a book</a><a class="btn" href="#/members?new=1">${icon("plus", 17)} Add a member</a>
            <a class="btn" href="#/individual">${icon("star", 17)} Individual reading</a><a class="btn" href="#/history">${icon("history", 17)} Student history</a><a class="btn" href="#/insights">${icon("chart", 17)} Reading insights</a></div></div>
          <div class="glass card"><h3>Magazine renewals</h3><div id="renewals" class="muted">Loading…</div></div>
          <div class="glass card"><h3>Recent activity</h3><div id="recent" class="muted">Loading…</div></div>
        </div></div>`;
    const set = (k, v) => { const n = view.querySelector(`[data-m="${k}"]`); if (n) n.textContent = v; };
    const jobs = [];
    jobs.push((async () => { try { const m = await api.dashboardMetrics(); TILES.forEach(([k]) => set(k, m[k].toLocaleString())); } catch (e) { toast("err", "Could not load metrics", e.message); } })());
    api.syncFines(); // background: accrues overdue charges; not needed to draw the dashboard
    // overdue
    jobs.push((async () => { try {
      const rows = await api.overdueLoans(100);
      $("#overdue", view).innerHTML = tableHtml([
        { label: "Accession", key: "accession_no", cls: "nowrap" }, { label: "Book", render: (r) => esc(r.title), title: true },
        { label: "Member", render: (r) => `<a href="#/history?id=${encodeURIComponent(r.member_id)}">${esc(r.name)}</a><br><small class="muted">${esc(r.member_id)} · ${esc(r.member_type)}</small>` },
        { label: "Due", render: (r) => fmtDate(r.due_date), cls: "nowrap" }, { label: "Days", render: (r) => badge(r.days + " d", "bad") }, { label: "Fine", render: (r) => money(r.fine), cls: "right" },
      ], rows, { empty: "🎉 No overdue books." });
    } catch (e) { $("#overdue", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; } })());
    // timetable
    jobs.push((async () => { try {
      const p = await api.currentPeriod(); const c = $("#period-card", view);
      if (!p) c.innerHTML = `<b>${icon("clock", 17)} Sunday</b> <span class="muted">— no classes scheduled today.</span>`;
      else if (p.current) c.innerHTML = `<b>${icon("clock", 17)} Now:</b> ${esc(p.current.period_name)} ${p.current.is_break ? badge("Break", "warn") : ""} <span class="muted">${esc(p.current.start_time)}–${esc(p.current.end_time)}${p.current.class_section ? " · " + esc(p.current.class_section) : ""}</span>${p.next ? ` &nbsp;·&nbsp; <span class="muted">Next: ${esc(p.next.period_name)} at ${esc(p.next.start_time)}</span>` : ""}`;
      else c.innerHTML = `<b>${icon("clock", 17)} No period in progress.</b> <span class="muted">${p.next ? `Next: ${esc(p.next.period_name)} at ${esc(p.next.start_time)}.` : "Today's timetable is finished, or times are not set yet (Class Timetable)."}</span>`;
    } catch { $("#period-card", view)?.remove(); } })());
    // renewals + activity
    jobs.push((async () => { try {
      const { data } = api.must(await api.sb.from("magazine_subscriptions").select("serial_no,title,renewal_due,status").eq("status", "Active").neq("renewal_due", "").order("renewal_due").limit(4));
      $("#renewals", view).innerHTML = data.length ? data.map((x) => `<div class="stat-list"><div><span>${esc(x.title)}</span><b>${esc(fmtDate(x.renewal_due))}</b></div></div>`).join("") : "No renewals scheduled.";
    } catch { $("#renewals", view).textContent = "—"; } })());
    jobs.push((async () => { try {
      const { data } = api.must(await api.sb.from("activity_log").select("*").order("id", { ascending: false }).limit(5));
      $("#recent", view).innerHTML = data.length ? data.map((a) => `<div style="padding:7px 0;border-bottom:1px solid var(--line)"><b>${esc(a.action)}</b><br><small class="muted">${esc(a.username)} · ${esc(fmtDateTime(a.logged_at))}</small></div>`).join("") : "Nothing yet.";
    } catch { $("#recent", view).textContent = "—"; } })());
    await Promise.all(jobs);
  },
};
