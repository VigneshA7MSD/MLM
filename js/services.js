// Business logic shared by all pages (ported from library_core.py / school_library_manager.py).
import * as api from "./api.js";
import { today, addDays, addMonths, daysBetween, parseDate, round2, byClass, classSortKey, groupBy, uniq, sum, isoDate, pad, fmtDate, downloadJSON } from "./util.js";

export const state = { me: null, settings: {} };
export const isAdmin = () => state.me?.role === "Administrator";

// ---------- settings ----------
export async function loadSettings() {
  const rows = await api.select("settings");
  state.settings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return state.settings;
}
export const S = (k, d = "") => (state.settings[k] ?? d) === "" ? d : state.settings[k] ?? d;
export const SN = (k, d = 0) => { const n = Number(state.settings[k]); return Number.isFinite(n) && state.settings[k] !== "" ? n : d; };
export async function saveSettings(obj) {
  await api.upsert("settings", Object.entries(obj).map(([key, value]) => ({ key, value: String(value ?? "") })));
  Object.assign(state.settings, Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, String(v ?? "")])));
}

export function log(category, action, details = "") {
  api.insert("activity_log", { username: state.me?.username || "", computer: "Web", category, action, details: String(details || "") }).catch(() => {});
}
const requireText = (v, msg) => { if (!String(v ?? "").trim()) throw new Error(msg); return String(v).trim(); };

// ---------- circulation ----------
export async function findBook(code) {
  code = String(code || "").trim();
  if (!code) return null;
  const books = await api.all("books");
  return books.find((b) => b.accession_no === code || b.barcode === code) || books.find((b) => b.accession_no.toLowerCase() === code.toLowerCase() || (b.barcode || "").toLowerCase() === code.toLowerCase()) || null;
}
export async function openLoanFor(accession) {
  const rows = await api.select("loans", { eq: { accession_no: accession, return_date: null }, order: [["id", false]], limit: 1 });
  return rows[0] || null;
}
export async function findMember(id) {
  id = String(id || "").trim();
  if (!id) return null;
  const members = await api.all("members");
  return members.find((m) => m.member_id === id) || members.find((m) => m.member_id.toLowerCase() === id.toLowerCase()) || null;
}
export const syncFines = (member = null) => api.rpc("sync_overdue_charges", { p_member: member });

export async function issueBook({ code, memberId, issueDate, dueDate }) {
  const book = await findBook(code);
  if (!book) throw new Error(`Book code “${code}” was not found. Check the barcode/accession number or add the book first.`);
  if (book.status !== "Present") throw new Error(`Book status is ${book.status}. Only books marked Present can be issued.`);
  const member = await findMember(memberId);
  if (!member) throw new Error(`Member ID “${memberId}” was not found.`);
  if (!member.active) throw new Error("This member is marked Inactive.");
  if (await openLoanFor(book.accession_no)) throw new Error("This book is already issued and has not been returned.");
  const issue = parseDate(issueDate, "Issue date"), due = parseDate(dueDate, "Due date");
  if (due < issue) throw new Error("Due date cannot be earlier than the issue date.");
  if (member.member_type === "Student") {
    await syncFines(member.member_id);
    const charges = await api.select("fine_charges", { eq: { member_id: member.member_id, charge_type: "Overdue" } });
    const owed = round2(sum(charges, (c) => c.amount - c.paid_amount));
    if (owed > 0.00001) throw new Error(`This student has an unpaid overdue fine of ₹${owed.toFixed(2)}. Collect the fine before issuing another book.`);
  }
  const [loan] = await api.insert("loans", { accession_no: book.accession_no, member_id: member.member_id, issue_date: issue, due_date: due, issued_by: state.me.username, issued_at: new Date().toISOString() });
  // close a matching reservation, if any
  try { await api.update("book_reservations", { status: "Fulfilled", updated_at: new Date().toISOString() }, { eq: { member_id: member.member_id, accession_no: book.accession_no }, in: { status: ["Pending", "Ready"] } }); } catch { /* optional */ }
  log("Circulation", "Issued book", `Loan #${loan.id}: ${book.accession_no} '${book.title}' to ${member.member_id} ${member.full_name}, due ${fmtDate(due)}`);
  return { loan, book, member };
}
export async function returnBook({ code, returnDate }) {
  const book = await findBook(code);
  if (!book) throw new Error(`Book code “${code}” was not found.`);
  const loan = await openLoanFor(book.accession_no);
  if (!loan) throw new Error("This book does not have an active loan.");
  const ret = parseDate(returnDate, "Return date");
  if (ret < loan.issue_date) throw new Error("Return date cannot be earlier than the issue date.");
  await api.update("loans", { return_date: ret, returned_by: state.me.username, returned_at: new Date().toISOString() }, { eq: { id: loan.id } });
  const member = await findMember(loan.member_id);
  await syncFines(loan.member_id).catch(() => {});
  const late = Math.max(0, daysBetween(loan.due_date, ret));
  log("Circulation", "Returned book", `Loan #${loan.id}: ${book.accession_no} '${book.title}' from ${loan.member_id}, return date ${fmtDate(ret)}`);
  return { loan, book, member, daysLate: late };
}
export function loanStatus(l, t = today()) {
  if ((l.note || "").startsWith("Lost")) return "Lost";
  if (l.return_date) return l.return_date > l.due_date ? "Returned late" : "Returned";
  return l.due_date < t ? "OVERDUE" : "Issued";
}

// ---------- lost / damaged ----------
export async function markBook(accession, status, { memberId = null, amount = 0, note = "" } = {}) {
  const book = (await api.all("books")).find((b) => b.accession_no === accession);
  if (!book) throw new Error("Book not found.");
  amount = round2(amount || 0);
  if (amount < 0) throw new Error("Charge cannot be negative.");
  if (amount > 0 && !["Lost", "Damaged"].includes(status)) throw new Error("A charge can only be raised for Lost or Damaged books.");
  if (amount > 0 && !(await findMember(memberId))) throw new Error("Enter a valid Member ID for the charge.");
  const open = await openLoanFor(accession);
  await api.update("books", { status }, { eq: { accession_no: accession } });
  if (status === "Lost" && open) await api.update("loans", { return_date: today(), returned_by: state.me.username, returned_at: new Date().toISOString(), note: ("Lost " + note).trim() }, { eq: { id: open.id } });
  if (amount > 0) await api.insert("fine_charges", { member_id: (await findMember(memberId)).member_id, charge_type: status === "Lost" ? "Lost book" : "Damaged book", amount, description: `${accession} — ${book.title}${note ? ` (${note})` : ""}` });
  log("Stock", `Marked ${status}`, `${accession} '${book.title}'${amount ? ` • charge ${amount}` : ""}`);
  return open;
}

// ---------- students ----------
export const EVENT_TYPES = ["Student", "Promotion", "Drop Out", "Completed"];
export async function recordStudentEvent(memberId, type, { academicYear = "", fromClass = "", toClass = "", eventDate = "", remarks = "" } = {}) {
  const m = await findMember(memberId);
  if (!m || m.member_type !== "Student") throw new Error("Student record not found.");
  await api.insert("student_status_history", { member_id: m.member_id, event_type: type, academic_year: academicYear, from_class: fromClass, to_class: toClass, event_date: eventDate, remarks });
  const patch = { student_status: type, academic_year: academicYear || m.academic_year, active: !["Drop Out", "Completed"].includes(type) };
  if (toClass) patch.class_section = toClass;
  await api.update("members", patch, { eq: { member_id: m.member_id } });
  log("Members", `Student ${type}`, `${m.member_id} ${m.full_name}${fromClass || toClass ? ` • ${fromClass || "—"} → ${toClass || "—"}` : ""} ${academicYear}`);
}

// ---------- periods ----------
export const PERIOD_CHOICES = ["This month", "Last month", "Last 3 months", "Last 6 months", "This academic year", "This calendar year", "Last 12 months", "Custom dates"];
export function resolvePeriod(choice, from, to) {
  const t = today(); const first = t.slice(0, 8) + "01";
  let start, end;
  switch (choice) {
    case "This month": start = first; end = addMonths(first, 1); break;
    case "Last month": start = addMonths(first, -1); end = first; break;
    case "Last 3 months": start = addMonths(first, -2); end = addMonths(first, 1); break;
    case "Last 6 months": start = addMonths(first, -5); end = addMonths(first, 1); break;
    case "This academic year": {
      const m = Math.max(1, Math.min(12, SN("academic_year_start_month", 4))); const y = Number(t.slice(0, 4)); const mo = Number(t.slice(5, 7));
      start = `${mo >= m ? y : y - 1}-${pad(m)}-01`; end = addMonths(start, 12); break;
    }
    case "This calendar year": start = `${t.slice(0, 4)}-01-01`; end = `${Number(t.slice(0, 4)) + 1}-01-01`; break;
    case "Last 12 months": start = addMonths(first, -11); end = addMonths(first, 1); break;
    default:
      if (!from || !to) throw new Error("Enter both From and To dates for a custom period.");
      start = from; end = addDays(to, 1);
      if (end <= start) throw new Error("The To date must be on or after the From date.");
  }
  return { start, end, label: `${fmtDate(start)} to ${fmtDate(addDays(end, -1))}` };
}
export function monthKeys(start, end) {
  const keys = []; let d = start.slice(0, 7) + "-01";
  while (d < end) { keys.push(d.slice(0, 7)); d = addMonths(d, 1); }
  return keys;
}
const monthsIn = (start, end) => Math.max(daysBetween(start, end) / 30.44, 1 / 30.44);
export const monthLabel = (k) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(k.slice(5, 7)) - 1] + " " + k.slice(2, 4);

// ---------- analytics ----------
export async function loadData() {
  const [books, members, loans, readings, sessions] = await Promise.all(["books", "members", "loans", "individual_student_reading", "classroom_reading_sessions"].map((t) => api.all(t)));
  return { books, members, loans, readings, sessions, bookBy: new Map(books.map((b) => [b.accession_no, b])), memberBy: new Map(members.map((m) => [m.member_id, m])) };
}
export const BOOKS_READ_DEFINITION = "Books read = different books a student borrowed and returned, plus books recorded as ‘Completed’ in Individual Reading. The same book is counted once per student.";
/** Distinct (student, book) reads with a date */
export function reads(data) {
  const out = [];
  for (const l of data.loans) {
    const m = data.memberBy.get(l.member_id);
    if (m?.member_type === "Student" && l.return_date && !(l.note || "").startsWith("Lost")) out.push({ member_id: l.member_id, book: l.accession_no, date: l.return_date });
  }
  for (const r of data.readings) if (r.reading_status === "Completed" && r.book_accession_no) out.push({ member_id: r.member_id, book: r.book_accession_no, date: r.reading_date });
  return out;
}
const inRange = (d, s, e) => d != null && d >= s && d < e;
function readsByStudent(data, start, end) {
  const m = new Map();
  for (const r of reads(data)) if (inRange(r.date, start, end)) (m.get(r.member_id) || m.set(r.member_id, new Set()).get(r.member_id)).add(r.book);
  return new Map([...m].map(([k, v]) => [k, v.size]));
}
export function awardFor(n, [g, s, b] = [15, 10, 5]) { return n >= g ? "Gold" : n >= s ? "Silver" : n >= b ? "Bronze" : ""; }
export const thresholds = () => [SN("award_gold", 15), SN("award_silver", 10), SN("award_bronze", 5)];
const parsePages = (t) => { const s = String(t || ""); const nums = (s.match(/\d+/g) || []).map(Number); return nums.length >= 2 && /\d+\s*[-–]+\s*\d+/.test(s) ? Math.max(0, nums[1] - nums[0] + 1) : nums[0] || 0; };

export function booksReadPerMonth(data, start, end, cls) {
  const ok = (id) => !cls || (data.memberBy.get(id)?.class_section || "").trim() === cls;
  const by = new Map();
  for (const r of reads(data)) if (inRange(r.date, start, end) && ok(r.member_id)) { const k = r.date.slice(0, 7); const e = by.get(k) || by.set(k, { pairs: new Set(), people: new Set() }).get(k); e.pairs.add(r.member_id + "|" + r.book); e.people.add(r.member_id); }
  return monthKeys(start, end).map((k) => ({ month: k, books: by.get(k)?.pairs.size || 0, readers: by.get(k)?.people.size || 0 }));
}
export function studentProgress(data, start, end, cls, targetPerMonth) {
  const read = readsByStudent(data, start, end);
  const borrowed = new Map(); const lastLoan = new Map();
  for (const l of data.loans) if (inRange(l.issue_date, start, end)) { borrowed.set(l.member_id, (borrowed.get(l.member_id) || 0) + 1); if ((lastLoan.get(l.member_id) || "") < l.issue_date) lastLoan.set(l.member_id, l.issue_date); }
  const sess = new Map();
  for (const r of data.readings) if (inRange(r.reading_date, start, end)) {
    const s = sess.get(r.member_id) || sess.set(r.member_id, { n: 0, done: 0, prog: 0, support: 0, absent: 0, scores: [], pages: 0, last: "" }).get(r.member_id);
    s.n++; if (r.reading_status === "Completed") s.done++; else if (r.reading_status === "In Progress") s.prog++; else if (r.reading_status === "Needs Support") s.support++; else if (r.reading_status === "Absent") s.absent++;
    if (r.comprehension_score != null) s.scores.push(r.comprehension_score); s.pages += parsePages(r.pages_read); if (s.last < r.reading_date) s.last = r.reading_date;
  }
  const target = Math.max(1, Math.round(targetPerMonth * monthsIn(start, end)));
  return data.members.filter((m) => m.member_type === "Student" && m.active && (!cls || (m.class_section || "").trim() === cls)).map((m) => {
    const s = sess.get(m.member_id) || { n: 0, done: 0, prog: 0, support: 0, absent: 0, scores: [], pages: 0, last: "" };
    const books = read.get(m.member_id) || 0, pct = Math.round((100 * books) / target);
    const level = books >= target ? "Target achieved" : pct >= 50 ? "On track" : books || s.n || borrowed.get(m.member_id) ? "Needs encouragement" : "Not started";
    return { member_id: m.member_id, name: m.full_name, class: (m.class_section || "").trim(), borrowed: borrowed.get(m.member_id) || 0, books_read: books, sessions: s.n, completed: s.done, in_progress: s.prog,
      needs_support: s.support, absent: s.absent, avg_score: s.scores.length ? round2(sum(s.scores) / s.scores.length) : null, pages: s.pages, last_activity: [s.last, lastLoan.get(m.member_id) || ""].sort().pop(), target, progress_pct: pct, level };
  }).sort((a, b) => byClass(a.class, b.class) || b.books_read - a.books_read || a.name.localeCompare(b.name));
}
export function classCompetition(data, start, end) {
  const read = readsByStudent(data, start, end); const classes = new Map();
  for (const m of data.members) if (m.member_type === "Student" && m.active && (m.class_section || "").trim()) {
    const c = classes.get(m.class_section.trim()) || classes.set(m.class_section.trim(), { students: 0, books: 0, readers: 0 }).get(m.class_section.trim());
    const n = read.get(m.member_id) || 0; c.students++; c.books += n; if (n) c.readers++;
  }
  const scores = new Map();
  for (const r of data.readings) if (inRange(r.reading_date, start, end) && r.comprehension_score != null) { const c = (data.memberBy.get(r.member_id)?.class_section || "").trim(); (scores.get(c) || scores.set(c, []).get(c)).push(r.comprehension_score); }
  const rows = [...classes].map(([cls, c]) => ({ class: cls, students: c.students, books_read: c.books, readers: c.readers, participation: Math.round((100 * c.readers) / c.students), per_student: round2(c.books / c.students), avg_score: scores.get(cls) ? round2(sum(scores.get(cls)) / scores.get(cls).length) : null }));
  rows.sort((a, b) => b.per_student - a.per_student || b.participation - a.participation || b.books_read - a.books_read || byClass(a.class, b.class));
  let rank = 0, prev = null;
  rows.forEach((r, i) => { const key = `${r.per_student}|${r.participation}|${r.books_read}`; if (key !== prev) { rank = i + 1; prev = key; } r.rank = rank; r.medal = r.books_read ? { 1: "Gold", 2: "Silver", 3: "Bronze" }[rank] || "" : ""; });
  return rows;
}
export function topReaders(data, start, end, { limit = 25, cls = "" } = {}) {
  const read = readsByStudent(data, start, end); const th = thresholds();
  const sess = new Map(), sc = new Map();
  for (const r of data.readings) if (inRange(r.reading_date, start, end)) { sess.set(r.member_id, (sess.get(r.member_id) || 0) + 1); if (r.comprehension_score != null) (sc.get(r.member_id) || sc.set(r.member_id, []).get(r.member_id)).push(r.comprehension_score); }
  const rows = [...read].filter(([id, n]) => n > 0 && data.memberBy.get(id)?.member_type === "Student" && (!cls || (data.memberBy.get(id).class_section || "").trim() === cls))
    .map(([id, n]) => { const m = data.memberBy.get(id); return { member_id: id, name: m.full_name, class: (m.class_section || "").trim(), books_read: n, sessions: sess.get(id) || 0, avg_score: sc.get(id) ? round2(sum(sc.get(id)) / sc.get(id).length) : null, award: awardFor(n, th) }; })
    .sort((a, b) => b.books_read - a.books_read || (b.avg_score || 0) - (a.avg_score || 0) || a.name.localeCompare(b.name));
  let rank = 0, prev = null; rows.forEach((r, i) => { if (r.books_read !== prev) { rank = i + 1; prev = r.books_read; } r.rank = rank; });
  return limit ? rows.slice(0, limit) : rows;
}
export function mostBorrowed(data, start, end, limit = 10) {
  const g = new Map();
  for (const l of data.loans) if (inRange(l.issue_date, start, end)) {
    const b = data.bookBy.get(l.accession_no); if (!b) continue;
    const k = b.title.trim().toLowerCase(); const e = g.get(k) || g.set(k, { title: b.title, issues: 0, readers: new Set() }).get(k); e.issues++; e.readers.add(l.member_id);
  }
  return [...g.values()].map((e) => ({ title: e.title, issues: e.issues, readers: e.readers.size })).sort((a, b) => b.issues - a.issues || b.readers - a.readers || a.title.localeCompare(b.title)).slice(0, limit);
}
export function classUsage(data, start, end) {
  const t = today(); const studentsBy = new Map(), usage = new Map(), cur = new Map(), cat = new Map();
  for (const m of data.members) if (m.member_type === "Student" && m.active && (m.class_section || "").trim()) studentsBy.set(m.class_section.trim(), (studentsBy.get(m.class_section.trim()) || 0) + 1);
  for (const l of data.loans) {
    const m = data.memberBy.get(l.member_id); if (!m || m.member_type !== "Student") continue; const c = (m.class_section || "").trim(); if (!c) continue;
    const b = data.bookBy.get(l.accession_no);
    if (inRange(l.issue_date, start, end)) {
      const u = usage.get(c) || usage.set(c, { loans: 0, borrowers: new Set(), titles: new Set() }).get(c); u.loans++; u.borrowers.add(l.member_id); if (b) u.titles.add(b.title.trim().toLowerCase());
      const k = (b?.category || "").trim() || "Uncategorised"; const cc = cat.get(c) || cat.set(c, new Map()).get(c); cc.set(k, (cc.get(k) || 0) + 1);
    }
    if (!l.return_date) { const e = cur.get(c) || cur.set(c, [0, 0]).get(c); e[0]++; if (l.due_date < t) e[1]++; }
  }
  return uniq([...studentsBy.keys(), ...usage.keys()]).sort(byClass).map((c) => {
    const n = studentsBy.get(c) || 0, u = usage.get(c), [curN, od] = cur.get(c) || [0, 0]; const top = cat.get(c) ? [...cat.get(c)].sort((a, b) => b[1] - a[1])[0][0] : "—";
    return { class: c, students: n, loans: u?.loans || 0, borrowers: u?.borrowers.size || 0, titles: u?.titles.size || 0, pct: n ? Math.round((100 * (u?.borrowers.size || 0)) / n) : 0, per_student: n ? round2((u?.loans || 0) / n) : 0, current: curN, overdue: od, top_category: top };
  });
}
export async function periodReport(data, start, end) {
  const t = today(); const loans = data.loans; const fines = await api.all("fine_charges"), pays = await api.all("fine_payments");
  const created = (x) => String(x).slice(0, 10);
  const s = {
    books_total: data.books.length, books_available: data.books.filter((b) => b.status === "Present" && !loans.some((l) => l.accession_no === b.accession_no && !l.return_date)).length,
    students: data.members.filter((m) => m.active && m.member_type === "Student").length, staff: data.members.filter((m) => m.active && m.member_type === "Staff").length,
    issued: loans.filter((l) => inRange(l.issue_date, start, end)).length, returned: loans.filter((l) => inRange(l.return_date, start, end)).length,
    borrowers: new Set(loans.filter((l) => inRange(l.issue_date, start, end)).map((l) => l.member_id)).size,
    returned_late: loans.filter((l) => inRange(l.return_date, start, end) && l.return_date > l.due_date).length,
    on_loan_now: loans.filter((l) => !l.return_date).length, overdue_now: loans.filter((l) => !l.return_date && l.due_date < t).length,
    books_added: data.books.filter((b) => inRange(b.created_at, start, end)).length, members_added: data.members.filter((m) => inRange(m.created_at, start, end)).length,
    missing: data.books.filter((b) => b.status === "Missing").length, lost: data.books.filter((b) => b.status === "Lost").length, damaged: data.books.filter((b) => b.status === "Damaged").length,
    fines_charged: sum(fines.filter((f) => inRange(created(f.created_at), start, end)), (f) => f.amount), fines_collected: sum(pays.filter((p) => inRange(p.payment_date, start, end)), (p) => p.amount),
    classroom_sessions: data.sessions.filter((x) => inRange(x.session_date, start, end)).length, individual_readings: data.readings.filter((x) => inRange(x.reading_date, start, end)).length,
    books_read: new Set(reads(data).filter((r) => inRange(r.date, start, end)).map((r) => r.member_id + "|" + r.book)).size,
  };
  const monthly = monthKeys(start, end).map((k) => { const a = k + "-01", b = addMonths(a, 1); return { month: k, issued: loans.filter((l) => inRange(l.issue_date, a, b)).length, returned: loans.filter((l) => inRange(l.return_date, a, b)).length }; });
  return { summary: s, monthly, topBooks: mostBorrowed(data, start, end, 10), classUsage: classUsage(data, start, end), topReaders: topReaders(data, start, end, { limit: 10 }), competition: classCompetition(data, start, end),
    newBooks: data.books.filter((b) => inRange(b.created_at, start, end)).sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(0, 300) };
}
export async function studentSummary(data, id) {
  const m = data.memberBy.get(id); if (!m) return null;
  const t = today();
  const loans = data.loans.filter((l) => l.member_id === id).sort((a, b) => b.issue_date.localeCompare(a.issue_date) || b.id - a.id).map((l) => {
    const end = l.return_date || t; const late = Math.max(0, daysBetween(l.due_date, end));
    return { ...l, title: data.bookBy.get(l.accession_no)?.title || "—", author: data.bookBy.get(l.accession_no)?.author || "", days_late: late, status: loanStatus(l, t) };
  });
  const reading = data.readings.filter((r) => r.member_id === id).sort((a, b) => b.reading_date.localeCompare(a.reading_date) || b.period_no - a.period_no).map((r) => ({ ...r, title: data.bookBy.get(r.book_accession_no)?.title || "" }));
  const fines = (await api.select("fine_charges", { eq: { member_id: id }, order: [["id", false]] }));
  const history = await api.select("student_status_history", { eq: { member_id: id }, order: [["id", false]] });
  const rd = reads(data).filter((r) => r.member_id === id); const yStart = t.slice(0, 4) + "-01-01";
  const scores = reading.map((r) => r.comprehension_score).filter((x) => x != null);
  const cats = new Map(); for (const l of loans) { const c = (data.bookBy.get(l.accession_no)?.category || "").trim() || "—"; cats.set(c, (cats.get(c) || 0) + 1); }
  return { member: m, loans, reading, fines, history, total_loans: loans.length, current: loans.filter((x) => ["Issued", "OVERDUE"].includes(x.status)).length, overdue: loans.filter((x) => x.status === "OVERDUE").length,
    late_returns: loans.filter((x) => x.status === "Returned late").length, books_read: new Set(rd.map((r) => r.book)).size, books_read_this_year: new Set(rd.filter((r) => r.date >= yStart).map((r) => r.book)).size,
    avg_score: scores.length ? round2(sum(scores) / scores.length) : null, fine_balance: round2(sum(fines, (f) => Math.max(0, f.amount - f.paid_amount))), favourite: [...cats].sort((a, b) => b[1] - a[1])[0]?.[0] || "—" };
}

// ---------- stock audit ----------
export async function auditProgress(auditId, shelf = "") {
  const [books, loans, scans] = await Promise.all([api.all("books"), api.select("loans", { isnull: ["return_date"] }), api.select("stock_audit_scans", { eq: { audit_id: auditId } })]);
  const out = new Set(loans.map((l) => l.accession_no)); const scanned = new Set(scans.map((s) => s.accession_no));
  const expectedBooks = books.filter((b) => !["Lost", "Damaged"].includes(b.status) && !out.has(b.accession_no) && (!shelf || (b.shelf_location || "") === shelf));
  const got = expectedBooks.filter((b) => scanned.has(b.accession_no)).length;
  return { expected: expectedBooks.length, scanned: got, remaining: Math.max(0, expectedBooks.length - got), scannedTotal: scans.length, percent: expectedBooks.length ? Math.round((100 * got) / expectedBooks.length) : 100,
    unscanned: expectedBooks.filter((b) => !scanned.has(b.accession_no)), scans, extra: scans.filter((s) => !books.some((b) => b.accession_no === s.accession_no)) };
}
export async function recordScan(auditId, code) {
  const book = await findBook(code);
  if (!book) return { result: "unknown", code };
  try { await api.insert("stock_audit_scans", { audit_id: auditId, accession_no: book.accession_no }); }
  catch (e) { if (/already exists/i.test(e.message)) return { result: "duplicate", book }; throw e; }
  if (book.status === "Missing") await api.update("books", { status: "Present" }, { eq: { accession_no: book.accession_no } });
  const loan = await openLoanFor(book.accession_no);
  return { result: loan ? "issued" : "new", book, loan };
}

// ---------- integrity ----------
export async function integrityCheck() {
  const d = await loadData(); const [charges, pays] = await Promise.all([api.all("fine_charges"), api.all("fine_payments")]);
  const res = []; const add = (sev, check, n, ok, bad, sample = []) => res.push(n ? { sev, check, detail: `${n} ${bad}.${sample.length ? " Examples: " + sample.slice(0, 8).join(", ") : ""}` } : { sev: "OK", check, detail: ok });
  const noBook = d.loans.filter((l) => !d.bookBy.has(l.accession_no)); add("Error", "Loans → books", noBook.length, "Every loan refers to a catalogued book.", "loan(s) refer to a missing book", noBook.map((l) => l.id));
  const noMem = d.loans.filter((l) => !d.memberBy.has(l.member_id)); add("Error", "Loans → members", noMem.length, "Every loan refers to a registered member.", "loan(s) refer to a missing member", noMem.map((l) => l.id));
  const cnt = groupBy(d.loans.filter((l) => !l.return_date), (l) => l.accession_no); const dbl = [...cnt].filter(([, v]) => v.length > 1).map(([k]) => k); add("Error", "Double issues", dbl.length, "No book copy is issued twice at the same time.", "book copy(ies) have more than one open loan", dbl);
  const rb = d.loans.filter((l) => l.return_date && l.return_date < l.issue_date); add("Warning", "Return dates", rb.length, "No return date is earlier than its issue date.", "loan(s) returned before they were issued", rb.map((l) => l.id));
  const db = d.loans.filter((l) => l.due_date < l.issue_date); add("Warning", "Due dates", db.length, "No due date is earlier than its issue date.", "loan(s) due before they were issued", db.map((l) => l.id));
  const open = new Set(d.loans.filter((l) => !l.return_date).map((l) => l.accession_no)); const im = d.books.filter((b) => ["Missing", "Lost"].includes(b.status) && open.has(b.accession_no)); add("Warning", "Issued but marked missing/lost", im.length, "No issued book is also marked Missing or Lost.", "issued book(s) are also marked Missing/Lost", im.map((b) => b.accession_no));
  const bc = d.books.filter((a) => a.barcode && d.books.some((b) => b.accession_no === a.barcode && b.accession_no !== a.accession_no)); add("Warning", "Barcode clashes", bc.length, "No barcode matches a different book's accession number.", "barcode(s) equal another book's accession number", bc.map((b) => b.accession_no));
  const oc = charges.filter((f) => f.paid_amount > f.amount + 0.01); add("Warning", "Over-collected fines", oc.length, "No fine has been over-collected.", "charge(s) have more collected than charged", oc.map((f) => f.id));
  const pm = groupBy(pays, (p) => p.charge_id); const mm = charges.filter((f) => Math.abs(f.paid_amount - sum(pm.get(f.id) || [], (p) => p.amount)) > 0.01); add("Warning", "Fine payment totals", mm.length, "Collected amounts match the payment history.", "charge(s) whose collected total differs from recorded payments", mm.map((f) => f.id));
  const rs = d.readings.filter((r) => !d.memberBy.has(r.member_id)); add("Error", "Reading records → students", rs.length, "Every reading record refers to a registered student.", "reading record(s) refer to a missing student", rs.map((r) => r.id));
  const nt = d.books.filter((b) => !String(b.title || "").trim()); add("Warning", "Books without titles", nt.length, "Every book has a title.", "book(s) have no title", nt.map((b) => b.accession_no));
  return res;
}

// ---------- backup / restore ----------
export async function exportBackup() {
  const tables = {};
  for (const t of Object.keys(api.TABLES)) { if (t === "profiles") continue; try { tables[t] = await api.select(t); } catch { /* table not readable */ } }
  const payload = { app: "School Library Manager", format: 2, created: new Date().toISOString(), school: S("school_name"), version: "web-1.0", tables };
  downloadJSON(`library_backup_${today()}.json`, payload);
  return Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length]));
}
export function readBackupObject(obj) {
  if (!obj || obj.app !== "School Library Manager" || !obj.tables) throw new Error("This file is not a School Library Manager JSON backup.");
  for (const t of ["books", "members", "loans"]) if (!Array.isArray(obj.tables[t])) throw new Error(`The backup has no “${t}” data.`);
  return obj;
}
export async function restoreBackup(obj, onProgress = () => {}) {
  const counts = {};
  for (const t of api.RESTORE_ORDER) {
    const rows = obj.tables[t]; if (!rows?.length) continue;
    onProgress(`Restoring ${t} (${rows.length})…`);
    for (let i = 0; i < rows.length; i += 400) await api.upsert(t, rows.slice(i, i + 400));
    counts[t] = rows.length;
  }
  if (!api.isDemo) await api.rpc("fix_sequences").catch(() => {});
  if (obj.tables.activity_log?.length && api.isDemo) await api.upsert("activity_log", obj.tables.activity_log);
  log("Backup", "Restored backup", `${obj.created || ""}`);
  return counts;
}

export { classSortKey };
