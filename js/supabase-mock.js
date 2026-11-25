/* =========================================================================
   Demo-mode backend.
   A tiny in-browser stand-in for supabase-js (localStorage). It implements the
   subset of the Supabase API this app uses, so you can try every screen before
   connecting a real project. It is used ONLY when js/config.js has no keys.
   ========================================================================= */

const KEY = "slm_demo_db_v1";
const SESSION_KEY = "slm_demo_session_v1";

const iso = (d) => d.toISOString().slice(0, 10);
const today = () => iso(new Date());
const addDays = (n, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() + n); return iso(d); };

/* ---- table metadata: primary key, unique sets, defaults, required fields ---- */
const T = {
  settings: { pk: ["key"] },
  profiles: { pk: ["id"] },
  books: { pk: ["accession_no"], unique: [["barcode"]], req: ["title"], def: () => ({ subtitle: "", status: "Present", language: "English", currency_code: "INR", price: 0, created_at: today() }), enums: { status: ["Present", "Missing", "Lost", "Damaged"] } },
  members: { pk: ["member_id"], req: ["full_name", "member_type"], def: () => ({ active: true, student_status: "Student", academic_year: "", class_section: "", phone: "", email: "", created_at: today() }), enums: { member_type: ["Student", "Staff"] } },
  loans: { pk: ["id"], auto: "id", def: () => ({ note: "", issued_by: "", returned_by: "", return_date: null }) },
  fine_charges: { pk: ["id"], auto: "id", def: () => ({ paid_amount: 0, description: "", loan_id: null, created_at: new Date().toISOString() }) },
  fine_payments: { pk: ["id"], auto: "id", def: () => ({ payment_date: today(), payment_method: "Cash", receipt_note: "" }) },
  stock_audits: { pk: ["id"], auto: "id", def: () => ({ started_at: new Date().toISOString(), finished_at: null }) },
  stock_audit_scans: { pk: ["id"], auto: "id", unique: [["audit_id", "accession_no"]], def: () => ({ scanned_at: new Date().toISOString() }) },
  classroom_reading_sessions: { pk: ["id"], auto: "id", def: () => ({ created_at: new Date().toISOString() }) },
  individual_student_reading: { pk: ["id"], auto: "id", unique: [["reading_date", "period_no", "member_id"]], def: () => ({ created_at: new Date().toISOString() }) },
  class_timetable: { pk: ["weekday", "period_no"] },
  activity_log: { pk: ["id"], auto: "id", def: () => ({ logged_at: new Date().toISOString(), computer: "web", details: "" }) },
  book_acquisitions: { pk: ["id"], auto: "id", def: () => ({ created_at: new Date().toISOString() }) },
  book_reservations: { pk: ["id"], auto: "id", def: () => ({ status: "Pending", requested_at: new Date().toISOString(), updated_at: new Date().toISOString() }) },
  non_accessioned_holdings: { pk: ["id"], auto: "id", unique: [["register_no"]], def: () => ({ quantity: 1, status: "Available", created_at: new Date().toISOString() }) },
  student_status_history: { pk: ["id"], auto: "id", def: () => ({ recorded_at: new Date().toISOString() }) },
  magazine_subscriptions: { pk: ["id"], auto: "id", unique: [["serial_no"]], def: () => ({ created_at: new Date().toISOString(), status: "Active" }) },
  magazine_receipts: { pk: ["id"], auto: "id", unique: [["subscription_id", "issue_serial"]], def: () => ({ quantity: 1 }) },
};

/* ---------------------------- demo seed data ---------------------------- */
function seed() {
  const db = Object.fromEntries(Object.keys(T).map((k) => [k, []]));
  db._seq = {};
  const nextId = (t) => (db._seq[t] = (db._seq[t] || 0) + 1);
  const ins = (t, row) => { const d = T[t].def ? T[t].def() : {}; const r = { ...d, ...row }; if (T[t].auto && r[T[t].auto] == null) r[T[t].auto] = nextId(t); db[t].push(r); return r; };

  [["school_name", "Greenfield Public School Library"], ["loan_days", "14"], ["student_daily_fine", "0"], ["staff_daily_fine", "0"], ["fine_grace_days", "0"], ["monthly_reading_target", "2"], ["award_gold", "15"], ["award_silver", "10"], ["award_bronze", "5"], ["academic_year_start_month", "4"], ["schema_version", "2.3.0-web"]]
    .forEach(([key, value]) => ins("settings", { key, value }));

  const cats = ["Fiction", "Science", "History", "Biography", "Mathematics", "Poetry", "Adventure", "Reference"];
  const titles = [["The Jungle Book", "Rudyard Kipling"], ["Wings of Fire", "A.P.J. Abdul Kalam"], ["Malgudi Days", "R.K. Narayan"], ["Harry Potter and the Philosopher's Stone", "J.K. Rowling"], ["Charlotte's Web", "E.B. White"], ["The Story of My Experiments with Truth", "M.K. Gandhi"], ["A Brief History of Time", "Stephen Hawking"], ["Discovery of India", "Jawaharlal Nehru"], ["Panchatantra Tales", "Vishnu Sharma"], ["Treasure Island", "R.L. Stevenson"], ["Swami and Friends", "R.K. Narayan"], ["The Diary of a Young Girl", "Anne Frank"], ["Alice in Wonderland", "Lewis Carroll"], ["Gulliver's Travels", "Jonathan Swift"], ["Oliver Twist", "Charles Dickens"], ["The Little Prince", "Antoine de Saint-Exupéry"], ["Geronimo Stilton: Lost Treasure", "Geronimo Stilton"], ["Amar Chitra Katha: Ramayana", "Anant Pai"], ["Fun with Maths", "Ravi Shankar"], ["The Wonder of Science", "Anita Rao"], ["Oxford Student Atlas", "Oxford"], ["Concise Dictionary", "Oxford"], ["Heidi", "Johanna Spyri"], ["Black Beauty", "Anna Sewell"], ["Tom Sawyer", "Mark Twain"], ["Robinson Crusoe", "Daniel Defoe"], ["Tales of Tenali Raman", "Folk"], ["Gitanjali", "Rabindranath Tagore"], ["Famous Five: Treasure", "Enid Blyton"], ["The Secret Garden", "Frances Burnett"]];
  titles.forEach(([title, author], i) => {
    ins("books", { accession_no: String(1001 + i), barcode: String(1001 + i), title, author, publisher: "Demo Press", publication_year: String(1995 + (i % 28)), isbn: "978" + String(1000000000 + i * 7919).slice(0, 10), category: cats[i % cats.length], shelf_location: "S" + (1 + (i % 6)), price: 150 + (i % 7) * 40, created_at: addDays(-120 + i * 3) });
  });
  db.books[5].status = "Missing"; db.books[11].status = "Damaged"; db.books[23].status = "Lost";

  const names = ["Aarav Sharma", "Diya Patel", "Ishaan Reddy", "Ananya Iyer", "Vihaan Gupta", "Myra Nair", "Reyansh Singh", "Saanvi Menon", "Arjun Das", "Kiara Khan", "Advait Joshi", "Navya Rao", "Kabir Mehta", "Aditi Verma", "Rohan Bose", "Tara Kapoor", "Yash Pillai", "Meera Shah", "Dev Malhotra", "Riya Chawla", "Krish Banerjee", "Sia Agarwal", "Neil D'Souza", "Pari Thakur"];
  const classes = ["VI-A", "VI-B", "VII-A", "VII-B", "VIII-A", "VIII-B"];
  names.forEach((n, i) => ins("members", { member_id: "S" + String(2001 + i), full_name: n, member_type: "Student", class_section: classes[i % classes.length], phone: "98" + String(10000000 + i * 31337).slice(0, 8), email: "", academic_year: "2026-27", created_at: addDays(-200) }));
  ["Mrs. Lakshmi Devi", "Mr. Rajesh Kumar", "Ms. Fatima Begum"].forEach((n, i) => ins("members", { member_id: "T" + (101 + i), full_name: n, member_type: "Staff", class_section: "", phone: "", email: "" }));

  // Loans: a few overdue, several active, many returned
  const issue = (acc, mid, issueDaysAgo, due, ret) => ins("loans", { accession_no: acc, member_id: mid, issue_date: addDays(-issueDaysAgo), due_date: addDays(-issueDaysAgo + due), return_date: ret == null ? null : addDays(-issueDaysAgo + ret), issued_by: "admin", returned_by: ret == null ? "" : "admin" });
  issue("1001", "S2001", 30, 14, null); issue("1002", "S2002", 26, 14, null); issue("1003", "S2003", 8, 14, null);
  issue("1004", "S2004", 5, 14, null); issue("1007", "T101", 20, 14, null); issue("1009", "S2006", 2, 14, null);
  let k = 0;
  for (let m = 0; m < 22; m++) for (let j = 0; j < 3 + (m % 4); j++) {
    const acc = String(1012 + ((m * 3 + j * 5) % 18)); const ago = 12 + ((m * 11 + j * 17) % 160); const late = (m + j) % 5 === 0;
    if (db.loans.some((l) => l.accession_no === acc && l.return_date == null)) continue;
    issue(acc, "S" + String(2001 + (m % 24)), ago, 14, late ? 14 + 3 + (k++ % 8) : 5 + ((m + j) % 9));
  }
  // Reading records
  const acts = ["Silent Reading", "Read Aloud", "Book Discussion", "Storytelling"];
  for (let d = 1; d < 25; d++) {
    const date = addDays(-d); const wd = (new Date(date).getDay() + 6) % 7; if (wd > 5) continue;
    ins("classroom_reading_sessions", { session_date: date, class_section: classes[d % classes.length], period_no: 1 + (d % 6), period_minutes: 40, start_time: "09:00", end_time: "09:40", teacher_name: "Mrs. Lakshmi Devi", book_accession_no: String(1001 + (d % 10)), total_students: 32, students_present: 28 + (d % 4), activity: acts[d % 4], notes: "" });
  }
  const st = ["Completed", "Completed", "In Progress", "Needs Support", "Completed"];
  for (let d = 1; d < 40; d++) {
    const mid = "S" + String(2001 + (d % 24)); const mem = db.members.find((x) => x.member_id === mid);
    ins("individual_student_reading", { reading_date: addDays(-d * 2), class_section: mem.class_section, period_no: 1 + (d % 7), period_minutes: 40, start_time: "", end_time: "", teacher_name: "Mr. Rajesh Kumar", member_id: mid, book_accession_no: String(1001 + ((d * 7) % 30)), activity: "Silent Reading", reading_status: st[d % 5], pages_read: String(10 + ((d * 13) % 60)), comprehension_score: 1 + (d % 5), notes: "" });
  }
  // Timetable
  for (let wd = 0; wd < 6; wd++) for (let p = 1; p <= 10; p++) {
    const mins = 8 * 60 + 30 + (p - 1) * 45 + (p > 4 ? 20 : 0); const f = (x) => String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
    ins("class_timetable", { weekday: wd, period_no: p, period_name: p === 4 ? "Lunch Break" : "Period " + p, start_time: p <= (wd < 4 ? 10 : 7) ? f(mins) : "", end_time: p <= (wd < 4 ? 10 : 7) ? f(mins + 40) : "", is_break: p === 4, class_section: "" });
  }
  ins("fine_charges", { member_id: "S2001", loan_id: 1, charge_type: "Overdue", amount: 32, description: "Overdue loan #1" });
  ins("fine_charges", { member_id: "S2005", charge_type: "Damaged book", amount: 120, paid_amount: 60, description: "1012 — The Diary of a Young Girl" });
  ins("fine_payments", { charge_id: 2, amount: 60, payment_date: addDays(-3), payment_method: "UPI", receipt_note: "Part payment" });
  ins("non_accessioned_holdings", { register_no: "NA-001", title: "Encyclopaedia Britannica (Set of 20)", holding_type: "Reference Book", quantity: 20, shelf_location: "REF-1", received_date: addDays(-300) });
  ins("non_accessioned_holdings", { register_no: "NA-002", title: "Wonders of the Universe", holding_type: "Gift Book", donor_supplier: "Mr. A. Kumar (Alumnus)", quantity: 2, received_date: addDays(-40) });
  ins("magazine_subscriptions", { serial_no: "MAG-001", title: "Chandamama", publisher: "Chandamama Ltd", supplier: "City News Agency", frequency: "Monthly", language: "English", cost: 600, start_date: addDays(-200), end_date: addDays(165), renewal_due: addDays(12), contact_person: "Mr. Prasad", phone: "9800000000" });
  ins("magazine_subscriptions", { serial_no: "MAG-002", title: "National Geographic Kids", publisher: "NatGeo", supplier: "City News Agency", frequency: "Monthly", language: "English", cost: 1800, start_date: addDays(-100), end_date: addDays(265), renewal_due: addDays(250) });
  ins("magazine_receipts", { subscription_id: 1, issue_serial: "2026-10", issue_date: addDays(-40), received_date: addDays(-38) });
  ins("magazine_receipts", { subscription_id: 1, issue_serial: "2026-11", issue_date: addDays(-8), received_date: addDays(-6) });
  ins("book_acquisitions", { purchase_date: addDays(-60), supplier: "Bharat Book Depot", invoice_no: "INV-2291", title: "Assorted storybooks (Grade 6–8)", quantity: 25, unit_cost: 185, currency_code: "INR", notes: "Annual purchase" });
  ins("book_reservations", { member_id: "S2007", accession_no: "1001", status: "Pending" });
  ins("activity_log", { username: "admin", category: "Sign-in", action: "Demo data created", details: "Sample records generated for demo mode" });

  // Demo accounts
  db._users = [{ id: "demo-admin", email: "admin@demo.school", password: "demo1234", meta: { full_name: "Demo Administrator" } }];
  db.profiles.push({ id: "demo-admin", email: "admin@demo.school", username: "admin", full_name: "Demo Administrator", role: "Administrator", active: true, created_at: new Date().toISOString() });
  return db;
}

/* ---------------------------- persistence ---------------------------- */
let mem = null;
function load() {
  if (mem) return mem;
  try { const raw = localStorage.getItem(KEY); if (raw) { mem = JSON.parse(raw); return mem; } } catch { /* ignore */ }
  mem = seed(); save(); return mem;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* storage full or blocked: stay in memory */ } }
export function resetDemo() { mem = null; try { localStorage.removeItem(KEY); localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ } load(); }

/* ---------------------------- query builder ---------------------------- */
const likeRe = (pat, ci) => new RegExp("^" + String(pat).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".") + "$", ci ? "is" : "s");
const norm = (v) => (v === undefined ? null : v);
const cmp = (a, b) => { if (a == null && b == null) return 0; if (a == null) return -1; if (b == null) return 1; if (typeof a === "number" && typeof b === "number") return a - b; return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" }); };

function testFilter(row, f) {
  const v = norm(row[f.col]);
  switch (f.op) {
    case "eq": return v == f.val || String(v) === String(f.val);
    case "neq": return !(v == f.val || String(v) === String(f.val));
    case "gt": return v != null && cmp(v, f.val) > 0;
    case "gte": return v != null && cmp(v, f.val) >= 0;
    case "lt": return v != null && cmp(v, f.val) < 0;
    case "lte": return v != null && cmp(v, f.val) <= 0;
    case "like": return v != null && likeRe(f.val, false).test(String(v));
    case "ilike": return v != null && likeRe(f.val, true).test(String(v));
    case "in": return f.val.some((x) => String(x) === String(v));
    case "is": return f.val === null ? v === null : v === f.val;
    case "not": return !testFilter(row, { col: f.col, op: f.inner, val: f.val });
    case "or": return f.val.some((g) => testFilter(row, g));
    default: return true;
  }
}
function parseOr(str) {
  return str.split(",").map((part) => {
    const m = part.match(/^([^.]+)\.(eq|neq|gt|gte|lt|lte|like|ilike|is|in)\.(.*)$/);
    if (!m) return { col: "", op: "eq", val: "" };
    let val = m[3]; if (m[2] === "is") val = val === "null" ? null : val === "true"; if (m[2] === "in") val = val.replace(/^\(|\)$/g, "").split(",");
    return { col: m[1], op: m[2], val };
  });
}
const coerceNum = (t, r) => { for (const k of ["price", "amount", "paid_amount", "cost", "unit_cost"]) if (k in r && r[k] !== null && r[k] !== "") r[k] = Number(r[k]); };

class Query {
  constructor(client, table) { Object.assign(this, { c: client, table, op: "select", filters: [], orders: [], lim: null, rng: null, cnt: null, head: false, one: null, ret: false, payload: null, onConflict: null }); }
  select(_cols, opts = {}) { if (this.op === "select") this.op = "select"; else this.ret = true; if (opts.count) this.cnt = opts.count; if (opts.head) this.head = true; return this; }
  insert(p) { this.op = "insert"; this.payload = p; return this; }
  update(p) { this.op = "update"; this.payload = p; return this; }
  upsert(p, o = {}) { this.op = "upsert"; this.payload = p; this.onConflict = o.onConflict || null; return this; }
  delete() { this.op = "delete"; return this; }
  _f(col, op, val, extra) { this.filters.push({ col, op, val, ...extra }); return this; }
  eq(c, v) { return this._f(c, "eq", v); } neq(c, v) { return this._f(c, "neq", v); } gt(c, v) { return this._f(c, "gt", v); } gte(c, v) { return this._f(c, "gte", v); }
  lt(c, v) { return this._f(c, "lt", v); } lte(c, v) { return this._f(c, "lte", v); } like(c, v) { return this._f(c, "like", v); } ilike(c, v) { return this._f(c, "ilike", v); }
  in(c, v) { return this._f(c, "in", v); } is(c, v) { return this._f(c, "is", v); }
  not(c, op, v) { return this._f(c, "not", v, { inner: op }); }
  or(str) { return this._f("", "or", parseOr(str)); }
  match(o) { Object.entries(o).forEach(([k, v]) => this.eq(k, v)); return this; }
  order(col, o = {}) { this.orders.push({ col, asc: o.ascending !== false }); return this; }
  limit(n) { this.lim = n; return this; }
  range(a, b) { this.rng = [a, b]; return this; }
  single() { this.one = "single"; return this; }
  maybeSingle() { this.one = "maybe"; return this; }
  then(res, rej) { return Promise.resolve().then(() => this._run()).then(res, rej); }

  _run() {
    const db = load(); const t = this.table; let meta = T[t];
    if (t === "public_catalogue") return this._viewCatalogue(db);
    if (!meta) return { data: null, error: { message: `Unknown table ${t}` } };
    const err = (message, code) => ({ data: null, error: { message, code }, count: null });
    const rows = db[t];
    const matched = () => rows.filter((r) => this.filters.every((f) => testFilter(r, f)));
    const finish = (list, count) => {
      let out = list;
      if (this.one) { if (out.length > 1 && this.one === "single") return err("JSON object requested, multiple (or no) rows returned", "PGRST116"); if (!out.length) return this.one === "single" ? err("JSON object requested, multiple (or no) rows returned", "PGRST116") : { data: null, error: null, count }; return { data: { ...out[0] }, error: null, count }; }
      return { data: out.map((r) => ({ ...r })), error: null, count };
    };
    if (this.op === "select") {
      let out = matched();
      const count = this.cnt ? out.length : null;
      for (const o of [...this.orders].reverse()) out = [...out].sort((a, b) => (o.asc ? 1 : -1) * cmp(a[o.col], b[o.col]));
      if (this.rng) out = out.slice(this.rng[0], this.rng[1] + 1);
      if (this.lim != null) out = out.slice(0, this.lim);
      if (this.head) return { data: null, error: null, count };
      return finish(out, count);
    }
    const checkRow = (r) => {
      for (const k of meta.req || []) if (r[k] == null || r[k] === "") return `null value in column "${k}" violates not-null constraint`;
      for (const [k, vals] of Object.entries(meta.enums || {})) if (r[k] != null && !vals.includes(r[k])) return `new row violates check constraint on "${k}"`;
      if (t === "loans" && r.due_date < r.issue_date) return "new row for relation \"loans\" violates check constraint";
      return null;
    };
    const dup = (r, skip) => {
      for (const set of [meta.pk, ...(meta.unique || [])]) {
        if (set.some((k) => r[k] == null)) continue;
        if (rows.some((x) => x !== skip && set.every((k) => String(x[k]) === String(r[k])))) return `duplicate key value violates unique constraint (${set.join(", ")})`;
      }
      if (t === "loans" && r.return_date == null && rows.some((x) => x !== skip && x.accession_no === r.accession_no && x.return_date == null)) return "duplicate key value violates unique constraint \"uq_loans_one_open\"";
      if (t === "fine_charges" && r.charge_type === "Overdue" && r.loan_id != null && rows.some((x) => x !== skip && x.charge_type === "Overdue" && x.loan_id === r.loan_id)) return "duplicate key value violates unique constraint \"uq_fine_overdue_loan\"";
      return null;
    };
    const fk = (r) => {
      if (t === "loans") { if (!db.books.some((b) => b.accession_no === r.accession_no)) return "violates foreign key constraint (accession_no)"; if (!db.members.some((m) => m.member_id === r.member_id)) return "violates foreign key constraint (member_id)"; }
      if (["fine_charges", "individual_student_reading", "book_reservations", "student_status_history"].includes(t) && !db.members.some((m) => m.member_id === r.member_id)) return "violates foreign key constraint (member_id)";
      return null;
    };
    if (this.op === "insert" || this.op === "upsert") {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload]; const made = []; const snapshot = JSON.stringify(rows);
      for (const p of list) {
        let r = { ...(meta.def ? meta.def() : {}), ...p }; coerceNum(t, r);
        if (this.op === "upsert") {
          const keys = this.onConflict ? this.onConflict.split(",").map((s) => s.trim()) : meta.pk;
          const ex = rows.find((x) => keys.every((k) => String(x[k]) === String(r[k])));
          if (ex) { Object.assign(ex, p); coerceNum(t, ex); made.push(ex); continue; }
        }
        if (meta.auto && r[meta.auto] == null) r[meta.auto] = (db._seq[t] = (db._seq[t] || 0) + 1);
        const m = checkRow(r) || fk(r) || dup(r, null);
        if (m) { rows.length = 0; rows.push(...JSON.parse(snapshot)); return err(m, "23505"); }
        rows.push(r); made.push(r);
      }
      save(); return this.ret || this.one ? finish(made) : { data: null, error: null, count: null };
    }
    if (this.op === "update") {
      const targets = matched(); const before = JSON.stringify(targets);
      for (const r of targets) {
        const next = { ...r, ...this.payload }; coerceNum(t, next);
        const m = checkRow(next) || dup(next, r); if (m) { targets.forEach((x, i) => Object.assign(x, JSON.parse(before)[i])); return err(m, "23505"); }
        // cascade primary-key renames (ON UPDATE CASCADE)
        if (t === "books" && next.accession_no !== r.accession_no) { db.loans.forEach((l) => { if (l.accession_no === r.accession_no) l.accession_no = next.accession_no; }); }
        Object.assign(r, next);
      }
      save(); return this.ret || this.one ? finish(targets) : { data: null, error: null, count: null };
    }
    if (this.op === "delete") {
      const targets = matched();
      if (t === "books" && targets.some((b) => db.loans.some((l) => l.accession_no === b.accession_no))) return err("update or delete on table \"books\" violates foreign key constraint on loans", "23503");
      if (t === "members" && targets.some((m) => db.loans.some((l) => l.member_id === m.member_id) || db.individual_student_reading.some((l) => l.member_id === m.member_id))) return err("update or delete on table \"members\" violates foreign key constraint", "23503");
      for (const r of targets) { rows.splice(rows.indexOf(r), 1); if (t === "stock_audits") db.stock_audit_scans = db.stock_audit_scans.filter((s) => s.audit_id !== r.id); if (t === "fine_charges") db.fine_payments = db.fine_payments.filter((p) => p.charge_id !== r.id); if (t === "magazine_subscriptions") db.magazine_receipts = db.magazine_receipts.filter((x) => x.subscription_id !== r.id); }
      save(); return this.ret ? finish(targets) : { data: null, error: null, count: null };
    }
    return err("Unsupported operation");
  }
  _viewCatalogue(db) {
    const open = new Set(db.loans.filter((l) => l.return_date == null).map((l) => l.accession_no));
    const view = db.books.map((b) => ({ ...b, available: b.status === "Present" && !open.has(b.accession_no) }));
    const q = new Query(this.c, "__view"); Object.assign(q, this, { table: "__view" });
    const saved = db.__view; db.__view = view; T.__view = { pk: ["accession_no"] };
    const res = Query.prototype._run.call(Object.assign(q, { table: "__view" }));
    db.__view = saved; return res;
  }
}

/* ---------------------------- auth ---------------------------- */
function makeAuth() {
  const listeners = new Set();
  const readSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } };
  const emit = (ev, s) => listeners.forEach((cb) => { try { cb(ev, s); } catch { /* ignore */ } });
  const mk = (u) => ({ access_token: "demo", user: { id: u.id, email: u.email, user_metadata: u.meta || {} } });
  return {
    async getSession() { return { data: { session: readSession() }, error: null }; },
    onAuthStateChange(cb) { listeners.add(cb); return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }; },
    async signInWithPassword({ email, password }) {
      const db = load(); const u = db._users.find((x) => x.email.toLowerCase() === String(email).trim().toLowerCase());
      if (!u || u.password !== password) return { data: { session: null }, error: { message: "Invalid login credentials" } };
      const s = mk(u); try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* ignore */ } emit("SIGNED_IN", s); return { data: { session: s, user: s.user }, error: null };
    },
    async signUp({ email, password, options }) {
      const db = load(); email = String(email).trim().toLowerCase();
      if (db._users.some((u) => u.email === email)) return { data: null, error: { message: "User already registered" } };
      if (String(password).length < 6) return { data: null, error: { message: "Password should be at least 6 characters." } };
      const u = { id: "u" + Date.now(), email, password, meta: options?.data || {} }; db._users.push(u);
      const first = db.profiles.length === 0;
      db.profiles.push({ id: u.id, email, username: email.split("@")[0], full_name: u.meta.full_name || "", role: first ? "Administrator" : "Librarian", active: first, created_at: new Date().toISOString() });
      save(); const s = mk(u); try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* ignore */ } emit("SIGNED_IN", s);
      return { data: { session: s, user: s.user }, error: null };
    },
    async signOut() { try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ } emit("SIGNED_OUT", null); return { error: null }; },
    async resetPasswordForEmail() { return { data: {}, error: null }; },
    async updateUser({ password }) { const s = readSession(); if (!s) return { error: { message: "Not signed in" } }; const u = load()._users.find((x) => x.id === s.user.id); if (password) { u.password = password; save(); } return { data: {}, error: null }; },
  };
}

/* ---------------------------- RPC ---------------------------- */
function rpc(name, args = {}) {
  const db = load();
  if (name === "public_school_name") return { data: (db.settings.find((s) => s.key === "school_name") || {}).value || "School Library", error: null };
  if (name === "sync_overdue_charges") {
    const g = (k) => Number((db.settings.find((s) => s.key === k) || {}).value || 0);
    const grace = g("fine_grace_days"), sRate = g("student_daily_fine"), tRate = g("staff_daily_fine"); const now = today();
    for (const l of db.loans) {
      if (args.p_member && l.member_id !== args.p_member) continue;
      const qualifies = (l.return_date == null && l.due_date < now) || (l.return_date && l.return_date > l.due_date);
      if (!qualifies) continue;
      const m = db.members.find((x) => x.member_id === l.member_id); if (!m) continue;
      const end = l.return_date || now; const days = Math.max(0, Math.round((new Date(end) - new Date(l.due_date)) / 864e5) - grace);
      const amt = Math.round(days * (m.member_type === "Student" ? sRate : tRate) * 100) / 100; if (amt <= 0) continue;
      const ch = db.fine_charges.find((c) => c.loan_id === l.id && c.charge_type === "Overdue");
      if (ch) ch.amount = Math.max(ch.paid_amount, amt);
      else db.fine_charges.push({ id: (db._seq.fine_charges = (db._seq.fine_charges || 0) + 1), member_id: l.member_id, loan_id: l.id, charge_type: "Overdue", amount: amt, paid_amount: 0, description: "Overdue loan #" + l.id, created_at: new Date().toISOString() });
    }
    save(); return { data: null, error: null };
  }
  if (name === "restore_fix_sequences") { for (const t of Object.keys(T)) if (T[t].auto) db._seq[t] = Math.max(db._seq[t] || 0, ...db[t].map((r) => Number(r.id) || 0)); save(); return { data: null, error: null }; }
  return { data: null, error: { message: "Unknown function " + name } };
}

export function createMockClient() {
  load();
  return { isMock: true, from: (t) => new Query(null, t), rpc: (n, a) => Promise.resolve(rpc(n, a)), auth: makeAuth() };
}
