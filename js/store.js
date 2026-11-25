// Data layer: one tiny API, two backends.
//   • Supabase  (when js/config.js has a URL + anon key)
//   • Demo      (sample data in localStorage so the UI can be tried instantly)
import { CONFIG } from "./config.js";

const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";
const PAGE = 1000;
export const isDemo = !(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);

function fail(message, code = "") { return Object.assign(new Error(message), { code }); }

// ------------------------------------------------------------------ Supabase
let sb = null;
function loadScript(src) {
  return new Promise((res, rej) => {
    if (window.supabase) return res();
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = () => rej(fail("Could not load the Supabase client library. Check your internet connection."));
    document.head.appendChild(s);
  });
}
function applyFilters(q, o) {
  for (const [k, v] of Object.entries(o.eq || {})) q = v === null ? q.is(k, null) : q.eq(k, v);
  for (const [c, op, v] of o.filters || []) q = q[op](c, v);
  return q;
}
function applyMatch(q, match) {
  for (const [k, v] of Object.entries(match)) q = v === null ? q.is(k, null) : q.eq(k, v);
  return q;
}
function unwrap({ data, error }) {
  if (error) throw fail(error.message || String(error), error.code || "");
  return data;
}

const remote = {
  async init() {
    await loadScript(SUPABASE_CDN);
    sb = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  },
  async list(table, o = {}) {
    const rows = [];
    for (let from = 0; ; from += PAGE) {
      let q = applyFilters(sb.from(table).select(o.select || "*"), o);
      for (const [c, asc] of o.order || []) q = q.order(c, { ascending: asc !== false });
      const to = o.limit ? Math.min(o.limit, from + PAGE) - 1 : from + PAGE - 1;
      const part = unwrap(await q.range(from, to));
      rows.push(...part);
      if (part.length < PAGE || (o.limit && rows.length >= o.limit)) break;
    }
    return rows;
  },
  async insert(table, rows) { return unwrap(await sb.from(table).insert(rows).select()); },
  async update(table, match, patch) { return unwrap(await applyMatch(sb.from(table).update(patch), match).select()); },
  async upsert(table, rows, onConflict) { return unwrap(await sb.from(table).upsert(rows, onConflict ? { onConflict } : {}).select()); },
  async remove(table, match) { unwrap(await applyMatch(sb.from(table).delete(), match)); },
  async rpc(name, args) { return unwrap(await sb.rpc(name, args)); },
  auth: {
    async restore() {
      const { data } = await sb.auth.getSession();
      return data.session ? remote.auth._profile(data.session.user) : null;
    },
    async _profile(user) {
      const { data, error } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (error) throw fail(error.message);
      if (!data) throw fail("No profile found for this account. Re-run supabase/schema.sql.");
      return { id: user.id, email: user.email, ...data };
    },
    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw fail(error.message);
      const p = await remote.auth._profile(data.user);
      if (!p.active) { await sb.auth.signOut(); throw fail("Your account is waiting for Administrator approval."); }
      sb.rpc("touch_login");
      return p;
    },
    async signUp(email, password, meta = {}) {
      // Separate non-persisting client so the Administrator's own session is not replaced.
      const tmp = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await tmp.auth.signUp({ email, password, options: { data: meta } });
      if (error) throw fail(error.message);
      return data.user;
    },
    async signOut() { await sb.auth.signOut(); },
  },
};

// ---------------------------------------------------------------------- Demo
const LS_KEY = "slm-demo-v3";
let DB = null;
const UNIQUE = {
  books: [["accession_no"], ["barcode"]], members: [["member_id"]], settings: [["key"]],
  non_accessioned_holdings: [["register_no"]], magazine_subscriptions: [["serial_no"]],
  individual_student_reading: [["reading_date", "period_no", "member_id"]],
  class_timetable: [["weekday", "period_no"]], stock_audit_scans: [["audit_id", "accession_no"]],
  magazine_receipts: [["subscription_id", "issue_serial"]],
};
const HAS_ID = new Set(["loans", "fine_charges", "fine_payments", "stock_audits", "stock_audit_scans", "classroom_reading_sessions",
  "individual_student_reading", "activity_log", "book_acquisitions", "book_reservations", "non_accessioned_holdings",
  "student_status_history", "magazine_subscriptions", "magazine_receipts"]);

function persist() { try { localStorage.setItem(LS_KEY, JSON.stringify(DB)); } catch { /* storage blocked: demo stays in memory */ } }
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };

function seedDemo() {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const D = {
    profiles: [
      { id: "u-admin", username: "admin", full_name: "Asha Nair", role: "Administrator", active: true, email: "admin@demo.school", created_at: new Date().toISOString() },
      { id: "u-lib", username: "librarian", full_name: "Ravi Menon", role: "Librarian", active: true, email: "librarian@demo.school", created_at: new Date().toISOString() },
    ],
    settings: Object.entries({ school_name: "Greenfield Public School", loan_days: "14", student_daily_fine: "2", staff_daily_fine: "0", fine_grace_days: "1",
      monthly_reading_target: "2", award_gold: "15", award_silver: "10", award_bronze: "5", academic_year_start_month: "4",
      backup_reminder_days: "7", last_external_backup: "", schema_version: "3.0.0" }).map(([key, value]) => ({ key, value })),
    books: [], members: [], loans: [], fine_charges: [], fine_payments: [], stock_audits: [], stock_audit_scans: [],
    classroom_reading_sessions: [], individual_student_reading: [], class_timetable: [], activity_log: [],
    book_acquisitions: [], book_reservations: [], non_accessioned_holdings: [], student_status_history: [],
    magazine_subscriptions: [], magazine_receipts: [], _seq: {},
  };
  const titles = [["The Jungle Book", "Rudyard Kipling", "Fiction"], ["Wings of Fire", "A.P.J. Abdul Kalam", "Biography"], ["Malgudi Days", "R.K. Narayan", "Fiction"],
    ["Charlotte's Web", "E.B. White", "Fiction"], ["A Brief History of Time", "Stephen Hawking", "Science"], ["The Diary of a Young Girl", "Anne Frank", "Biography"],
    ["Panchatantra Tales", "Vishnu Sharma", "Folk Tales"], ["Harry Potter and the Sorcerer's Stone", "J.K. Rowling", "Fantasy"], ["The Little Prince", "Antoine de Saint-Exupéry", "Fiction"],
    ["Discovery of India", "Jawaharlal Nehru", "History"], ["Gitanjali", "Rabindranath Tagore", "Poetry"], ["Treasure Island", "R.L. Stevenson", "Adventure"],
    ["The Story of My Experiments with Truth", "M.K. Gandhi", "Biography"], ["Swami and Friends", "R.K. Narayan", "Fiction"], ["Oliver Twist", "Charles Dickens", "Classic"],
    ["Alice in Wonderland", "Lewis Carroll", "Fantasy"], ["The Hobbit", "J.R.R. Tolkien", "Fantasy"], ["Introduction to Algebra", "S. Chand", "Mathematics"],
    ["Atlas of the World", "Oxford", "Reference"], ["Our Living Earth", "NCERT", "Science"], ["Tom Sawyer", "Mark Twain", "Adventure"], ["Heidi", "Johanna Spyri", "Fiction"],
    ["Ramayana for Children", "C. Rajagopalachari", "Mythology"], ["Mahabharata for Children", "C. Rajagopalachari", "Mythology"], ["Five Little Pigs", "Agatha Christie", "Mystery"],
    ["Sherlock Holmes Stories", "Arthur Conan Doyle", "Mystery"], ["The Magic Faraway Tree", "Enid Blyton", "Fantasy"], ["Matilda", "Roald Dahl", "Fiction"],
    ["Fantastic Mr Fox", "Roald Dahl", "Fiction"], ["Space Encyclopaedia", "DK", "Science"], ["Birds of India", "Salim Ali", "Nature"], ["Poems of Today", "Various", "Poetry"],
    ["Famous Five: Five on a Treasure Island", "Enid Blyton", "Adventure"], ["Kidnapped", "R.L. Stevenson", "Adventure"], ["Black Beauty", "Anna Sewell", "Classic"],
    ["Little Women", "Louisa May Alcott", "Classic"], ["Gulliver's Travels", "Jonathan Swift", "Classic"], ["Tales of Ancient India", "J.A.B. van Buitenen", "Folk Tales"],
    ["Ignited Minds", "A.P.J. Abdul Kalam", "Non-fiction"], ["The Wonder Book of Why", "Various", "Science"]];
  titles.forEach(([title, author, category], i) => D.books.push({
    accession_no: String(1001 + i), barcode: String(1001 + i), title, subtitle: "", author, publisher: pick(["Penguin", "Puffin", "NCERT", "Oxford", "Scholastic"]),
    publication_year: String(1990 + Math.floor(rnd() * 33)), isbn: "978" + String(Math.floor(rnd() * 1e10)).padStart(10, "0"), category, language: "English",
    shelf_location: "Rack " + "ABCDE"[i % 5] + "-" + (1 + (i % 4)), price: 150 + Math.floor(rnd() * 400), currency_code: "INR", status: i === 36 ? "Missing" : i === 37 ? "Damaged" : "Present", created_at: addDays(-300 + i * 3),
  }));
  const first = ["Aarav", "Diya", "Kabir", "Meera", "Ishaan", "Anaya", "Vihaan", "Saanvi", "Reyansh", "Myra", "Arjun", "Kiara", "Advait", "Navya", "Rohan", "Tara", "Yash", "Zoya", "Dev", "Ira", "Neil", "Pari", "Sahil", "Riya"];
  const last = ["Sharma", "Nair", "Iyer", "Patel", "Menon", "Reddy", "Khan", "Singh", "Das", "Joshi"];
  const classes = ["VI-A", "VI-B", "VII-A", "VII-B"];
  first.forEach((f, i) => D.members.push({ member_id: "S" + String(2001 + i), full_name: f + " " + pick(last), member_type: "Student", class_section: classes[i % 4], phone: "98" + String(Math.floor(rnd() * 1e8)).padStart(8, "0"), email: "", active: true, student_status: "Student", academic_year: "2026-27", created_at: addDays(-250) }));
  ["Mrs. Kavita Rao", "Mr. Suresh Pillai", "Ms. Leena George"].forEach((n, i) => D.members.push({ member_id: "T" + (101 + i), full_name: n, member_type: "Staff", class_section: "", phone: "", email: "", active: true, student_status: "Student", academic_year: "", created_at: addDays(-250) }));
  let lid = 1;
  const open = new Set();
  for (let m = 0; m < 220; m++) {
    const mem = pick(D.members.filter((x) => x.member_type === "Student")); const book = pick(D.books.filter((b) => b.status === "Present"));
    const issue = addDays(-Math.floor(rnd() * 170) - 20); const due = iso(new Date(new Date(issue).getTime() + 14 * 864e5));
    const ret = iso(new Date(new Date(issue).getTime() + (5 + Math.floor(rnd() * 16)) * 864e5));
    D.loans.push({ id: lid++, accession_no: book.accession_no, member_id: mem.member_id, issue_date: issue, due_date: due, return_date: ret, note: "", issued_by: "librarian", returned_by: "librarian", issued_at: issue + "T10:00:00", returned_at: ret + "T10:00:00" });
  }
  [[-20, "S2001", "1001"], [-9, "S2004", "1005"], [-3, "S2007", "1010"], [-1, "S2010", "1012"], [-30, "T101", "1018"], [0, "S2013", "1020"]].forEach(([off, mid, acc]) => {
    D.loans.push({ id: lid++, accession_no: acc, member_id: mid, issue_date: addDays(off), due_date: addDays(off + 14), return_date: null, note: "", issued_by: "librarian", returned_by: "", issued_at: addDays(off) + "T10:00:00", returned_at: null }); open.add(acc);
  });
  for (let w = 0; w < 6; w++) for (let wd = 0; wd < 6; wd++) for (let p = 1; p <= 10; p++) {
    if (w) continue;
    const grp1 = wd < 4; if (!grp1 && p > 7) continue;
    const start = 8 * 60 + (p - 1) * 45 + (p > 4 ? 30 : 0), end = start + 40; const f = (x) => String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
    D.class_timetable.push({ weekday: wd, period_no: p, period_name: p === 4 ? "Break" : "Period " + p, start_time: f(start), end_time: f(end), is_break: p === 4, class_section: "" });
  }
  for (let wd = 0; wd < 6; wd++) for (let p = 1; p <= 10; p++) if (!D.class_timetable.find((t) => t.weekday === wd && t.period_no === p)) D.class_timetable.push({ weekday: wd, period_no: p, period_name: "Period " + p, start_time: "", end_time: "", is_break: false, class_section: "" });
  let rid = 1; const seen = new Set();
  for (let r = 0; r < 140; r++) {
    const mem = pick(D.members.filter((x) => x.member_type === "Student")); const day = addDays(-Math.floor(rnd() * 120)); const p = 1 + Math.floor(rnd() * 6);
    const k = day + p + mem.member_id; if (seen.has(k)) continue; seen.add(k);
    D.individual_student_reading.push({ id: rid++, reading_date: day, class_section: mem.class_section, period_no: p, period_minutes: 40, start_time: "", end_time: "", teacher_name: "Mrs. Kavita Rao", member_id: mem.member_id, book_accession_no: pick(D.books).accession_no, activity: "Silent Reading", reading_status: pick(["Completed", "Completed", "In Progress", "Needs Support", "Absent"]), pages_read: String(10 + Math.floor(rnd() * 60)), comprehension_score: 1 + Math.floor(rnd() * 5), notes: "", created_at: day + "T11:00:00" });
  }
  for (let r = 0; r < 18; r++) D.classroom_reading_sessions.push({ id: r + 1, session_date: addDays(-r * 6), class_section: classes[r % 4], period_no: 6, period_minutes: 40, start_time: "13:00", end_time: "13:40", teacher_name: "Ms. Leena George", book_accession_no: pick(D.books).accession_no, total_students: 6, students_present: 5 + (r % 2), activity: "Silent Reading", notes: "", created_at: addDays(-r * 6) + "T13:00:00" });
  D.fine_charges.push({ id: 1, member_id: "S2001", loan_id: null, charge_type: "Damaged book", amount: 120, paid_amount: 40, description: "1038 — Black Beauty (torn cover)", created_at: addDays(-12) + "T10:00:00" });
  D.fine_payments.push({ id: 1, charge_id: 1, amount: 40, payment_date: addDays(-5), payment_method: "Cash", receipt_note: "Part payment" });
  D.book_acquisitions.push({ id: 1, purchase_date: addDays(-40), supplier: "Classic Book House", invoice_no: "INV-2291", title: "Science Encyclopaedia", author: "DK", isbn: "", quantity: 4, unit_cost: 450, currency_code: "INR", notes: "", created_at: addDays(-40) + "T10:00:00" });
  D.non_accessioned_holdings.push({ id: 1, register_no: "NA-001", title: "Oxford School Dictionary", holding_type: "Reference Book", author: "Oxford", publisher: "OUP", publication_year: "2020", isbn: "", classification_no: "423", shelf_location: "Reference", quantity: 2, donor_supplier: "", received_date: addDays(-90), remarks: "", status: "Available", created_at: addDays(-90) + "T10:00:00" });
  D.magazine_subscriptions.push({ id: 1, serial_no: "MG-001", title: "Science Reporter", publication_type: "Magazine", publisher: "CSIR", supplier: "Metro Agency", frequency: "Monthly", custom_frequency: "", language: "English", subscription_no: "SR-4421", cost: 600, currency_code: "INR", start_date: addDays(-200), end_date: addDays(165), renewal_due: addDays(20), delivery_address: "", contact_person: "", phone: "", email: "", status: "Active", notes: "", created_at: addDays(-200) + "T10:00:00" });
  D.book_reservations.push({ id: 1, member_id: "S2002", accession_no: "1001", requested_at: addDays(-2) + "T09:00:00", status: "Pending", updated_at: addDays(-2) + "T09:00:00" });
  D._seq = { loans: lid, individual_student_reading: rid, classroom_reading_sessions: 19, fine_charges: 2, fine_payments: 2, book_acquisitions: 2, non_accessioned_holdings: 2, magazine_subscriptions: 2, book_reservations: 2 };
  return D;
}
function dbLoad() {
  if (DB) return DB;
  try { DB = JSON.parse(localStorage.getItem(LS_KEY)); } catch { DB = null; }
  if (!DB) { DB = seedDemo(); persist(); }
  return DB;
}
function cmp(a, b) { if (a == null && b == null) return 0; if (a == null) return -1; if (b == null) return 1; return a < b ? -1 : a > b ? 1 : 0; }
function matchesFilter(row, [c, op, v]) {
  const x = row[c];
  switch (op) {
    case "eq": return x === v; case "neq": return x !== v; case "gt": return x != null && x > v; case "gte": return x != null && x >= v;
    case "lt": return x != null && x < v; case "lte": return x != null && x <= v; case "is": return v === null ? x == null : x === v;
    case "in": return v.includes(x); case "ilike": return String(x ?? "").toLowerCase().includes(String(v).replace(/%/g, "").toLowerCase());
    default: return true;
  }
}
function filterRows(rows, o) {
  const fs = [...Object.entries(o.eq || {}).map(([k, v]) => [k, "is", v === null ? null : v]), ...(o.filters || [])];
  return rows.filter((r) => fs.every((f) => (f[1] === "is" && f[2] !== null ? r[f[0]] === f[2] : matchesFilter(r, f))));
}
function checkUnique(table, rows, row, ignore) {
  for (const cols of UNIQUE[table] || []) {
    if (cols.every((c) => row[c] == null || row[c] === "")) continue;
    if (rows.some((r) => r !== ignore && cols.every((c) => r[c] === row[c]))) throw fail(`duplicate key value violates unique constraint (${cols.join(", ")})`, "23505");
  }
  if (table === "loans" && row.return_date == null && rows.some((r) => r !== ignore && r.accession_no === row.accession_no && r.return_date == null))
    throw fail("duplicate key value violates unique constraint uq_loans_one_open", "23505");
}
const local = {
  async init() { dbLoad(); },
  reset() { DB = seedDemo(); persist(); },
  async list(table, o = {}) {
    let rows = filterRows(dbLoad()[table] || [], o).map((r) => ({ ...r }));
    for (const [c, asc] of [...(o.order || [])].reverse()) rows.sort((a, b) => (asc === false ? -1 : 1) * cmp(a[c], b[c]));
    return o.limit ? rows.slice(0, o.limit) : rows;
  },
  async insert(table, rows) {
    const D = dbLoad(); const list = D[table] ||= []; const out = [];
    for (const r0 of Array.isArray(rows) ? rows : [rows]) {
      const r = { ...r0 };
      if (HAS_ID.has(table) && r.id == null) { D._seq[table] = D._seq[table] || list.reduce((m, x) => Math.max(m, x.id), 0) + 1; r.id = D._seq[table]++; }
      if (["fine_charges", "activity_log", "fine_payments"].includes(table)) { if (table === "fine_charges") r.paid_amount ??= 0; }
      r.created_at ??= table === "books" || table === "members" ? iso(new Date()) : new Date().toISOString();
      if (table === "activity_log") { delete r.created_at; r.logged_at ??= new Date().toISOString(); }
      if (table === "fine_payments") { delete r.created_at; r.payment_date ??= iso(new Date()); }
      if (table === "book_reservations") { r.status ??= "Pending"; r.requested_at ??= new Date().toISOString(); r.updated_at ??= r.requested_at; }
      checkUnique(table, list, r); list.push(r); out.push({ ...r });
    }
    persist(); return out;
  },
  async update(table, match, patch) {
    const list = dbLoad()[table] || []; const out = [];
    for (const r of list) if (Object.entries(match).every(([k, v]) => r[k] === v)) {
      const n = { ...r, ...patch }; checkUnique(table, list, n, r); Object.assign(r, patch); out.push({ ...r });
    }
    persist(); return out;
  },
  async upsert(table, rows, onConflict) {
    const list = dbLoad()[table] ||= []; const keys = (onConflict || "").split(",").filter(Boolean); const out = [];
    for (const r of Array.isArray(rows) ? rows : [rows]) {
      const ex = keys.length ? list.find((x) => keys.every((k) => x[k] === r[k])) : null;
      if (ex) { Object.assign(ex, r); out.push({ ...ex }); } else out.push(...(await local.insert(table, r)));
    }
    persist(); return out;
  },
  async remove(table, match) {
    const D = dbLoad(); D[table] = (D[table] || []).filter((r) => !Object.entries(match).every(([k, v]) => r[k] === v)); persist();
  },
  async rpc() { return null; },
  auth: {
    _key: "slm-demo-session",
    async restore() { try { const id = sessionStorage.getItem(local.auth._key); return id ? dbLoad().profiles.find((p) => p.id === id) || null : null; } catch { return null; } },
    async signIn(email, password) {
      const ok = { "admin@demo.school": "admin123", "librarian@demo.school": "library123" };
      const p = dbLoad().profiles.find((x) => x.email === email.trim().toLowerCase());
      if (!p || ok[p.email] !== password) throw fail("Invalid login credentials");
      if (!p.active) throw fail("Your account is waiting for Administrator approval.");
      try { sessionStorage.setItem(local.auth._key, p.id); } catch { /* ignore */ }
      return { ...p };
    },
    async signUp(email, password, meta = {}) {
      const D = dbLoad(); if (D.profiles.some((p) => p.email === email)) throw fail("User already registered");
      const p = { id: "u-" + Math.random().toString(36).slice(2, 9), username: meta.username || email.split("@")[0], full_name: meta.full_name || "", role: "Librarian", active: false, email, created_at: new Date().toISOString() };
      D.profiles.push(p); persist(); return p;
    },
    async signOut() { try { sessionStorage.removeItem(local.auth._key); } catch { /* ignore */ } },
  },
};

const impl = isDemo ? local : remote;
export const store = {
  isDemo, init: () => impl.init(), list: (t, o) => impl.list(t, o), insert: (t, r) => impl.insert(t, r),
  update: (t, m, p) => impl.update(t, m, p), upsert: (t, r, c) => impl.upsert(t, r, c), remove: (t, m) => impl.remove(t, m),
  rpc: (n, a) => impl.rpc(n, a), auth: impl.auth, resetDemo: () => local.reset?.(),
  async one(table, eq) { return (await impl.list(table, { eq, limit: 1 }))[0] || null; },
};
