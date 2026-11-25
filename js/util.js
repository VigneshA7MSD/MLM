// Pure helpers: dates, money, sorting, CSV.
export const pad = (n) => String(n).padStart(2, "0");
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // local date, not UTC
export const today = () => isoDate(new Date());
export function addDays(iso, n) { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return isoDate(d); }
export function daysBetween(a, b) { return Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 864e5); }
export function addMonths(iso, n) { const d = new Date(iso + "T00:00:00"); d.setDate(1); d.setMonth(d.getMonth() + n); return isoDate(d); }
export function fmtDate(v) { // DD-MM-YYYY like the desktop app
  if (!v) return "—";
  const s = String(v).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s.slice(8, 10)}-${s.slice(5, 7)}-${s.slice(0, 4)}` : String(v);
}
export function fmtDateTime(v) {
  if (!v) return "—";
  const d = new Date(v);
  return isNaN(d) ? String(v) : `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/** Accepts DD-MM-YYYY, DD/MM/YYYY or YYYY-MM-DD, returns ISO or throws. */
export function parseDate(text, field = "Date") {
  const t = String(text || "").trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let y, mo, d;
  if (m) [, y, mo, d] = m; else if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) [, d, mo, y] = m;
  else throw new Error(`${field} must be a valid date (DD-MM-YYYY).`);
  const iso = `${y}-${pad(mo)}-${pad(d)}`;
  const chk = new Date(iso + "T00:00:00");
  if (isNaN(chk) || chk.getMonth() + 1 !== Number(mo)) throw new Error(`${field} is not a real calendar date.`);
  return iso;
}
const SYMBOLS = { INR: "₹", USD: "$", EUR: "€", GBP: "£", AED: "AED ", AUD: "A$", CAD: "C$", SGD: "S$", NPR: "NPR ", LKR: "LKR " };
export const CURRENCIES = Object.keys(SYMBOLS);
export function money(v, code = "INR") {
  const n = Number(v || 0);
  return `${SYMBOLS[code] ?? code + " "}${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
export function classSortKey(c) {
  return String(c || "").split(/(\d+)/).map((p) => (/^\d+$/.test(p) ? p.padStart(6, "0") : p.toLowerCase())).join("");
}
export const byClass = (a, b) => (classSortKey(a) < classSortKey(b) ? -1 : classSortKey(a) > classSortKey(b) ? 1 : 0);
export const uniq = (arr) => [...new Set(arr)];
export const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const norm = (s) => String(s ?? "").toLowerCase();
export const groupBy = (arr, fn) => { const m = new Map(); for (const x of arr) { const k = fn(x); (m.get(k) || m.set(k, []).get(k)).push(x); } return m; };
export const sum = (arr, fn = (x) => x) => arr.reduce((s, x) => s + (Number(fn(x)) || 0), 0);
export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// ---------- CSV ----------
export function toCSV(headers, rows) {
  const q = (v) => { const s = v == null ? "" : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "﻿" + [headers, ...rows].map((r) => r.map(q).join(",")).join("\r\n");
}
export function parseCSV(text) {
  const rows = []; let row = [], cur = "", inQ = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inQ = false; } else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ""));
}
export function downloadBlob(filename, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const downloadCSV = (name, headers, rows) => downloadBlob(name, new Blob([toCSV(headers, rows)], { type: "text/csv;charset=utf-8" }));
export const downloadJSON = (name, obj) => downloadBlob(name, new Blob([JSON.stringify(obj)], { type: "application/json" }));
