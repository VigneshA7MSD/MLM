/* School Library Manager Web — core helpers (classic script, no build step). */
(function () {
  'use strict';
  const SLM = (window.SLM = window.SLM || {});
  SLM.pages = {};
  SLM.APP_VERSION = '2.3.0-web';

  /* ---------------- icons (Lucide-style, inline) ---------------- */
  const P = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    award: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>',
    book: '<path d="M4 4.5A2.5 2.5 0 016.5 2H20v17H6.5A2.5 2.5 0 004 21.5z"/><path d="M4 21.5A2.5 2.5 0 016.5 19H20"/>',
    users: '<path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8"/>',
    swap: '<path d="M17 3l4 4-4 4"/><path d="M3 7h18"/><path d="M7 21l-4-4 4-4"/><path d="M21 17H3"/>',
    scan: '<path d="M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2"/><path d="M7 12h10"/>',
    alert: '<path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    read: '<path d="M2 4h6a4 4 0 014 4v13a3 3 0 00-3-3H2z"/><path d="M22 4h-6a4 4 0 00-4 4v13a3 3 0 013-3h7z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0116 0v1"/>',
    history: '<path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    file: '<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M14.8 9A2 2 0 0013 8h-2a2 2 0 000 4h2a2 2 0 010 4h-2a2 2 0 01-1.8-1M12 6v2M12 16v2"/>',
    gift: '<path d="M20 12v10H4V12M2 7h20v5H2zM12 22V7"/><path d="M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z"/>',
    news: '<path d="M4 4h13a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2z"/><path d="M19 8h2v10a2 2 0 01-2 2M8 8h7M8 12h7M8 16h4"/>',
    cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 002 1.6h9.7a2 2 0 002-1.6L23 6H6"/>',
    bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L21 2M16 7l3 3M18 5l2 2"/>',
    menu: '', search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6"/>',
    download: '<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><path d="M6 14h12v8H6z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>',
    out: '<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>', chevl: '<path d="M15 18l-6-6 6-6"/>', chevr: '<path d="M9 18l6-6-6-6"/>',
    panel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>', check: '<path d="M20 6L9 17l-5-5"/>',
    db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
    more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    lib: '<path d="M3 21h18M5 21V10l7-6 7 6v11M9 21v-6h6v6"/>',
  };
  SLM.icon = (n, cls) => `<svg class="i ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

  /* ---------------- tiny utils ---------------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  SLM.esc = esc;
  SLM.$ = (sel, root) => (root || document).querySelector(sel);
  SLM.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  SLM.el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  SLM.debounce = (fn, ms = 220) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const pad = (n) => String(n).padStart(2, '0');
  const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  SLM.today = () => isoOf(new Date());
  SLM.isoOf = isoOf;
  SLM.addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoOf(d); };
  SLM.daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
  SLM.fmtDate = (iso) => { if (!iso) return '–'; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso); return m ? `${m[3]}-${m[2]}-${m[1]}` : iso; };
  SLM.fmtDateTime = (iso) => { if (!iso) return '–'; const d = new Date(iso); return isNaN(d) ? iso : `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  SLM.monthKey = (iso) => (iso || '').slice(0, 7);
  SLM.money = (n, code) => {
    code = code || SLM.setting('currency_code', 'INR');
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(Number(n) || 0); }
    catch { return `${code} ${(Number(n) || 0).toFixed(2)}`; }
  };
  SLM.currencies = () => { try { return Intl.supportedValuesOf('currency'); } catch { return ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD', 'NPR', 'LKR', 'BDT', 'PKR']; } };
  SLM.num = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
  SLM.classKey = (c) => { const m = /^(\d+)/.exec(String(c || '').trim()); return m ? [parseInt(m[1], 10), String(c)] : [999, String(c)]; };
  SLM.classSort = (a, b) => { const x = SLM.classKey(a), y = SLM.classKey(b); return x[0] - y[0] || x[1].localeCompare(y[1]); };

  /* ---------------- toast / modal / confirm ---------------- */
  SLM.toast = (msg, type = 'ok', ms = 4200) => {
    const box = document.getElementById('toasts'); if (!box) return;
    const t = SLM.el(`<div class="toast glass ${type}" role="status"><div style="flex:1">${esc(msg)}</div></div>`);
    box.appendChild(t); setTimeout(() => t.remove(), ms);
  };
  SLM.modal = ({ title, body, size = '', buttons = [], onOpen, closeOnBack = true }) => {
    const back = SLM.el(`<div class="modal-back" role="dialog" aria-modal="true"><div class="modal glass ${size}">
      <div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" data-x aria-label="Close">${SLM.icon('x')}</button></div>
      <div class="modal-body"></div><div class="modal-foot"></div></div></div>`);
    const bodyEl = SLM.$('.modal-body', back);
    if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
    const ctrl = { el: back, body: bodyEl, close() { document.removeEventListener('keydown', onKey); back.remove(); } };
    const onKey = (e) => { if (e.key === 'Escape') ctrl.close(); };
    document.addEventListener('keydown', onKey);
    const foot = SLM.$('.modal-foot', back);
    buttons.forEach((b) => {
      const btn = SLM.el(`<button type="button" class="btn ${b.cls || ''}">${esc(b.label)}</button>`);
      btn.onclick = async () => {
        if (b.onClick) { btn.disabled = true; try { const r = await b.onClick(ctrl); if (r === false) return; } catch (e) { SLM.toast(e.message || String(e), 'bad'); return; } finally { btn.disabled = false; } }
        ctrl.close();
      };
      foot.appendChild(btn);
    });
    if (!buttons.length) foot.remove();
    SLM.$('[data-x]', back).onclick = ctrl.close;
    if (closeOnBack) back.addEventListener('mousedown', (e) => { if (e.target === back) ctrl.close(); });
    document.body.appendChild(back);
    const first = SLM.$('input:not([type=hidden]):not([readonly]), select, textarea', back); if (first && window.innerWidth > 700) first.focus();
    if (onOpen) onOpen(ctrl);
    return ctrl;
  };
  SLM.confirm = (msg, { title = 'Please confirm', ok = 'Confirm', danger = false } = {}) => new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const m = SLM.modal({ title, size: 'narrow', body: `<p>${esc(msg)}</p>`, buttons: [
      { label: 'Cancel', cls: 'ghost', onClick: () => fin(false) }, { label: ok, cls: danger ? 'bad' : '', onClick: () => fin(true) }] });
    m.el.addEventListener('click', (e) => { if (e.target.closest('[data-x]') || e.target === m.el) fin(false); });
  });
  SLM.busy = (el) => { el.innerHTML = '<div class="loader"><div class="spinner"></div></div>'; };

  /* ---------------- Supabase client + data layer ---------------- */
  SLM.init = () => {
    const cfg = window.SLM_CONFIG || {};
    SLM.configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/YOUR[_-]/i.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY));
    if (!SLM.configured) return false;
    SLM.sb = window.__SLM_MOCK ? window.__SLM_MOCK : window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
    return true;
  };
  const friendly = (err) => {
    const m = err.message || String(err);
    if (/duplicate key/i.test(m)) return 'That record already exists (duplicate ID / number).';
    if (/foreign key/i.test(m)) return 'This record is linked to other records and cannot be changed/removed.';
    if (/row-level security/i.test(m)) return 'Permission denied. Your account may be inactive or lacks the required role.';
    if (/violates check constraint/i.test(m)) return 'One of the values is not allowed: ' + m;
    return m;
  };
  SLM.cache = {};
  const db = (SLM.db = {
    async all(table, { force = false, order } = {}) {
      if (!force && SLM.cache[table]) return SLM.cache[table];
      const out = []; const size = 1000;
      for (let from = 0; ; from += size) {
        let q = SLM.sb.from(table).select('*');
        if (order) q = q.order(order);
        const { data, error } = await q.range(from, from + size - 1);
        if (error) throw new Error(friendly(error));
        out.push(...data); if (data.length < size) break;
      }
      return (SLM.cache[table] = out);
    },
    invalidate(...tables) { tables.forEach((t) => delete SLM.cache[t]); },
    async insert(table, rows) {
      const { data, error } = await SLM.sb.from(table).insert(rows).select();
      if (error) throw new Error(friendly(error)); db.invalidate(table); return data;
    },
    async update(table, match, patch) {
      let q = SLM.sb.from(table).update(patch);
      Object.entries(match).forEach(([k, v]) => { q = q.eq(k, v); });
      const { data, error } = await q.select();
      if (error) throw new Error(friendly(error)); db.invalidate(table); return data;
    },
    async upsert(table, rows, onConflict) {
      const { data, error } = await SLM.sb.from(table).upsert(rows, onConflict ? { onConflict } : undefined).select();
      if (error) throw new Error(friendly(error)); db.invalidate(table); return data;
    },
    async remove(table, match) {
      let q = SLM.sb.from(table).delete();
      Object.entries(match).forEach(([k, v]) => { q = q.eq(k, v); });
      const { error } = await q; if (error) throw new Error(friendly(error)); db.invalidate(table);
    },
  });

  /* settings (cached key/value) */
  SLM.settings = {};
  SLM.loadSettings = async () => { const rows = await db.all('settings', { force: true }); SLM.settings = Object.fromEntries(rows.map((r) => [r.key, r.value])); };
  SLM.setting = (k, d = '') => (SLM.settings[k] !== undefined && SLM.settings[k] !== '' ? SLM.settings[k] : d);
  SLM.saveSettings = async (obj) => { await db.upsert('settings', Object.entries(obj).map(([key, value]) => ({ key, value: String(value) })), 'key'); Object.assign(SLM.settings, obj); };

  /* activity log */
  SLM.username = () => (SLM.user && (SLM.user.profile?.username || SLM.user.email)) || '';
  SLM.log = async (category, action, details = '') => {
    try { await SLM.sb.from('activity_log').insert({ username: SLM.username(), computer: navigator.platform || 'web', category, action, details }); } catch { /* never block the UI */ }
  };
  SLM.isAdmin = () => SLM.user?.profile?.role === 'Administrator';

  /* ---------------- CSV ---------------- */
  SLM.toCSV = (rows, cols) => {
    const q = (v) => { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return [cols.map((c) => q(c.label || c.key)).join(','), ...rows.map((r) => cols.map((c) => q(c.get ? c.get(r) : r[c.key])).join(','))].join('\r\n');
  };
  SLM.download = (name, text, type = 'text/csv;charset=utf-8') => {
    const blob = new Blob(['﻿' + text], { type }); const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  SLM.parseCSV = (text) => {
    text = text.replace(/^﻿/, ''); const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
      else cur += c;
    }
    row.push(cur); if (row.some((x) => x !== '')) rows.push(row);
    if (!rows.length) return [];
    const head = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
    return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
  };

  /* ---------------- forms ---------------- */
  const optList = (o) => (typeof o === 'function' ? o() : o || []).map((x) => (typeof x === 'object' ? x : { value: x, label: x }));
  SLM.fieldHTML = (f, v) => {
    const val = v ?? f.default ?? '';
    const req = f.required ? '<span class="req">*</span>' : '';
    const ro = f.readonly ? 'readonly' : '';
    const id = `f_${f.name}`; const span = f.span ? 'span2' : '';
    if (f.type === 'checkbox') return `<label class="fld chk ${span}"><input type="checkbox" id="${id}" name="${f.name}" ${val === true || val === 1 || val === 'true' ? 'checked' : ''}> ${esc(f.label)}</label>`;
    let ctl;
    if (f.type === 'select') {
      const opts = optList(f.options); const has = opts.some((o) => String(o.value) === String(val));
      ctl = `<select id="${id}" name="${f.name}" ${f.required ? 'required' : ''}>${f.blank !== false && !f.required ? '<option value=""></option>' : ''}${!has && val !== '' ? `<option value="${esc(val)}" selected>${esc(val)}</option>` : ''}${opts.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(val) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
    } else if (f.type === 'textarea') ctl = `<textarea id="${id}" name="${f.name}" ${ro} ${f.required ? 'required' : ''} placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea>`;
    else ctl = `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(val)}" ${ro} ${f.required ? 'required' : ''} ${f.step ? `step="${f.step}"` : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.list ? `list="${f.list}"` : ''} placeholder="${esc(f.placeholder || '')}" autocomplete="off">`;
    return `<label class="fld ${span}">${esc(f.label)}${req}${ctl}</label>`;
  };
  SLM.formHTML = (fields, values = {}) => `<form class="form-grid" novalidate>${fields.map((f) => SLM.fieldHTML(f, values[f.name])).join('')}</form>`;
  SLM.readForm = (form, fields) => {
    const out = {};
    for (const f of fields) {
      const el = form.elements[f.name]; if (!el) continue;
      if (f.type === 'checkbox') out[f.name] = el.checked;
      else { let v = el.value.trim(); if (f.type === 'number') v = v === '' ? null : Number(v); out[f.name] = v; }
    }
    for (const f of fields) if (f.required && (out[f.name] === '' || out[f.name] == null)) { form.elements[f.name]?.focus(); throw new Error(`${f.label} is required.`); }
    return out;
  };

  /* ---------------- generic CRUD page ---------------- */
  SLM.badge = (text, kind) => `<span class="badge ${kind || ''}">${esc(text)}</span>`;
  SLM.crud = (root, cfg) => {
    const st = { rows: [], q: '', filters: {}, sort: cfg.sort || null, page: 1, per: 25 };
    const pk = cfg.pk;
    root.innerHTML = `<div class="page">
      <div class="page-head"><div><h1>${esc(cfg.title)}</h1><p>${esc(cfg.subtitle || '')}</p></div>
        <div class="actions no-print" id="hdr"></div></div>
      <div class="glass panel"><div class="toolbar no-print" id="tb"></div><div id="tbl"></div><div class="pager no-print" id="pg"></div></div></div>`;
    const hdr = SLM.$('#hdr', root), tb = SLM.$('#tb', root), tbl = SLM.$('#tbl', root), pg = SLM.$('#pg', root);
    if (cfg.canAdd !== false) hdr.insertAdjacentHTML('beforeend', `<button class="btn" data-add>${SLM.icon('plus')} Add ${esc(cfg.noun || 'record')}</button>`);
    (cfg.headerActions || []).forEach((a, i) => hdr.insertAdjacentHTML('beforeend', `<button class="btn ghost" data-ha="${i}">${a.icon ? SLM.icon(a.icon) : ''} ${esc(a.label)}</button>`));
    if (cfg.importer) hdr.insertAdjacentHTML('beforeend', `<button class="btn ghost" data-imp>${SLM.icon('upload')} Import CSV</button>`);
    hdr.insertAdjacentHTML('beforeend', `<button class="btn ghost" data-exp>${SLM.icon('download')} Export</button>`);

    tb.innerHTML = `<div class="grow">${SLM.icon('search')}<input type="search" id="q" placeholder="Search ${esc((cfg.title || '').toLowerCase())}…"></div>` +
      (cfg.filters || []).map((f) => `<select data-filter="${f.key}" aria-label="${esc(f.label)}"><option value="">${esc(f.label)}: All</option>${optList(f.options).map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select>`).join('');

    const view = () => {
      let rows = st.rows;
      const q = st.q.toLowerCase();
      if (q) rows = rows.filter((r) => (cfg.search || cfg.columns.map((c) => c.key)).some((k) => String(r[k] ?? '').toLowerCase().includes(q)));
      for (const [k, v] of Object.entries(st.filters)) if (v) rows = rows.filter((r) => String(r[k]) === v);
      if (st.sort) { const { key, dir } = st.sort; const col = cfg.columns.find((c) => c.key === key); rows = [...rows].sort((a, b) => { const x = col?.sortVal ? col.sortVal(a) : a[key], y = col?.sortVal ? col.sortVal(b) : b[key]; return (x == null ? '' : x) > (y == null ? '' : y) ? dir : (x == null ? '' : x) < (y == null ? '' : y) ? -dir : 0; }); }
      return rows;
    };
    const draw = () => {
      const rows = view(); const pages = Math.max(1, Math.ceil(rows.length / st.per)); st.page = Math.min(st.page, pages);
      const slice = rows.slice((st.page - 1) * st.per, st.page * st.per);
      const acts = cfg.rowActions || [];
      tbl.innerHTML = `<div class="table-wrap"><table class="tbl cards"><thead><tr>${cfg.columns.map((c) => `<th class="sortable" data-sort="${c.key}">${esc(c.label)}${st.sort?.key === c.key ? (st.sort.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}<th class="no-print"></th></tr></thead><tbody>${
        slice.length ? slice.map((r) => `<tr data-pk="${esc(r[pk])}">${cfg.columns.map((c) => `<td data-label="${esc(c.label)}">${c.render ? c.render(r) : esc(r[c.key] ?? '')}</td>`).join('')}<td class="actions-col no-print">${
          acts.filter((a) => !a.show || a.show(r)).map((a, i) => `<button class="btn sm ghost" data-ra="${cfg.rowActions.indexOf(a)}" title="${esc(a.label)}">${a.icon ? SLM.icon(a.icon) : ''}${esc(a.label)}</button>`).join(' ')
        } ${cfg.canEdit === false ? '' : `<button class="icon-btn" style="width:32px;height:32px" data-edit title="Edit">${SLM.icon('edit')}</button>`}${cfg.canDelete === false ? '' : ` <button class="icon-btn" style="width:32px;height:32px;color:var(--bad)" data-del title="Delete">${SLM.icon('trash')}</button>`}</td></tr>`).join('')
        : `<tr><td colspan="${cfg.columns.length + 1}" class="empty">No records found.</td></tr>`}</tbody></table></div>`;
      pg.innerHTML = `<span>${rows.length} record${rows.length === 1 ? '' : 's'}</span><span class="actions"><button class="btn sm ghost" data-pp ${st.page <= 1 ? 'disabled' : ''}>${SLM.icon('chevl')}</button> Page ${st.page} / ${pages} <button class="btn sm ghost" data-np ${st.page >= pages ? 'disabled' : ''}>${SLM.icon('chevr')}</button></span>`;
    };
    const load = async (force) => { SLM.busy(tbl); try { st.rows = await db.all(cfg.table, { force, order: cfg.order }); if (cfg.afterLoad) await cfg.afterLoad(st.rows); draw(); } catch (e) { tbl.innerHTML = `<div class="empty">${esc(e.message)}</div>`; } };
    const reload = () => load(true);

    const openForm = (row) => {
      const editing = !!row; const fields = typeof cfg.fields === 'function' ? cfg.fields(row) : cfg.fields;
      const form = SLM.el(SLM.formHTML(fields.map((f) => (editing && f.name === pk && !f.editablePk ? { ...f, readonly: true } : f)), row || (cfg.defaults ? cfg.defaults() : {})));
      SLM.modal({ title: `${editing ? 'Edit' : 'Add'} ${cfg.noun || 'record'}`, size: cfg.modalSize || '', body: form, buttons: [
        { label: 'Cancel', cls: 'ghost' },
        { label: editing ? 'Save changes' : 'Save', onClick: async () => {
          let v = SLM.readForm(form, fields); if (cfg.beforeSave) v = (await cfg.beforeSave(v, row)) || v;
          if (editing) { const patch = { ...v }; if (!fields.find((f) => f.name === pk)?.editablePk) delete patch[pk]; await db.update(cfg.table, { [pk]: row[pk] }, patch); SLM.log(cfg.logCat || cfg.title, `Updated ${cfg.noun}`, String(row[pk])); }
          else { await db.insert(cfg.table, v); SLM.log(cfg.logCat || cfg.title, `Added ${cfg.noun}`, String(v[pk] ?? '')); }
          if (cfg.afterSave) await cfg.afterSave(v, row);
          SLM.toast(`${cfg.noun || 'Record'} saved.`); reload();
        } }] });
    };
    const find = (tr) => st.rows.find((r) => String(r[pk]) === tr.dataset.pk);
    root.addEventListener('click', async (e) => {
      const t = e.target;
      try {
        if (t.closest('[data-add]')) return openForm(null);
        const ha = t.closest('[data-ha]'); if (ha) return cfg.headerActions[+ha.dataset.ha].fn({ reload, rows: st.rows, view });
        if (t.closest('[data-exp]')) { SLM.download(`${cfg.exportName || cfg.table}_${SLM.today()}.csv`, SLM.toCSV(view(), cfg.exportCols || cfg.columns.map((c) => ({ key: c.key, label: c.label })))); return; }
        if (t.closest('[data-imp]')) return importCSV();
        const th = t.closest('[data-sort]'); if (th) { const k = th.dataset.sort; st.sort = st.sort?.key === k ? { key: k, dir: -st.sort.dir } : { key: k, dir: 1 }; return draw(); }
        if (t.closest('[data-pp]')) { st.page--; return draw(); } if (t.closest('[data-np]')) { st.page++; return draw(); }
        const tr = t.closest('tr[data-pk]'); if (!tr) return; const row = find(tr);
        if (t.closest('[data-edit]')) return openForm(row);
        if (t.closest('[data-del]')) { if (await SLM.confirm(`Delete this ${cfg.noun || 'record'} (${row[pk]})? This cannot be undone.`, { ok: 'Delete', danger: true })) { await db.remove(cfg.table, { [pk]: row[pk] }); SLM.log(cfg.logCat || cfg.title, `Deleted ${cfg.noun}`, String(row[pk])); SLM.toast('Deleted.'); reload(); } return; }
        const ra = t.closest('[data-ra]'); if (ra) return cfg.rowActions[+ra.dataset.ra].fn(row, { reload, openForm });
      } catch (err) { SLM.toast(err.message || String(err), 'bad'); }
    });
    SLM.$('#q', root).addEventListener('input', SLM.debounce((e) => { st.q = e.target.value; st.page = 1; draw(); }));
    root.addEventListener('change', (e) => { const f = e.target.closest('[data-filter]'); if (f) { st.filters[f.dataset.filter] = f.value; st.page = 1; draw(); } });

    async function importCSV() {
      const input = document.createElement('input'); input.type = 'file'; input.accept = '.csv,text/csv';
      input.onchange = async () => {
        try {
          const text = await input.files[0].text(); const recs = SLM.parseCSV(text); if (!recs.length) throw new Error('No rows found in the file.');
          const imp = cfg.importer; const allowed = imp.columns; const ok = [];
          recs.forEach((r) => { const o = {}; allowed.forEach((k) => { if (r[k] !== undefined && r[k] !== '') o[k] = r[k]; }); if (imp.map) imp.map(o); if (o[imp.required || pk]) ok.push(o); });
          if (!ok.length) throw new Error(`Required column "${imp.required || pk}" not found. Expected columns: ${allowed.join(', ')}`);
          if (!(await SLM.confirm(`Import ${ok.length} row(s)? Existing rows with the same ${pk} will be updated.`, { ok: 'Import' }))) return;
          for (let i = 0; i < ok.length; i += 200) await db.upsert(cfg.table, ok.slice(i, i + 200), pk);
          SLM.log(cfg.logCat || cfg.title, 'CSV import', `${ok.length} rows`); SLM.toast(`Imported ${ok.length} rows.`); reload();
        } catch (err) { SLM.toast(err.message, 'bad', 7000); }
      };
      input.click();
    }
    load();
    return { reload };
  };

  /* ---------------- lookups shared across pages ---------------- */
  SLM.bookMap = async () => new Map((await db.all('books')).map((b) => [b.accession_no, b]));
  SLM.memberMap = async () => new Map((await db.all('members')).map((m) => [m.member_id, m]));
  SLM.resolveBook = async (code) => { code = (code || '').trim(); if (!code) return null; return (await db.all('books')).find((b) => b.accession_no === code || (b.barcode && b.barcode === code)) || null; };

  /* ---------------- overdue fines ---------------- */
  SLM.syncOverdueFines = async () => {
    const grace = SLM.num(SLM.setting('fine_grace_days', 0)); const rS = SLM.num(SLM.setting('student_daily_fine', 0)), rT = SLM.num(SLM.setting('staff_daily_fine', 0));
    if (rS <= 0 && rT <= 0) return 0;
    const [loans, members, charges] = await Promise.all([db.all('loans', { force: true }), SLM.memberMap(), db.all('fine_charges', { force: true })]);
    const byLoan = new Map(charges.filter((c) => c.charge_type === 'Overdue' && c.loan_id).map((c) => [c.loan_id, c]));
    const today = SLM.today(); const inserts = []; const updates = [];
    for (const l of loans) {
      const m = members.get(l.member_id); if (!m) continue; const rate = m.member_type === 'Student' ? rS : rT; if (rate <= 0) continue;
      const end = l.return_date || today; const late = SLM.daysBetween(l.due_date, end) - grace; if (late <= 0) continue;
      const amount = Math.round(late * rate * 100) / 100; const ex = byLoan.get(l.id);
      if (!ex) inserts.push({ member_id: l.member_id, loan_id: l.id, charge_type: 'Overdue', amount, description: `${l.accession_no} — ${late} day(s) overdue` });
      else if (!l.return_date && Math.abs(ex.amount - amount) > 0.001 && amount >= ex.paid_amount) updates.push({ id: ex.id, amount, description: `${l.accession_no} — ${late} day(s) overdue` });
    }
    if (inserts.length) await db.insert('fine_charges', inserts);
    for (const u of updates) await db.update('fine_charges', { id: u.id }, { amount: u.amount, description: u.description });
    if (inserts.length || updates.length) db.invalidate('fine_charges');
    return inserts.length + updates.length;
  };
  SLM.outstanding = (charges, memberId, type) => charges.filter((c) => c.member_id === memberId && (!type || c.charge_type === type)).reduce((s, c) => s + (Number(c.amount) - Number(c.paid_amount)), 0);

  /* ---------------- reading analytics (ports of library_core.py) ---------------- */
  SLM.award = (n) => { const g = SLM.num(SLM.setting('award_gold', 15)), s = SLM.num(SLM.setting('award_silver', 10)), b = SLM.num(SLM.setting('award_bronze', 5)); return n >= g ? 'Gold' : n >= s ? 'Silver' : n >= b ? 'Bronze' : ''; };
  SLM.awardBadge = (n) => { const a = SLM.award(n); return a ? `<span class="badge ${a.toLowerCase()}">${a}</span>` : ''; };
  SLM.period = (choice, from, to) => {
    const t = new Date(); const y = t.getFullYear(), m = t.getMonth(); const start = SLM.num(SLM.setting('academic_year_start_month', 4), 4);
    const iso = (d) => isoOf(d);
    switch (choice) {
      case 'This month': return [iso(new Date(y, m, 1)), SLM.today()];
      case 'Last month': return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
      case 'Last 3 months': return [iso(new Date(y, m - 2, 1)), SLM.today()];
      case 'Academic year': { const sy = m + 1 >= start ? y : y - 1; return [iso(new Date(sy, start - 1, 1)), SLM.today()]; }
      case 'Calendar year': return [iso(new Date(y, 0, 1)), SLM.today()];
      case 'Custom': return [from || SLM.today(), to || SLM.today()];
      default: return ['1900-01-01', SLM.today()];
    }
  };
  SLM.PERIODS = ['This month', 'Last month', 'Last 3 months', 'Academic year', 'Calendar year', 'All time', 'Custom'];
  SLM.monthsBetween = (a, b) => { const out = []; let [y, m] = a.slice(0, 7).split('-').map(Number); const [y2, m2] = b.slice(0, 7).split('-').map(Number); while (y < y2 || (y === y2 && m <= m2)) { out.push(`${y}-${pad(m)}`); if (++m > 12) { m = 1; y++; } if (out.length > 120) break; } return out; };
  /* "books read" per student = distinct books returned (loans) + completed individual reading entries in the period */
  SLM.booksReadByStudent = async (a, b) => {
    const [loans, reads, members] = await Promise.all([db.all('loans'), db.all('individual_student_reading'), SLM.memberMap()]);
    const map = new Map(); const add = (mid, key) => { if (!map.has(mid)) map.set(mid, new Set()); map.get(mid).add(key); };
    loans.forEach((l) => { if (l.return_date && l.return_date >= a && l.return_date <= b && members.get(l.member_id)?.member_type === 'Student') add(l.member_id, l.accession_no + '|' + l.issue_date); });
    reads.forEach((r) => { if (r.reading_status === 'Completed' && r.book_accession_no && r.reading_date >= a && r.reading_date <= b) add(r.member_id, r.book_accession_no + '|r' + r.reading_date); });
    return { map, members };
  };
})();
