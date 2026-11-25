/* UI helpers: icons, formatting, toasts, modals, tables, forms, charts, CSV. */
import { currencySymbol, currencyDecimals } from "./currencies.js";

/* ------------------------------ icons ------------------------------ */
const P = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15v3M12 9v9M17 5v13"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  books: '<path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="m16.5 5.5 3.8 1-3.6 13.4-3.8-1z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
  swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/>',
  coins: '<circle cx="9" cy="9" r="6"/><path d="M15.5 6.3A6 6 0 1 1 9 20.8"/><path d="M9 7v4M7.5 9h3"/>',
  alert: '<path d="m10.3 3.9-8.5 14.7A2 2 0 0 0 3.5 21.5h17a2 2 0 0 0 1.7-2.9L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M7 12h10"/>',
  class: '<path d="M2 9 12 4l10 5-10 5z"/><path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5"/>',
  student: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 21a7 7 0 0 1 14 0"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  star: '<path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.4 8.4 8 9.5 4.6-1.1 8-4.5 8-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5M4 21h16"/>',
  print: '<path d="M6 9V3h12v6M6 18H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-2"/><path d="M6 14h12v7H6z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  check: '<path d="m5 13 4 4L19 7"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  chevL: '<path d="m15 18-6-6 6-6"/>', chevR: '<path d="m9 18 6-6-6-6"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  mag: '<path d="M4 5h16v14H4z"/><path d="M4 5l8 7 8-7"/>',
  gift: '<path d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7"/><path d="M12 7a3 3 0 1 0-3-3c0 1.7 3 3 3 3zm0 0a3 3 0 1 1 3-3c0 1.7-3 3-3 3z"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 7H6"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  barcode: '<path d="M4 5v14M7 5v14M11 5v14M14 5v14M18 5v14M20 5v14"/>',
};
export const icon = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.info}</svg>`;

/* --------------------------- formatting --------------------------- */
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const isoDate = (d) => { const x = d instanceof Date ? d : new Date(d); const z = new Date(x.getTime() - x.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
export const todayISO = () => isoDate(new Date());
export const addDaysISO = (n, from) => { const d = from ? new Date(from + "T00:00:00") : new Date(); d.setDate(d.getDate() + n); return isoDate(d); };
export const fmtDate = (iso) => { if (!iso) return ""; const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : String(iso); };
export const fmtDateTime = (ts) => { if (!ts) return ""; const d = new Date(ts); if (isNaN(d)) return String(ts); return `${fmtDate(isoDate(d))} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
export const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 864e5);
export const money = (n, cur = "INR") => { const dec = currencyDecimals(cur); const v = Number(n || 0); return `${currencySymbol(cur)}${v.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec })}`; };
export const initials = (s) => String(s || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const classSortKey = (c) => String(c || "").split(/(\d+)/).map((p) => (/^\d+$/.test(p) ? p.padStart(6, "0") : p.toLowerCase())).join("");
export const monthLabel = (ym) => { const [y, m] = ym.split("-"); return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m - 1] + " " + y.slice(2); };

/* ---------------------------- DOM utils ---------------------------- */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function el(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }

/* ----------------------------- toasts ----------------------------- */
export function toast(type, title, msg = "") {
  let root = $(".toasts"); if (!root) { root = el('<div class="toasts" role="status" aria-live="polite"></div>'); document.body.appendChild(root); }
  const ic = { ok: "check", err: "x", warn: "alert", info: "info" }[type] || "info";
  const t = el(`<div class="toast glass ${type}"><div class="t-ico">${icon(ic, 15)}</div><div><b>${esc(title)}</b>${msg ? `<span>${esc(msg)}</span>` : ""}</div></div>`);
  root.appendChild(t); setTimeout(() => { t.style.transition = "opacity .3s, transform .3s"; t.style.opacity = 0; t.style.transform = "translateX(20px)"; setTimeout(() => t.remove(), 320); }, type === "err" ? 6500 : 3800);
}

/* ----------------------------- modals ----------------------------- */
export function modal({ title, body = "", size = "", actions = [], onOpen, dismissible = true }) {
  const root = el(`<div class="modal-root" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal glass ${size}"><div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-x aria-label="Close">${icon("x", 18)}</button></div><div class="modal-body"></div><div class="modal-foot"></div></div></div>`);
  const bodyEl = $(".modal-body", root); typeof body === "string" ? (bodyEl.innerHTML = body) : bodyEl.appendChild(body);
  const foot = $(".modal-foot", root); if (!actions.length) foot.remove();
  const prevFocus = document.activeElement;
  const api = { el: root, body: bodyEl, close() { root.remove(); document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prevFocus?.focus?.(); } };
  const onKey = (e) => { if (e.key === "Escape" && dismissible) api.close(); };
  document.addEventListener("keydown", onKey);
  actions.forEach((a) => { const b = el(`<button type="button" class="btn ${a.cls || ""}">${a.icon ? icon(a.icon, 17) : ""}${esc(a.label)}</button>`); b.onclick = async () => { b.disabled = true; try { const r = await a.onClick?.(api); if (r !== false && !a.keepOpen) api.close(); } finally { if (document.body.contains(b)) b.disabled = false; } }; foot.appendChild(b); });
  $("[data-x]", root).onclick = () => api.close();
  root.addEventListener("mousedown", (e) => { if (e.target === root && dismissible) api.close(); });
  document.body.appendChild(root); document.body.style.overflow = "hidden";
  (bodyEl.querySelector("input:not([type=hidden]),select,textarea") || $("[data-x]", root)).focus?.({ preventScroll: true });
  onOpen?.(api); return api;
}
export const confirmDialog = (message, { title = "Please confirm", okLabel = "Confirm", danger = false } = {}) =>
  new Promise((resolve) => { let done = false; const m = modal({ title, size: "sm", body: `<p style="margin:0">${esc(message)}</p>`, actions: [{ label: "Cancel", onClick: () => { if (!done) { done = true; resolve(false); } } }, { label: okLabel, cls: danger ? "danger" : "primary", onClick: () => { done = true; resolve(true); } }] }); $("[data-x]", m.el).addEventListener("click", () => { if (!done) { done = true; resolve(false); } }); });

/* ----------------------------- tables ----------------------------- */
/** cols: [{label, key, render(row)=>html, cls, title:true}] */
export function tableHtml(cols, rows, { empty = "No records found.", rowAttr } = {}) {
  const head = cols.map((c) => `<th class="${c.cls || ""}">${esc(c.label)}</th>`).join("");
  const body = rows.length ? rows.map((r, i) => `<tr ${rowAttr ? rowAttr(r, i) : ""}>${cols.map((c) => `<td data-label="${esc(c.label)}" class="${c.cls || ""} ${c.title ? "cell-title" : ""}">${c.render ? c.render(r, i) : esc(r[c.key])}</td>`).join("")}</tr>`).join("") : `<tr class="empty"><td colspan="${cols.length}">${esc(empty)}</td></tr>`;
  return `<div class="table-wrap"><table class="t"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
export const badge = (text, tone = "") => `<span class="badge ${tone}">${esc(text)}</span>`;
export const statusBadge = (s) => badge(s, { Present: "ok", Available: "ok", Active: "ok", Returned: "ok", Completed: "ok", Issued: "info", "In Progress": "info", Pending: "warn", Ready: "info", "Returned late": "warn", "Needs Support": "warn", OVERDUE: "bad", Overdue: "bad", Missing: "warn", Lost: "bad", Damaged: "warn", Inactive: "", Absent: "", Cancelled: "", Expired: "", Fulfilled: "ok" }[s] ?? "");

/* ------------------------------ forms ------------------------------ */
/** f: {name,label,type,req,options,hint,full,value,placeholder,attrs} */
export function fieldHtml(f) {
  const id = "f_" + f.name; const v = f.value ?? ""; const req = f.req ? " required" : ""; const ph = f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ""; const at = f.attrs || "";
  let input;
  if (f.type === "select") input = `<select id="${id}" name="${f.name}"${req} ${at}>${(f.options || []).map((o) => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}"${String(val) === String(v) ? " selected" : ""}>${esc(lab)}</option>`; }).join("")}</select>`;
  else if (f.type === "textarea") input = `<textarea id="${id}" name="${f.name}"${req}${ph} ${at}>${esc(v)}</textarea>`;
  else if (f.type === "checkbox") return `<div class="field ${f.full ? "full" : ""}"><label class="check"><input type="checkbox" id="${id}" name="${f.name}" ${v ? "checked" : ""} ${at}> ${esc(f.label)}</label></div>`;
  else input = `<input id="${id}" name="${f.name}" type="${f.type || "text"}" value="${esc(v)}"${req}${ph} ${at} ${f.type === "number" ? 'inputmode="decimal"' : ""} autocomplete="off">`;
  return `<div class="field ${f.full ? "full" : ""}"><label for="${id}">${esc(f.label)}${f.req ? ' <span class="req">*</span>' : ""}</label>${input}${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ""}</div>`;
}
export const formHtml = (fields) => `<form class="form" novalidate>${fields.map(fieldHtml).join("")}</form>`;
export function readForm(root) {
  const out = {}; $$("input[name],select[name],textarea[name]", root).forEach((i) => { out[i.name] = i.type === "checkbox" ? i.checked : i.value.trim(); }); return out;
}
export function validateForm(root) {
  const bad = $$("[required]", root).find((i) => !String(i.value).trim()); if (bad) { bad.focus(); bad.style.borderColor = "var(--danger)"; toast("warn", "Missing details", `${(bad.closest(".field")?.querySelector("label")?.textContent || bad.name).replace("*", "").trim()} is required.`); return false; } return true;
}

/* ------------------------------ charts ------------------------------ */
export function barChart(labels, series, { names = [], height } = {}) {
  const max = Math.max(1, ...series.flat());
  const cols = labels.map((l, i) => `<div class="bar-col"><em>${series.map((s) => s[i]).filter((x, j) => j === 0 || x).join("/")}</em><div class="bar-stack">${series.map((s, j) => `<div class="bar ${j ? "b2" : ""}" style="height:${Math.max(2, (s[i] / max) * 100)}%" title="${esc(names[j] || "")}: ${s[i]}"></div>`).join("")}</div><small>${esc(l)}</small></div>`).join("");
  const legend = names.length > 1 ? `<div class="legend">${names.map((n, j) => `<span><i class="${j ? "b2" : ""}"></i>${esc(n)}</span>`).join("")}</div>` : "";
  return `<div class="bars" ${height ? `style="height:${height}px"` : ""}>${cols}</div>${legend}`;
}

/* ------------------------------- CSV ------------------------------- */
export function downloadFile(name, content, type = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export function toCSV(headers, rows) {
  const q = (v) => { let s = v == null ? "" : String(v); if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "﻿" + [headers, ...rows].map((r) => r.map(q).join(",")).join("\r\n");
}
export const downloadCSV = (name, headers, rows) => downloadFile(name, toCSV(headers, rows));
export function parseCSV(text) {
  text = text.replace(/^﻿/, ""); const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cur); cur = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some((x) => x !== "")) rows.push(row); row = []; } else cur += c; }
  row.push(cur); if (row.some((x) => x !== "")) rows.push(row); return rows;
}
export function pickFile(accept) { return new Promise((resolve) => { const i = document.createElement("input"); i.type = "file"; i.accept = accept; i.onchange = () => resolve(i.files[0] || null); i.click(); }); }
export const readText = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(file); });
