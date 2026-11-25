import * as api from "../api.js";
import { $, esc, icon, tableHtml, badge, toast, barChart, monthLabel, downloadCSV, todayISO, classSortKey, addDaysISO, fmtDate } from "../ui.js";
import { pageHead } from "./shared.js";

const PERIODS = ["Last 3 months", "Last 6 months", "Last 12 months", "This month", "Last month", "Academic year", "Calendar year", "Custom"];
const medal = (m) => (m ? badge(m, m.toLowerCase()) : "");

export default {
  subtitle: "Books read, class competition, top readers and awards",
  async mount(view) {
    view.innerHTML = pageHead("Reading insights", "Books read = different books a student borrowed and returned, plus books marked ‘Completed’ in Individual Reading. Each book counts once per student.", `<button class="btn" id="n-print">${icon("print", 17)} Print</button>`) + `
      <div class="glass card no-print"><div class="toolbar"><select id="n-p">${PERIODS.map((p) => `<option>${p}</option>`).join("")}</select><span id="n-custom" class="hidden actions"><input type="date" id="n-from" value="${addDaysISO(-90)}"><input type="date" id="n-to" value="${todayISO()}"></span><input id="n-cls" placeholder="Class filter (e.g. VI-A)" style="width:190px"><button class="btn primary" id="n-go">${icon("chart", 17)} Refresh</button></div></div>
      <div id="n-out"><div class="spinner"></div></div>`;
    let tab = "progress", data = null;
    $("#n-p", view).onchange = (e) => $("#n-custom", view).classList.toggle("hidden", e.target.value !== "Custom");
    async function run() {
      const out = $("#n-out", view); out.innerHTML = '<div class="spinner"></div>';
      try {
        const [start, end] = api.periodRange($("#n-p", view).value, $("#n-from", view).value, $("#n-to", view).value); const cls = $("#n-cls", view).value.trim();
        const { reads, members, mm, ind } = await api.readsIn(start, end);
        const students = members.filter((m) => m.member_type === "Student"); const inCls = (m) => !cls || (m.class_section || "").trim().toLowerCase() === cls.toLowerCase();
        const perStudent = new Map(); reads.forEach((r) => { if (!perStudent.has(r.member_id)) perStudent.set(r.member_id, new Set()); perStudent.get(r.member_id).add(r.book); });
        // monthly series
        const keys = api.monthKeys(start.slice(0, 7), addDaysISO(-1, end).slice(0, 7)); const bm = Object.fromEntries(keys.map((k) => [k, { b: new Set(), r: new Set() }]));
        reads.forEach((r) => { const m = mm.get(r.member_id); if (!m || !inCls(m)) return; const k = r.date.slice(0, 7); if (bm[k]) { bm[k].b.add(r.member_id + "|" + r.book); bm[k].r.add(r.member_id); } });
        const months = (new Date(end) - new Date(start)) / (30.4375 * 864e5); const target = Math.max(1, Math.round(api.SN("monthly_reading_target", 2) * months));
        const sess = {}; ind.forEach((r) => { const s = (sess[r.member_id] ||= { n: 0, scores: [], pages: 0 }); s.n++; if (r.comprehension_score != null) s.scores.push(r.comprehension_score); s.pages += api.parsePages(r.pages_read); });
        const loansIn = await api.fetchAll(() => api.sb.from("loans").select("member_id,accession_no,issue_date").gte("issue_date", start).lt("issue_date", end).order("id")); const borrowed = {}; loansIn.forEach((l) => (borrowed[l.member_id] = (borrowed[l.member_id] || 0) + 1));
        const progress = students.filter((m) => m.active && inCls(m)).map((m) => { const books = perStudent.get(m.member_id)?.size || 0, s = sess[m.member_id], pct = Math.round((100 * books) / target); const level = books >= target ? "Target achieved" : pct >= 50 ? "On track" : books || s?.n || borrowed[m.member_id] ? "Needs encouragement" : "Not started"; return { id: m.member_id, name: m.full_name, cls: (m.class_section || "").trim(), borrowed: borrowed[m.member_id] || 0, books, sessions: s?.n || 0, avg: s?.scores.length ? (s.scores.reduce((a, b) => a + b, 0) / s.scores.length).toFixed(1) : "—", pct, level }; }).sort((a, b) => classSortKey(a.cls).localeCompare(classSortKey(b.cls)) || b.books - a.books);
        const clsMap = {}; students.filter((m) => m.active && (m.class_section || "").trim()).forEach((m) => { const c = (clsMap[m.class_section.trim()] ||= { students: 0, books: 0, readers: 0 }); const n = perStudent.get(m.member_id)?.size || 0; c.students++; c.books += n; c.readers += n ? 1 : 0; });
        const comp = Object.entries(clsMap).map(([c, v]) => ({ cls: c, ...v, per: v.books / v.students, part: Math.round((100 * v.readers) / v.students) })).sort((a, b) => b.per - a.per || b.part - a.part || b.books - a.books); let rank = 0, prev = null; comp.forEach((r, i) => { const k = `${r.per}|${r.part}|${r.books}`; if (k !== prev) { rank = i + 1; prev = k; } r.rank = rank; r.medal = r.books ? { 1: "Gold", 2: "Silver", 3: "Bronze" }[rank] || "" : ""; });
        const top = students.filter(inCls).map((m) => ({ id: m.member_id, name: m.full_name, cls: (m.class_section || "").trim(), books: perStudent.get(m.member_id)?.size || 0, sessions: sess[m.member_id]?.n || 0 })).filter((r) => r.books > 0).sort((a, b) => b.books - a.books || a.name.localeCompare(b.name)); let tr = 0, tp = null; top.forEach((r, i) => { if (r.books !== tp) { tr = i + 1; tp = r.books; } r.rank = tr; r.award = api.awardFor(r.books); });
        const bk = {}; loansIn.forEach((l) => { const m = mm.get(l.member_id); if (!m || !inCls(m)) return; (bk[l.accession_no] ||= { n: 0, who: new Set() }).n++; bk[l.accession_no].who.add(l.member_id); }); const bmap = await api.mapBy("books", "accession_no", Object.keys(bk)); const popular = Object.entries(bk).map(([a, v]) => ({ acc: a, title: bmap.get(a)?.title || a, author: bmap.get(a)?.author || "", issues: v.n, readers: v.who.size })).sort((a, b) => b.issues - a.issues).slice(0, 15);
        data = { start, end, keys, bm, progress, comp, top, popular, target, totals: { books: progress.reduce((a, r) => a + r.books, 0), active: progress.filter((r) => r.books).length, students: progress.length } };
        paint();
      } catch (e) { out.innerHTML = `<div class="glass card"><p class="muted">${esc(e.message)}</p></div>`; }
    }
    function paint() {
      const d = data, out = $("#n-out", view);
      const tabs = [["progress", "Student progress"], ["competition", "Class competition"], ["readers", "Top readers"], ["popular", "Most borrowed"]];
      out.innerHTML = `<div class="metrics" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">${[["Books read", d.totals.books, "#7c5cff", "book"], ["Active readers", d.totals.active, "#22c55e", "users"], ["Students", d.totals.students, "#0ea5e9", "student"], ["Target / student", d.target, "#f59e0b", "star"]].map(([l, v, c, ic]) => `<div class="metric glass" style="--tone:${c}"><div class="ico">${icon(ic, 19)}</div><div class="val">${v}</div><div class="lbl">${l}</div></div>`).join("")}</div>
        <div class="glass card"><h3>Books read per month</h3>${barChart(d.keys.map(monthLabel), [d.keys.map((k) => d.bm[k].b.size), d.keys.map((k) => d.bm[k].r.size)], { names: ["Books read", "Active readers"] })}</div>
        <div class="tabs no-print">${tabs.map(([k, l]) => `<button data-t="${k}" class="${tab === k ? "active" : ""}">${l}</button>`).join("")}</div><div class="glass card" id="n-tab"></div>`;
      const t = $("#n-tab", view); const lvl = (l) => badge(l, { "Target achieved": "ok", "On track": "info", "Needs encouragement": "warn", "Not started": "" }[l]);
      if (tab === "progress") t.innerHTML = `<div class="actions no-print" style="margin-bottom:10px"><button class="btn sm" id="x-prog">${icon("download", 15)} CSV</button></div>` + tableHtml([{ label: "Student", title: true, render: (r) => `<a href="#/history?id=${encodeURIComponent(r.id)}">${esc(r.name)}</a>` }, { label: "Class", key: "cls" }, { label: "Borrowed", key: "borrowed" }, { label: "Books read", render: (r) => `<b>${r.books}</b>` }, { label: "Sessions", key: "sessions" }, { label: "Avg score", key: "avg" }, { label: "Progress", render: (r) => `<div class="progress ${r.pct >= 100 ? "ok" : ""}" style="min-width:90px"><i style="width:${Math.min(100, r.pct)}%"></i></div>` }, { label: "Level", render: (r) => lvl(r.level) }], d.progress.slice(0, 400), { empty: "No active students." });
      if (tab === "competition") t.innerHTML = tableHtml([{ label: "Rank", render: (r) => `<b>#${r.rank}</b> ${medal(r.medal)}` }, { label: "Class", key: "cls", title: true }, { label: "Students", key: "students" }, { label: "Books read", key: "books" }, { label: "Readers", key: "readers" }, { label: "Participation", render: (r) => r.part + "%" }, { label: "Per student", render: (r) => r.per.toFixed(2) }], d.comp, { empty: "No class data yet." });
      if (tab === "readers") t.innerHTML = `<p class="muted" style="margin-top:0">Awards: Gold ≥ ${api.SN("award_gold", 15)}, Silver ≥ ${api.SN("award_silver", 10)}, Bronze ≥ ${api.SN("award_bronze", 5)} books (change in Settings).</p>` + tableHtml([{ label: "Rank", render: (r) => `#${r.rank}` }, { label: "Student", title: true, render: (r) => `<a href="#/history?id=${encodeURIComponent(r.id)}">${esc(r.name)}</a>` }, { label: "Class", key: "cls" }, { label: "Books read", render: (r) => `<b>${r.books}</b>` }, { label: "Sessions", key: "sessions" }, { label: "Award", render: (r) => medal(r.award) }], d.top.slice(0, 50), { empty: "No reading recorded in this period." });
      if (tab === "popular") t.innerHTML = tableHtml([{ label: "Title", title: true, render: (r) => `<b>${esc(r.title)}</b><br><small class="muted">${esc(r.author)}</small>` }, { label: "Accession", key: "acc" }, { label: "Times issued", key: "issues" }, { label: "Different readers", key: "readers" }], d.popular, { empty: "No loans in this period." });
      $(".tabs", out).onclick = (e) => { const b = e.target.closest("[data-t]"); if (b) { tab = b.dataset.t; paint(); } };
      $("#x-prog", out)?.addEventListener("click", () => downloadCSV(`reading_progress_${todayISO()}.csv`, ["ID", "Student", "Class", "Borrowed", "Books read", "Sessions", "Avg score", "Progress %", "Level"], d.progress.map((r) => [r.id, r.name, r.cls, r.borrowed, r.books, r.sessions, r.avg, r.pct, r.level])));
    }
    $("#n-go", view).onclick = run; $("#n-print", view).onclick = () => window.print();
    await run();
  },
};
