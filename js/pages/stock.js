import * as api from "../api.js";
import { $, esc, icon, tableHtml, statusBadge, badge, toast, confirmDialog, fmtDateTime, downloadCSV, todayISO } from "../ui.js";
import { pageHead } from "./shared.js";

export default {
  subtitle: "Shelf-by-shelf scanning with live progress",
  async mount(view) {
    let audit = null, books = [], bmap = new Map(), byCode = new Map(), openSet = new Set(), scanned = new Set(), unknown = [];
    view.innerHTML = pageHead("Stock verification", "Start an audit, then scan continuously. Issued, Lost and Damaged copies are not expected on shelves.",
      `<button class="btn" id="s-csv">${icon("download", 17)} Audit report</button><button class="btn primary" id="s-start">${icon("plus", 17)} Start new audit</button>`) + `
      <div class="grid side">
        <div><div class="glass card"><h3 id="s-title">${icon("scan", 18)} No active audit</h3>
          <div class="progress" aria-label="Progress"><i id="s-bar" style="width:0%"></i></div><p class="muted" id="s-prog" style="margin:8px 0 14px"></p>
          <div class="toolbar"><div class="grow"><input class="big-input" id="s-code" type="text" placeholder="Scan or type accession / barcode, then Enter" autocomplete="off" disabled></div><label class="check"><input type="checkbox" id="s-beep" checked> Beep</label></div>
          <div class="scan-feedback" id="s-fb">Start an audit to begin scanning.</div>
          <div class="actions" style="margin-top:14px"><button class="btn danger" id="s-fin-miss" disabled>Finish · unscanned → Missing</button><button class="btn" id="s-fin-pres" disabled>Finish · unscanned → Present</button></div></div>
          <div class="glass card"><h3>Not yet scanned <select id="s-shelf" style="width:auto;margin-left:auto"><option value="">All shelves</option></select></h3><div id="s-remaining"></div></div></div>
        <div><div class="glass card"><h3>Unknown / unexpected scans</h3><div id="s-unk" class="muted">None.</div></div></div>
      </div>`;
    let ctx; try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
    const beep = (f = 880, d = .12) => { if (!$("#s-beep", view).checked || !ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = .08; o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + d); };
    const fb = (cls, text) => { const f = $("#s-fb", view); f.className = "scan-feedback " + cls; f.textContent = text; };

    async function loadAll() {
      books = await api.fetchAll(() => api.sb.from("books").select("accession_no,barcode,title,shelf_location,status").order("accession_no"));
      bmap = new Map(books.map((b) => [b.accession_no, b])); byCode = new Map(); books.forEach((b) => { byCode.set(b.accession_no, b); if (b.barcode) byCode.set(b.barcode, b); });
      openSet = new Set((await api.fetchAll(() => api.sb.from("loans").select("accession_no").is("return_date", null).order("id"))).map((l) => l.accession_no));
      const { data } = api.must(await api.sb.from("stock_audits").select("*").is("finished_at", null).order("id", { ascending: false }).limit(1)); audit = data?.[0] || null;
      scanned = new Set(audit ? (await api.fetchAll(() => api.sb.from("stock_audit_scans").select("accession_no").eq("audit_id", audit.id).order("id"))).map((s) => s.accession_no) : []);
      paint();
    }
    const expected = () => books.filter((b) => b.status !== "Lost" && b.status !== "Damaged" && !openSet.has(b.accession_no));
    function paint() {
      const exp = expected(), done = exp.filter((b) => scanned.has(b.accession_no)).length, pct = exp.length ? Math.round((100 * done) / exp.length) : 100;
      $("#s-title", view).innerHTML = audit ? `${icon("scan", 18)} Audit #${audit.id} <small class="muted">· started ${fmtDateTime(audit.started_at)}</small>` : `${icon("scan", 18)} No active audit`;
      $("#s-bar", view).style.width = (audit ? pct : 0) + "%"; $("#s-prog", view).textContent = audit ? `${done} of ${exp.length} expected books scanned (${pct}%) · ${exp.length - done} remaining · ${scanned.size} scans total` : "";
      ["#s-code", "#s-fin-miss", "#s-fin-pres"].forEach((s) => ($(s, view).disabled = !audit));
      const shelves = [...new Set(exp.map((b) => b.shelf_location || "").filter(Boolean))].sort(); const sel = $("#s-shelf", view), cur = sel.value; sel.innerHTML = `<option value="">All shelves</option>` + shelves.map((s) => `<option ${s === cur ? "selected" : ""}>${esc(s)}</option>`).join("");
      const rem = exp.filter((b) => !scanned.has(b.accession_no) && (!sel.value || (b.shelf_location || "") === sel.value));
      $("#s-remaining", view).innerHTML = audit ? tableHtml([{ label: "Accession", key: "accession_no" }, { label: "Title", title: true, render: (b) => esc(b.title) }, { label: "Shelf", render: (b) => esc(b.shelf_location || "—") }, { label: "Status", render: (b) => statusBadge(b.status) }], rem.slice(0, 150), { empty: "Everything expected has been scanned. ✅" }) + (rem.length > 150 ? `<p class="muted">Showing 150 of ${rem.length}.</p>` : "") : '<p class="muted">Start an audit to see the checklist.</p>';
      $("#s-unk", view).innerHTML = unknown.length ? unknown.slice(0, 30).map((u) => `<div style="padding:7px 0;border-bottom:1px solid var(--line)">${esc(u)}</div>`).join("") : "None.";
    }
    $("#s-shelf", view).onchange = paint;

    async function scan(code) {
      code = code.trim(); if (!code || !audit) return; const b = byCode.get(code);
      if (!b) { fb("bad", `Unknown code: ${code}`); beep(220, .3); unknown.unshift(`Unknown: ${code}`); return paint(); }
      if (openSet.has(b.accession_no)) { fb("warn", `${b.accession_no} is on the shelf but shows as ISSUED — check the return`); beep(440, .25); unknown.unshift(`Issued but on shelf: ${b.accession_no} • ${b.title}`); }
      if (scanned.has(b.accession_no)) { if (!openSet.has(b.accession_no)) fb("warn", `Already scanned: ${b.accession_no} • ${b.title}`); beep(520, .18); return paint(); }
      const r = await api.sb.from("stock_audit_scans").insert({ audit_id: audit.id, accession_no: b.accession_no });
      if (r.error && !/duplicate|unique/i.test(r.error.message || "")) { fb("bad", api.friendly(r.error)); return; }
      scanned.add(b.accession_no);
      if (b.status === "Missing") { await api.sb.from("books").update({ status: "Present" }).eq("accession_no", b.accession_no); b.status = "Present"; }
      if (!openSet.has(b.accession_no)) { fb("ok", `✓ ${b.accession_no} • ${b.title}${b.shelf_location ? " • Shelf " + b.shelf_location : ""}`); beep(); }
      paint();
    }
    const input = $("#s-code", view);
    input.addEventListener("keydown", async (e) => { if (e.key === "Enter") { e.preventDefault(); const v = input.value; input.value = ""; try { await scan(v); } catch (err) { fb("bad", err.message); } input.focus(); } });

    $("#s-start", view).onclick = async () => {
      if (audit && !(await confirmDialog(`Audit #${audit.id} is still active. Start another one anyway?`))) return;
      try { const { data } = api.must(await api.sb.from("stock_audits").insert({ audit_name: `Stock audit ${todayISO()}` }).select()); audit = Array.isArray(data) ? data[0] : data; scanned = new Set(); unknown = []; await api.log("Stock", "Started stock audit", `Audit #${audit.id}`); fb("", `Audit #${audit.id} started — scan the first book`); paint(); input.focus(); } catch (e) { toast("err", "Could not start audit", e.message); }
    };
    async function finish(target) {
      const exp = expected(), rem = exp.filter((b) => !scanned.has(b.accession_no)); if (!audit) return;
      if (!(await confirmDialog(`${rem.length} unscanned book(s) that are not issued will be marked ${target}. Lost, Damaged and issued books are left unchanged. Finish this audit now?`, { title: `Finish audit — unscanned → ${target}`, okLabel: "Finish audit", danger: target === "Missing" }))) return;
      try {
        const targets = books.filter((b) => b.status !== "Lost" && b.status !== "Damaged" && !openSet.has(b.accession_no) && !scanned.has(b.accession_no) && b.status !== target).map((b) => b.accession_no);
        for (let i = 0; i < targets.length; i += 150) api.must(await api.sb.from("books").update({ status: target }).in("accession_no", targets.slice(i, i + 150)));
        api.must(await api.sb.from("stock_audits").update({ finished_at: new Date().toISOString() }).eq("id", audit.id));
        await api.log("Stock", "Finished stock audit", `Audit #${audit.id}: scanned ${scanned.size}; unscanned → ${target}`); toast("ok", "Audit complete", `${rem.length} unscanned book(s) set to ${target}.`); lastAudit = { id: audit.id, rem: rem.map((b) => ({ ...b })), done: exp.length - rem.length, target }; audit = null; await loadAll();
      } catch (e) { toast("err", "Audit not finished", e.message); }
    }
    let lastAudit = null;
    $("#s-fin-miss", view).onclick = () => finish("Missing"); $("#s-fin-pres", view).onclick = () => finish("Present");
    $("#s-csv", view).onclick = () => {
      const exp = expected(); const rem = audit ? exp.filter((b) => !scanned.has(b.accession_no)) : lastAudit?.rem; if (!rem) return toast("info", "Nothing to export", "Start or finish an audit first.");
      downloadCSV(`stock_audit_unscanned_${todayISO()}.csv`, ["Accession", "Title", "Shelf", "Status"], rem.map((b) => [b.accession_no, b.title, b.shelf_location, b.status]));
    };
    await loadAll(); if (audit) input.focus();
  },
};
