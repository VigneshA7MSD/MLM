// Business rules ported from library_core.py / school_library_manager.py
import { store } from "./store.js";
import { todayISO, diffDays, addDaysISO } from "./ui.js";

export const session = { profile: null };
export const isAdmin = () => session.profile?.role === "Administrator";

// ------------------------------------------------------------ settings
let SETTINGS = null;
export async function loadSettings(force = false) {
  if (!SETTINGS || force) { SETTINGS = {}; (await store.list("settings")).forEach((r) => (SETTINGS[r.key] = r.value)); }
  return SETTINGS;
}
export const S = (key, def = "") => (SETTINGS && SETTINGS[key] !== undefined && SETTINGS[key] !== "" ? SETTINGS[key] : def);
export const SN = (key, def = 0) => { const n = Number(S(key, def)); return Number.isFinite(n) ? n : def; };
export async function setSetting(key, value) { await store.upsert("settings", { key, value: String(value) }, "key"); (SETTINGS ||= {})[key] = String(value); }

// ------------------------------------------------------------ activity log
export async function logActivity(category, action, details = "") {
  try { await store.insert("activity_log", { username: session.profile?.username || "", computer: (navigator.userAgentData?.platform || navigator.platform || "browser"), category, action, details }); } catch { /* logging must never block work */ }
}

// ------------------------------------------------------------ currency
export const CURRENCIES = [["INR", "Indian Rupee", "₹"], ["USD", "US Dollar", "$"], ["EUR", "Euro", "€"], ["GBP", "Pound Sterling", "£"], ["AED", "UAE Dirham", "AED"], ["SAR", "Saudi Riyal", "SAR"], ["QAR", "Qatari Riyal", "QAR"], ["KWD", "Kuwaiti Dinar", "KWD"], ["OMR", "Omani Rial", "OMR"], ["BHD", "Bahraini Dinar", "BHD"], ["SGD", "Singapore Dollar", "S$"], ["MYR", "Malaysian Ringgit", "RM"], ["AUD", "Australian Dollar", "A$"], ["CAD", "Canadian Dollar", "C$"], ["NZD", "New Zealand Dollar", "NZ$"], ["JPY", "Japanese Yen", "¥"], ["CNY", "Chinese Yuan", "CN¥"], ["HKD", "Hong Kong Dollar", "HK$"], ["CHF", "Swiss Franc", "CHF"], ["SEK", "Swedish Krona", "kr"], ["NOK", "Norwegian Krone", "kr"], ["DKK", "Danish Krone", "kr"], ["ZAR", "South African Rand", "R"], ["NGN", "Nigerian Naira", "₦"], ["KES", "Kenyan Shilling", "KSh"], ["PKR", "Pakistani Rupee", "Rs"], ["BDT", "Bangladeshi Taka", "৳"], ["LKR", "Sri Lankan Rupee", "Rs"], ["NPR", "Nepalese Rupee", "Rs"], ["THB", "Thai Baht", "฿"], ["IDR", "Indonesian Rupiah", "Rp"], ["PHP", "Philippine Peso", "₱"], ["VND", "Vietnamese Dong", "₫"], ["KRW", "South Korean Won", "₩"], ["TRY", "Turkish Lira", "₺"], ["EGP", "Egyptian Pound", "E£"], ["BRL", "Brazilian Real", "R$"], ["MXN", "Mexican Peso", "MX$"], ["RUB", "Russian Ruble", "₽"]];
export const CURRENCY_OPTIONS = CURRENCIES.map(([c, n, s]) => [c, `${c} — ${n} (${s})`]);
export function money(amount, code = "INR") {
  const n = Number(amount || 0);
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency: code || "INR", maximumFractionDigits: 2 }).format(n); }
  catch { return `${code} ${n.toFixed(2)}`; }
}
export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// ------------------------------------------------------------ lookups
export async function resolveAccession(code) {
  code = String(code || "").trim(); if (!code) return null;
  const direct = await store.one("books", { accession_no: code });
  if (direct) return direct;
  return await store.one("books", { barcode: code });
}
export const activeLoan = (acc) => store.one("loans", { accession_no: acc, return_date: null });
export const classKey = (c) => (c || "").split(/(\d+)/).map((p) => (/^\d+$/.test(p) ? p.padStart(6, "0") : p.toLowerCase())).join("");
export const byClass = (a, b) => (classKey(a) < classKey(b) ? -1 : classKey(a) > classKey(b) ? 1 : 0);

// ------------------------------------------------------------ fines
/** One accrued 'Overdue' charge per loan; never reduced below what was already collected. */
export async function syncOverdueCharges(loanIds) {
  await loadSettings();
  const loans = loanIds ? (await Promise.all(loanIds.map((id) => store.one("loans", { id })))).filter(Boolean) : await store.list("loans", { eq: { return_date: null } });
  if (!loans.length) return;
  const members = Object.fromEntries((await store.list("members", { select: "member_id,member_type" })).map((m) => [m.member_id, m]));
  const charges = Object.fromEntries((await store.list("fine_charges", { eq: { charge_type: "Overdue" } })).map((c) => [c.loan_id, c]));
  const today = todayISO(), grace = SN("fine_grace_days", 0);
  for (const l of loans) {
    const m = members[l.member_id]; if (!m) continue;
    const days = Math.max(0, diffDays(l.return_date || today, l.due_date) - grace);
    const rate = SN(m.member_type === "Student" ? "student_daily_fine" : "staff_daily_fine", 0);
    let amount = round2(days * rate); const c = charges[l.id];
    if (c) { amount = Math.max(amount, Number(c.paid_amount)); if (round2(c.amount) !== amount) await store.update("fine_charges", { id: c.id }, { amount }); }
    else if (amount > 0) await store.insert("fine_charges", { member_id: l.member_id, loan_id: l.id, charge_type: "Overdue", amount, paid_amount: 0, description: `Overdue loan #${l.id}` });
  }
}
export function fineForLoan(loan, memberType) {
  const days = Math.max(0, diffDays(loan.return_date || todayISO(), loan.due_date));
  const eff = Math.max(0, days - SN("fine_grace_days", 0));
  return { daysOverdue: days, fine: round2(eff * SN(memberType === "Student" ? "student_daily_fine" : "staff_daily_fine", 0)) };
}
export async function outstandingOverdue(memberId) {
  const rows = await store.list("fine_charges", { eq: { member_id: memberId, charge_type: "Overdue" } });
  return round2(rows.reduce((s, r) => s + Number(r.amount) - Number(r.paid_amount), 0));
}

// ------------------------------------------------------------ periods & reading analytics
export const PERIODS = ["This month", "Last month", "Last 3 months", "Last 6 months", "This academic year", "This calendar year", "Last 12 months", "Custom"];
const firstOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export function resolvePeriod(choice, from, to) {
  const now = new Date(), f = firstOfMonth(now); let s, e;
  if (choice === "This month") [s, e] = [f, addMonths(f, 1)];
  else if (choice === "Last month") [s, e] = [addMonths(f, -1), f];
  else if (choice === "Last 3 months") [s, e] = [addMonths(f, -2), addMonths(f, 1)];
  else if (choice === "Last 6 months") [s, e] = [addMonths(f, -5), addMonths(f, 1)];
  else if (choice === "Last 12 months") [s, e] = [addMonths(f, -11), addMonths(f, 1)];
  else if (choice === "This calendar year") [s, e] = [new Date(now.getFullYear(), 0, 1), new Date(now.getFullYear() + 1, 0, 1)];
  else if (choice === "This academic year") { const m = Math.min(12, Math.max(1, SN("academic_year_start_month", 4))) - 1; const y = now.getMonth() >= m ? now.getFullYear() : now.getFullYear() - 1; s = new Date(y, m, 1); e = addMonths(s, 12); }
  else { if (!from || !to) throw new Error("Choose both From and To dates."); s = new Date(from + "T00:00:00"); e = new Date(to + "T00:00:00"); e.setDate(e.getDate() + 1); if (e <= s) throw new Error("The To date must be on or after the From date."); }
  const last = new Date(e); last.setDate(last.getDate() - 1);
  const dm = (d) => iso(d).split("-").reverse().join("-");
  return { start: iso(s), end: iso(e), label: `${dm(s)} to ${dm(last)}` };
}
export function monthKeys(start, end) { const out = []; let d = new Date(start + "T00:00:00"); d = firstOfMonth(d); const e = new Date(end + "T00:00:00"); while (d < e) { out.push(iso(d).slice(0, 7)); d = addMonths(d, 1); } return out; }
const monthsIn = (start, end) => Math.max(diffDays(end, start) / 30.44, 1 / 30.44);
export const awardFor = (n, g = 15, s = 10, b = 5) => (n >= g ? "Gold" : n >= s ? "Silver" : n >= b ? "Bronze" : "");
export const parsePages = (t) => { const s = String(t || ""); const nums = (s.match(/\d+/g) || []).map(Number); if (nums.length >= 2 && /\d+\s*[-–]\s*\d+|\d+\s*to\s*\d+/.test(s)) return Math.max(0, nums[1] - nums[0] + 1); return nums[0] || 0; };

/** "Books read" = distinct (student, book) pairs from returned loans + 'Completed' individual readings. */
export async function loadReadingData() {
  const [members, loans, readings] = await Promise.all([store.list("members"), store.list("loans"), store.list("individual_student_reading")]);
  const mem = Object.fromEntries(members.map((m) => [m.member_id, m]));
  const reads = [];
  for (const l of loans) if (l.return_date && mem[l.member_id]?.member_type === "Student" && !String(l.note || "").startsWith("Lost")) reads.push({ member_id: l.member_id, book: l.accession_no, date: l.return_date });
  for (const r of readings) if (r.reading_status === "Completed" && r.book_accession_no) reads.push({ member_id: r.member_id, book: r.book_accession_no, date: r.reading_date });
  return { members, mem, loans, readings, reads };
}
const inRange = (d, s, e) => d != null && d >= s && d < e;
export function booksReadByStudent(D, s, e) {
  const sets = {}; for (const r of D.reads) if (inRange(r.date, s, e)) (sets[r.member_id] ||= new Set()).add(r.book);
  return Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, v.size]));
}
export function readsPerMonth(D, s, e, cls) {
  return monthKeys(s, e).map((k) => {
    const pairs = new Set(), readers = new Set();
    for (const r of D.reads) { if (r.date.slice(0, 7) !== k || !inRange(r.date, s, e)) continue; if (cls && (D.mem[r.member_id]?.class_section || "").trim() !== cls) continue; pairs.add(r.member_id + "|" + r.book); readers.add(r.member_id); }
    return { month: k, books: pairs.size, readers: readers.size };
  });
}
export function classCompetition(D, s, e) {
  const read = booksReadByStudent(D, s, e); const classes = {};
  for (const m of D.members) { if (m.member_type !== "Student" || !m.active) continue; const c = (m.class_section || "").trim(); if (!c) continue; const x = (classes[c] ||= { class: c, students: 0, books_read: 0, readers: 0 }); x.students++; const n = read[m.member_id] || 0; x.books_read += n; if (n) x.readers++; }
  const sc = {}; for (const r of D.readings) { if (!inRange(r.reading_date, s, e) || r.comprehension_score == null) continue; const c = (D.mem[r.member_id]?.class_section || "").trim(); (sc[c] ||= []).push(r.comprehension_score); }
  const rows = Object.values(classes).map((c) => ({ ...c, participation: Math.round((100 * c.readers) / c.students), per_student: Math.round((c.books_read / c.students) * 100) / 100, avg_score: sc[c.class] ? Math.round((sc[c.class].reduce((a, b) => a + b, 0) / sc[c.class].length) * 10) / 10 : null }));
  rows.sort((a, b) => b.per_student - a.per_student || b.participation - a.participation || b.books_read - a.books_read || byClass(a.class, b.class));
  const medals = { 1: "Gold", 2: "Silver", 3: "Bronze" }; let rank = 0, prev = null;
  rows.forEach((r, i) => { const k = `${r.per_student}|${r.participation}|${r.books_read}`; if (k !== prev) { rank = i + 1; prev = k; } r.rank = rank; r.medal = r.books_read ? medals[rank] || "" : ""; });
  return rows;
}
export function topReaders(D, s, e, { limit = 25, cls = "" } = {}) {
  const read = booksReadByStudent(D, s, e); const th = [SN("award_gold", 15), SN("award_silver", 10), SN("award_bronze", 5)];
  const sess = {}, sco = {};
  for (const r of D.readings) { if (!inRange(r.reading_date, s, e)) continue; sess[r.member_id] = (sess[r.member_id] || 0) + 1; if (r.comprehension_score != null) (sco[r.member_id] ||= []).push(r.comprehension_score); }
  const rows = Object.entries(read).filter(([id]) => D.mem[id]?.member_type === "Student" && (!cls || (D.mem[id].class_section || "").trim() === cls)).map(([id, n]) => ({ member_id: id, name: D.mem[id].full_name, class: (D.mem[id].class_section || "").trim(), books_read: n, sessions: sess[id] || 0, avg_score: sco[id] ? Math.round((sco[id].reduce((a, b) => a + b, 0) / sco[id].length) * 10) / 10 : null, award: awardFor(n, ...th) }));
  rows.sort((a, b) => b.books_read - a.books_read || (b.avg_score || 0) - (a.avg_score || 0) || a.name.localeCompare(b.name));
  let rank = 0, prev = null; rows.forEach((r, i) => { if (r.books_read !== prev) { rank = i + 1; prev = r.books_read; } r.rank = rank; });
  return limit ? rows.slice(0, limit) : rows;
}
export function studentProgress(D, s, e, cls = "") {
  const read = booksReadByStudent(D, s, e); const target = Math.max(1, Math.round(SN("monthly_reading_target", 2) * monthsIn(s, e)));
  const borrowed = {}, lastLoan = {}; for (const l of D.loans) if (inRange(l.issue_date, s, e)) { borrowed[l.member_id] = (borrowed[l.member_id] || 0) + 1; lastLoan[l.member_id] = l.issue_date > (lastLoan[l.member_id] || "") ? l.issue_date : lastLoan[l.member_id]; }
  const ses = {}; for (const r of D.readings) { if (!inRange(r.reading_date, s, e)) continue; const x = (ses[r.member_id] ||= { n: 0, sc: [], pages: 0, last: "" }); x.n++; if (r.comprehension_score != null) x.sc.push(r.comprehension_score); x.pages += parsePages(r.pages_read); if (r.reading_date > x.last) x.last = r.reading_date; }
  return D.members.filter((m) => m.member_type === "Student" && m.active && (!cls || (m.class_section || "").trim() === cls)).map((m) => {
    const books = read[m.member_id] || 0, x = ses[m.member_id] || { n: 0, sc: [], pages: 0, last: "" }, pct = Math.round((100 * books) / target);
    const level = books >= target ? "Target achieved" : pct >= 50 ? "On track" : books || x.n || borrowed[m.member_id] ? "Needs encouragement" : "Not started";
    return { member_id: m.member_id, name: m.full_name, class: (m.class_section || "").trim(), borrowed: borrowed[m.member_id] || 0, books_read: books, sessions: x.n, avg_score: x.sc.length ? Math.round((x.sc.reduce((a, b) => a + b, 0) / x.sc.length) * 10) / 10 : null, pages: x.pages, last_activity: x.last > (lastLoan[m.member_id] || "") ? x.last : lastLoan[m.member_id] || "", target, progress_pct: pct, level };
  }).sort((a, b) => byClass(a.class, b.class) || b.books_read - a.books_read || a.name.localeCompare(b.name));
}
export { addDaysISO };
