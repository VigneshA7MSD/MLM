// Demo back-end: mimics the Supabase tables + RPCs entirely inside the browser (localStorage).
// Used automatically when js/config.js has no Supabase URL, so the app can be explored with sample data.
import { TABLES } from "./api.js";

const KEY = "slm_demo_v2";
let db = null;
let me = null; // current demo auth user {id,email}
const AUTH_KEY = "slm_demo_auth";

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const TODAY = () => iso(new Date());

// tiny deterministic PRNG so the sample data looks the same each reset
function rng(seed) { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }

function seed() {
  const r = rng(7);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const now = new Date();
  const d = {};
  for (const t of Object.keys(TABLES)) d[t] = [];
  d._seq = {};
  d.settings = Object.entries({
    school_name: "Greenfield Public School", school_logo: "", loan_days: "14", student_daily_fine: "2", staff_daily_fine: "0",
    fine_grace_days: "1", monthly_reading_target: "2", award_gold: "15", award_silver: "10", award_bronze: "5",
    academic_year_start_month: "4", idle_lock_minutes: "0", schema_version: "web-1.0",
  }).map(([key, value]) => ({ key, value }));

  const catalog = [
    ["Matilda", "Roald Dahl", "Fiction"], ["The BFG", "Roald Dahl", "Fiction"], ["Charlie and the Chocolate Factory", "Roald Dahl", "Fiction"],
    ["Harry Potter and the Philosopher's Stone", "J. K. Rowling", "Fantasy"], ["Harry Potter and the Chamber of Secrets", "J. K. Rowling", "Fantasy"],
    ["The Hobbit", "J. R. R. Tolkien", "Fantasy"], ["Wings of Fire", "A. P. J. Abdul Kalam", "Biography"], ["Malgudi Days", "R. K. Narayan", "Fiction"],
    ["Swami and Friends", "R. K. Narayan", "Fiction"], ["The Jungle Book", "Rudyard Kipling", "Classics"], ["Alice's Adventures in Wonderland", "Lewis Carroll", "Classics"],
    ["Treasure Island", "R. L. Stevenson", "Classics"], ["Panchatantra Tales", "Vishnu Sharma", "Folk Tales"], ["Tales of Tenali Raman", "Traditional", "Folk Tales"],
    ["A Brief History of Time for Kids", "Stephen Hawking", "Science"], ["The Story of the Earth", "Anita Ganeri", "Science"], ["Space: A Visual Encyclopedia", "DK", "Science"],
    ["Why Is the Sky Blue?", "Nandini Nayar", "Science"], ["Discovery of India", "Jawaharlal Nehru", "History"], ["The Story of India", "Michael Wood", "History"],
    ["Ponniyin Selvan (Abridged)", "Kalki", "History"], ["Diary of a Young Girl", "Anne Frank", "Biography"], ["I Am Malala", "Malala Yousafzai", "Biography"],
    ["The Wonderful Wizard of Oz", "L. Frank Baum", "Classics"], ["Little Women", "Louisa May Alcott", "Classics"], ["Heidi", "Johanna Spyri", "Classics"],
    ["Geronimo Stilton: Lost Treasure", "Geronimo Stilton", "Adventure"], ["Diary of a Wimpy Kid", "Jeff Kinney", "Humour"], ["Amar Chitra Katha: Ramayana", "Anant Pai", "Mythology"],
    ["Amar Chitra Katha: Mahabharata", "Anant Pai", "Mythology"], ["The Adventures of Tom Sawyer", "Mark Twain", "Classics"], ["Percy Jackson: The Lightning Thief", "Rick Riordan", "Fantasy"],
    ["Oxford Illustrated Dictionary", "Oxford", "Reference"], ["Atlas of the World", "National Geographic", "Reference"], ["Mathematics Is Fun", "Anita Gupta", "Mathematics"],
    ["The Man Who Counted", "Malba Tahan", "Mathematics"], ["Gulliver's Travels", "Jonathan Swift", "Classics"], ["Famous Five: Five on a Treasure Island", "Enid Blyton", "Adventure"],
    ["Secret Seven Adventure", "Enid Blyton", "Adventure"], ["The Magic Faraway Tree", "Enid Blyton", "Fantasy"], ["Chanda Mama Stories", "Various", "Folk Tales"],
    ["The Giving Tree", "Shel Silverstein", "Picture Books"], ["Where the Wild Things Are", "Maurice Sendak", "Picture Books"], ["Hindi Vyakaran", "Kamta Prasad Guru", "Language"],
    ["Environmental Studies Handbook", "NCERT", "Science"], ["My First Encyclopedia", "DK", "Reference"], ["Ruskin Bond: The Blue Umbrella", "Ruskin Bond", "Fiction"],
    ["Ruskin Bond: Rusty the Boy from the Hills", "Ruskin Bond", "Fiction"], ["Gitanjali (Selected)", "Rabindranath Tagore", "Poetry"], ["Poems for Children", "Various", "Poetry"],
    ["The Wind in the Willows", "Kenneth Grahame", "Classics"],
  ];
  let acc = 1000;
  for (const [title, author, category] of catalog) {
    const copies = r() < 0.35 ? 2 : 1;
    for (let c = 0; c < copies; c++) {
      acc++;
      d.books.push({
        accession_no: `A${acc}`, barcode: `890${acc}`, title, subtitle: "", author, publisher: pick(["Puffin", "Penguin India", "Scholastic", "Rupa", "Oxford", "NBT"]),
        publication_year: String(1990 + Math.floor(r() * 34)), isbn: `97881${String(Math.floor(r() * 1e8)).padStart(8, "0")}`, category, language: category === "Language" ? "Hindi" : "English",
        shelf_location: `${category.slice(0, 1)}-${1 + Math.floor(r() * 6)}`, price: 150 + Math.floor(r() * 450), currency_code: "INR", status: "Present",
        created_at: iso(addDays(now, -Math.floor(r() * 700))),
      });
    }
  }
  d.books[3].status = "Damaged"; d.books[11].status = "Missing"; d.books[20].status = "Lost";

  const first = ["Aarav", "Diya", "Ishaan", "Anaya", "Vihaan", "Saanvi", "Arjun", "Myra", "Kabir", "Kiara", "Reyansh", "Aditi", "Krish", "Navya", "Rohan", "Tara", "Dev", "Meera", "Yash", "Pooja", "Nikhil", "Riya", "Samar", "Ira"];
  const last = ["Sharma", "Verma", "Iyer", "Reddy", "Nair", "Singh", "Khan", "Patel", "Das", "Menon", "Gupta", "Joshi"];
  const classes = ["5A", "5B", "6A", "6B", "7A", "8A"];
  let sid = 0;
  for (const cls of classes) for (let i = 0; i < 9; i++) {
    sid++;
    d.members.push({ member_id: `S${String(sid).padStart(3, "0")}`, full_name: `${pick(first)} ${pick(last)}`, member_type: "Student", class_section: cls,
      phone: `98${String(Math.floor(r() * 1e8)).padStart(8, "0")}`, email: "", active: true, student_status: "Student", academic_year: "2026-27", created_at: iso(addDays(now, -300)) });
  }
  ["Mrs. Lakshmi Rao", "Mr. Anil Kumar", "Ms. Fatima Begum", "Mr. Suresh Pillai", "Mrs. Neha Kapoor"].forEach((n, i) => d.members.push({
    member_id: `T${String(i + 1).padStart(3, "0")}`, full_name: n, member_type: "Staff", class_section: "", phone: "", email: "", active: true, student_status: "Student", academic_year: "", created_at: iso(addDays(now, -500)) }));
  d.members[10].full_name = "Aarav Sharma"; // demo portal student (S011 linked below)

  // 12 months of loans
  let lid = 0;
  const copyBusy = new Set();
  const students = d.members.filter((m) => m.member_type === "Student");
  const present = d.books.filter((b) => b.status === "Present");
  for (let n = 0; n < 420; n++) {
    const m = r() < 0.92 ? pick(students) : pick(d.members);
    const b = pick(present);
    const ago = Math.floor(Math.pow(r(), 0.8) * 360) + 1;
    const issue = addDays(now, -ago);
    const due = addDays(issue, 14);
    let ret = null;
    const stillOut = ago < 40 && r() < 0.22 && !copyBusy.has(b.accession_no);
    if (!stillOut) { ret = addDays(issue, Math.floor(r() * 22) + 2); if (ret > now) ret = now; }
    else copyBusy.add(b.accession_no);
    d.loans.push({ id: ++lid, accession_no: b.accession_no, member_id: m.member_id, issue_date: iso(issue), due_date: iso(due), return_date: ret ? iso(ret) : null,
      note: "", issued_by: "librarian", returned_by: ret ? "librarian" : "", issued_at: issue.toISOString(), returned_at: ret ? ret.toISOString() : null });
  }
  d._seq.loans = lid;

  // individual reading + classroom sessions
  let rid = 0, cid = 0;
  const statuses = ["Completed", "Completed", "Completed", "In Progress", "Needs Support", "Absent"];
  const seen = new Set();
  for (let n = 0; n < 160; n++) {
    const m = pick(students); const ago = Math.floor(r() * 150); const dt = addDays(now, -ago);
    if (dt.getDay() === 0) continue;
    const per = 1 + Math.floor(r() * 7); const key = `${iso(dt)}|${per}|${m.member_id}`;
    if (seen.has(key)) continue; seen.add(key);
    const st = pick(statuses);
    d.individual_student_reading.push({ id: ++rid, reading_date: iso(dt), class_section: m.class_section, period_no: per, period_minutes: 40, start_time: "", end_time: "",
      teacher_name: "Mrs. Lakshmi Rao", member_id: m.member_id, book_accession_no: st === "Absent" ? null : pick(present).accession_no, activity: "Silent Reading",
      reading_status: st, pages_read: st === "Completed" ? String(20 + Math.floor(r() * 80)) : "", comprehension_score: st === "Completed" ? 2 + Math.floor(r() * 4) : null, notes: "", created_at: dt.toISOString() });
  }
  for (let n = 0; n < 45; n++) {
    const ago = Math.floor(r() * 120); const dt = addDays(now, -ago); if (dt.getDay() === 0) continue;
    const cls = pick(classes);
    d.classroom_reading_sessions.push({ id: ++cid, session_date: iso(dt), class_section: cls, period_no: 1 + Math.floor(r() * 7), period_minutes: 40, start_time: "", end_time: "",
      teacher_name: pick(["Mrs. Lakshmi Rao", "Mr. Anil Kumar", "Ms. Fatima Begum"]), book_accession_no: pick(present).accession_no, total_students: 9, students_present: 7 + Math.floor(r() * 3),
      activity: pick(["Silent Reading", "Read Aloud", "Story Telling"]), notes: "", created_at: dt.toISOString() });
  }
  d._seq.individual_student_reading = rid; d._seq.classroom_reading_sessions = cid;

  // timetable
  const times = [["08:30", "09:10"], ["09:10", "09:50"], ["09:50", "10:30"], ["10:30", "10:50"], ["10:50", "11:30"], ["11:30", "12:10"], ["12:10", "12:50"], ["13:30", "14:10"], ["14:10", "14:50"], ["14:50", "15:30"]];
  for (let w = 0; w < 6; w++) for (let p = 1; p <= 10; p++) d.class_timetable.push({ weekday: w, period_no: p,
    period_name: p === 4 ? "Break" : `Period ${p}`, start_time: times[p - 1][0], end_time: times[p - 1][1], is_break: p === 4, class_section: "" });

  // acquisitions, registers, magazines
  d.book_acquisitions.push(
    { id: 1, purchase_date: iso(addDays(now, -60)), supplier: "Scholars Book House", invoice_no: "SBH/2026/118", title: "Ruskin Bond: The Blue Umbrella", author: "Ruskin Bond", isbn: "", quantity: 4, unit_cost: 175, currency_code: "INR", notes: "", created_at: now.toISOString() },
    { id: 2, purchase_date: iso(addDays(now, -20)), supplier: "Crossword Bookstores", invoice_no: "CW-7734", title: "Percy Jackson: The Lightning Thief", author: "Rick Riordan", isbn: "", quantity: 3, unit_cost: 399, currency_code: "INR", notes: "Donated by PTA fund", created_at: now.toISOString() });
  d._seq.book_acquisitions = 2;
  d.non_accessioned_holdings.push(
    { id: 1, register_no: "NA-001", title: "NCERT English Reader Class 6 (Specimen)", holding_type: "Specimen Copy", author: "NCERT", publisher: "NCERT", publication_year: "2025", isbn: "", classification_no: "428", shelf_location: "Ref-1", quantity: 2, donor_supplier: "NCERT", received_date: iso(addDays(now, -90)), remarks: "", status: "Available", created_at: now.toISOString() },
    { id: 2, register_no: "NA-002", title: "Wonders of Nature", holding_type: "Gift Book", author: "Various", publisher: "", publication_year: "2019", isbn: "", classification_no: "500", shelf_location: "G-1", quantity: 1, donor_supplier: "Mr. R. Menon (parent)", received_date: iso(addDays(now, -30)), remarks: "Gift on Founders' Day", status: "Available", created_at: now.toISOString() },
    { id: 3, register_no: "NA-003", title: "Encyclopaedia Britannica 2020 (set)", holding_type: "Reference Book", author: "", publisher: "Britannica", publication_year: "2020", isbn: "", classification_no: "030", shelf_location: "Ref-2", quantity: 1, donor_supplier: "", received_date: "", remarks: "Not for issue", status: "Available", created_at: now.toISOString() });
  d._seq.non_accessioned_holdings = 3;
  d.magazine_subscriptions.push(
    { id: 1, serial_no: "MG-001", title: "Chandamama", publication_type: "Magazine", publisher: "Chandamama India", supplier: "City News Agency", frequency: "Monthly", custom_frequency: "", language: "English", subscription_no: "CM-55120", cost: 600, currency_code: "INR", start_date: iso(addDays(now, -300)), end_date: iso(addDays(now, 65)), renewal_due: iso(addDays(now, 20)), delivery_address: "School Library", contact_person: "Ramesh", phone: "", email: "", status: "Active", notes: "", created_at: now.toISOString() },
    { id: 2, serial_no: "MG-002", title: "The Hindu (Young World)", publication_type: "Newspaper", publisher: "Kasturi & Sons", supplier: "City News Agency", frequency: "Daily", custom_frequency: "", language: "English", subscription_no: "TH-9921", cost: 3600, currency_code: "INR", start_date: iso(addDays(now, -100)), end_date: iso(addDays(now, 265)), renewal_due: iso(addDays(now, 250)), delivery_address: "School Library", contact_person: "", phone: "", email: "", status: "Active", notes: "", created_at: now.toISOString() },
    { id: 3, serial_no: "MG-003", title: "Science Reporter", publication_type: "Magazine", publisher: "CSIR-NIScPR", supplier: "Direct", frequency: "Monthly", custom_frequency: "", language: "English", subscription_no: "SR-2026", cost: 360, currency_code: "INR", start_date: iso(addDays(now, -340)), end_date: iso(addDays(now, 25)), renewal_due: iso(addDays(now, -3)), delivery_address: "", contact_person: "", phone: "", email: "", status: "Active", notes: "Renewal overdue", created_at: now.toISOString() });
  d._seq.magazine_subscriptions = 3;
  d.magazine_receipts.push({ id: 1, subscription_id: 1, issue_serial: "Oct-2026", issue_date: "2026-10-01", received_date: "2026-10-04", quantity: 1, remarks: "", }, { id: 2, subscription_id: 1, issue_serial: "Nov-2026", issue_date: "2026-11-01", received_date: "2026-11-05", quantity: 1, remarks: "" });
  d._seq.magazine_receipts = 2;

  // fines / reservations
  d._seq.fine_charges = 0; d._seq.fine_payments = 0;
  d.book_reservations.push({ id: 1, member_id: "S011", accession_no: [...copyBusy][0] || "A1001", requested_at: now.toISOString(), status: "Pending", updated_at: now.toISOString() });
  d._seq.book_reservations = 1;

  // staff profiles & portal link
  d.profiles.push(
    { id: "demo-admin", username: "admin", full_name: "Demo Administrator", role: "Administrator", active: true, created_at: now.toISOString(), last_login: null },
    { id: "demo-lib", username: "librarian", full_name: "Demo Librarian", role: "Librarian", active: true, created_at: now.toISOString(), last_login: null });
  d.portal_accounts.push({ member_id: "S011", user_id: "demo-student", claim_code: null, active: true, created_at: now.toISOString(), last_login: null });
  d._auth = [
    { id: "demo-admin", email: "admin@demo.school", password: "admin123" },
    { id: "demo-lib", email: "librarian@demo.school", password: "lib123" },
    { id: "demo-student", email: "student@demo.school", password: "student123" },
  ];
  d.activity_log.push({ id: 1, logged_at: now.toISOString(), username: "admin", computer: "", category: "Settings", action: "Demo data created", details: "Sample records generated for trying the app." });
  d._seq.activity_log = 1;
  return d;
}

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* storage full or blocked */ } }, 250);
}
export async function init() {
  try { db = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { db = null; }
  if (!db) { db = seed(); persist(); }
  try { me = JSON.parse(sessionStorage.getItem(AUTH_KEY) || "null"); } catch { me = null; }
}
export function resetDemo() { db = seed(); persist(); }

// ---------------- table engine ----------------
const pkOf = (t) => TABLES[t];
const DEFAULTS = {
  books: () => ({ subtitle: "", author: "", publisher: "", publication_year: "", isbn: "", category: "", language: "English", shelf_location: "", price: 0, currency_code: "INR", status: "Present", created_at: TODAY() }),
  members: () => ({ class_section: "", phone: "", email: "", active: true, student_status: "Student", academic_year: "", created_at: TODAY() }),
  loans: () => ({ return_date: null, note: "", issued_by: "", returned_by: "", issued_at: null, returned_at: null }),
  fine_charges: () => ({ loan_id: null, paid_amount: 0, description: "", created_at: new Date().toISOString() }),
  fine_payments: () => ({ payment_date: TODAY(), payment_method: "Cash", receipt_note: "" }),
  stock_audits: () => ({ started_at: new Date().toISOString(), finished_at: null }),
  stock_audit_scans: () => ({ scanned_at: new Date().toISOString() }),
  classroom_reading_sessions: () => ({ period_minutes: 40, start_time: "", end_time: "", teacher_name: "", book_accession_no: null, total_students: 0, students_present: 0, activity: "Silent Reading", notes: "", created_at: new Date().toISOString() }),
  individual_student_reading: () => ({ period_minutes: 40, start_time: "", end_time: "", teacher_name: "", book_accession_no: null, activity: "Silent Reading", reading_status: "Completed", pages_read: "", comprehension_score: null, notes: "", created_at: new Date().toISOString() }),
  class_timetable: () => ({ period_name: "", start_time: "", end_time: "", is_break: false, class_section: "" }),
  activity_log: () => ({ logged_at: new Date().toISOString(), username: "", computer: "", category: "", details: "" }),
  book_acquisitions: () => ({ supplier: "", invoice_no: "", author: "", isbn: "", unit_cost: 0, currency_code: "INR", notes: "", created_at: new Date().toISOString() }),
  book_reservations: () => ({ requested_at: new Date().toISOString(), status: "Pending", updated_at: new Date().toISOString() }),
  non_accessioned_holdings: () => ({ author: "", publisher: "", publication_year: "", isbn: "", classification_no: "", shelf_location: "", quantity: 1, donor_supplier: "", received_date: "", remarks: "", status: "Available", created_at: new Date().toISOString() }),
  student_status_history: () => ({ academic_year: "", from_class: "", to_class: "", event_date: "", remarks: "", recorded_at: new Date().toISOString() }),
  magazine_subscriptions: () => ({ publication_type: "Magazine", publisher: "", supplier: "", custom_frequency: "", language: "", subscription_no: "", cost: 0, currency_code: "INR", start_date: "", end_date: "", renewal_due: "", delivery_address: "", contact_person: "", phone: "", email: "", status: "Active", notes: "", created_at: new Date().toISOString() }),
  magazine_receipts: () => ({ issue_date: "", received_date: "", quantity: 1, remarks: "" }),
  portal_accounts: () => ({ user_id: null, claim_code: null, active: true, created_at: new Date().toISOString(), last_login: null }),
};
const UNIQUE = {
  books: [["barcode"]], non_accessioned_holdings: [["register_no"]], magazine_subscriptions: [["serial_no"]],
  magazine_receipts: [["subscription_id", "issue_serial"]], individual_student_reading: [["reading_date", "period_no", "member_id"]],
  stock_audit_scans: [["audit_id", "accession_no"]], profiles: [["username"]],
};
const REQUIRED = {
  books: ["title"], members: ["full_name", "member_type"], loans: ["accession_no", "member_id", "issue_date", "due_date"],
  fine_charges: ["member_id", "charge_type", "amount"], non_accessioned_holdings: ["register_no", "title", "holding_type"],
  magazine_subscriptions: ["serial_no", "title", "frequency"], book_acquisitions: ["purchase_date", "title", "quantity"],
};
const dupErr = (msg) => Object.assign(new Error(msg), { code: "23505" });

function matches(row, q) {
  for (const [k, v] of Object.entries(q.eq || {})) if ((row[k] ?? null) !== v) return false;
  for (const [k, v] of Object.entries(q.neq || {})) if (row[k] === v) return false;
  for (const [k, v] of Object.entries(q.in || {})) if (!v.includes(row[k])) return false;
  for (const [k, v] of Object.entries(q.gte || {})) if (!(row[k] != null && row[k] >= v)) return false;
  for (const [k, v] of Object.entries(q.gt || {})) if (!(row[k] != null && row[k] > v)) return false;
  for (const [k, v] of Object.entries(q.lte || {})) if (!(row[k] != null && row[k] <= v)) return false;
  for (const [k, v] of Object.entries(q.lt || {})) if (!(row[k] != null && row[k] < v)) return false;
  for (const k of q.isnull || []) if (row[k] != null) return false;
  for (const k of q.notnull || []) if (row[k] == null) return false;
  return true;
}
const clone = (x) => JSON.parse(JSON.stringify(x));

export async function select(table, q = {}) {
  let rows = db[table].filter((r) => matches(r, q));
  const pk = pkOf(table);
  const order = q.order || [[Array.isArray(pk) ? pk[0] : pk, true]];
  rows = rows.slice().sort((a, b) => {
    for (const [c, asc] of order) {
      const x = a[c], y = b[c];
      if (x === y) continue;
      const cmp = x == null ? -1 : y == null ? 1 : x < y ? -1 : 1;
      return asc === false ? -cmp : cmp;
    }
    return 0;
  });
  if (q.limit) rows = rows.slice(0, q.limit);
  return clone(rows);
}

function validate(table, row, isNew, ignoreIdx = -1) {
  for (const f of REQUIRED[table] || []) if (row[f] === undefined || row[f] === null || row[f] === "") throw Object.assign(new Error(`${f} is required`), { code: "23502" });
  if (table === "books" && !["Present", "Missing", "Lost", "Damaged"].includes(row.status)) throw Object.assign(new Error("check constraint: status"), { code: "23514" });
  if (table === "fine_charges" && Number(row.amount) < 0) throw Object.assign(new Error("check constraint: amount"), { code: "23514" });
  const pk = pkOf(table);
  const keys = Array.isArray(pk) ? pk : [pk];
  const others = db[table].filter((_, i) => i !== ignoreIdx);
  if (isNew && others.some((r) => keys.every((k) => r[k] === row[k]))) throw dupErr(`duplicate key value violates unique constraint "${table}_pkey"`);
  for (const cols of UNIQUE[table] || []) {
    if (cols.length === 1 && (row[cols[0]] === null || row[cols[0]] === "")) continue;
    if (others.some((r) => cols.every((k) => r[k] === row[k]))) throw dupErr(`duplicate key value violates unique constraint on ${cols.join(",")}`);
  }
  if (table === "loans" && row.return_date == null && others.some((r) => r.accession_no === row.accession_no && r.return_date == null)) throw dupErr("duplicate key value violates unique constraint uq_loans_open_copy");
  if (table === "book_reservations" && ["Pending", "Ready"].includes(row.status) && others.some((r) => r.member_id === row.member_id && r.accession_no === row.accession_no && ["Pending", "Ready"].includes(r.status))) throw dupErr("duplicate key uq_reservation_live");
  if (table === "fine_charges" && row.charge_type === "Overdue" && row.loan_id != null && others.some((r) => r.loan_id === row.loan_id && r.charge_type === "Overdue")) throw dupErr("duplicate overdue charge");
  const fk = (col, tbl, key) => { if (row[col] != null && !db[tbl].some((r) => r[key] === row[col])) throw Object.assign(new Error(`violates foreign key constraint on ${col}`), { code: "23503" }); };
  if (["loans", "book_reservations"].includes(table)) { fk("accession_no", "books", "accession_no"); fk("member_id", "members", "member_id"); }
  if (["fine_charges", "individual_student_reading", "student_status_history"].includes(table)) fk("member_id", "members", "member_id");
}
function nextId(table) { db._seq[table] = (db._seq[table] || 0) + 1; return db._seq[table]; }

function prepare(table, row) {
  const pk = pkOf(table);
  const out = { ...(DEFAULTS[table] ? DEFAULTS[table]() : {}), ...row };
  if (pk === "id" && out.id == null) out.id = nextId(table);
  else if (pk === "id" && out.id > (db._seq[table] || 0)) db._seq[table] = out.id;
  return out;
}

export async function insert(table, rows) {
  const staged = [];
  const saved = db[table].slice();
  try {
    for (const r of rows) { const row = prepare(table, r); validate(table, row, true); db[table].push(row); staged.push(row); }
  } catch (e) { db[table] = saved; throw e; }
  persist();
  return clone(staged);
}
export async function upsert(table, rows) {
  const pk = pkOf(table); const keys = Array.isArray(pk) ? pk : [pk]; const out = [];
  for (const r of rows) {
    const idx = db[table].findIndex((x) => keys.every((k) => x[k] === r[k]));
    if (idx >= 0) { const row = { ...db[table][idx], ...r }; validate(table, row, false, idx); db[table][idx] = row; out.push(row); }
    else out.push(...(await insert(table, [r])));
  }
  persist();
  return clone(out);
}
export async function update(table, patch, q) {
  const out = [];
  db[table].forEach((row, i) => {
    if (!matches(row, q)) return;
    const next = { ...row, ...patch };
    validate(table, next, false, i);
    db[table][i] = next; out.push(next);
  });
  // cascade key rename is not needed in demo; ids are immutable in the UI
  persist();
  return clone(out);
}
export async function remove(table, q) {
  const keep = [], gone = [];
  for (const row of db[table]) (matches(row, q) ? gone : keep).push(row);
  for (const g of gone) {
    if (table === "books" && (db.loans.some((l) => l.accession_no === g.accession_no) || db.book_reservations.some((l) => l.accession_no === g.accession_no))) throw Object.assign(new Error("foreign key"), { code: "23503" });
    if (table === "members" && (db.loans.some((l) => l.member_id === g.member_id) || db.individual_student_reading.some((l) => l.member_id === g.member_id) || db.fine_charges.some((l) => l.member_id === g.member_id))) throw Object.assign(new Error("foreign key"), { code: "23503" });
  }
  db[table] = keep;
  if (table === "magazine_subscriptions") db.magazine_receipts = db.magazine_receipts.filter((r) => !gone.some((g) => g.id === r.subscription_id));
  if (table === "fine_charges") db.fine_payments = db.fine_payments.filter((p) => !gone.some((g) => g.id === p.charge_id));
  if (table === "stock_audits") db.stock_audit_scans = db.stock_audit_scans.filter((p) => !gone.some((g) => g.id === p.audit_id));
  if (table === "members") db.portal_accounts = db.portal_accounts.filter((p) => !gone.some((g) => g.member_id === p.member_id));
  persist();
}

// ---------------- auth ----------------
export function authUser() { return me; }
export async function signIn(email, password) {
  const u = db._auth.find((a) => a.email.toLowerCase() === String(email).trim().toLowerCase() && a.password === password);
  if (!u) throw new Error("Invalid login credentials");
  me = { id: u.id, email: u.email };
  sessionStorage.setItem(AUTH_KEY, JSON.stringify(me));
  return me;
}
export async function signUp(email, password) {
  if (db._auth.some((a) => a.email.toLowerCase() === email.toLowerCase())) throw new Error("User already registered");
  if (password.length < 6) throw new Error("Password should be at least 6 characters.");
  const u = { id: "u-" + Math.random().toString(36).slice(2, 10), email, password };
  db._auth.push(u); persist();
  me = { id: u.id, email }; sessionStorage.setItem(AUTH_KEY, JSON.stringify(me));
  return { id: u.id, email, needsConfirm: false };
}
export async function signOut() { me = null; sessionStorage.removeItem(AUTH_KEY); }
export async function changePassword(pw) { const u = db._auth.find((a) => a.id === me?.id); if (u) { u.password = pw; persist(); } }

// ---------------- RPCs (mirror supabase/schema.sql) ----------------
const isStaff = () => !!db.profiles.find((p) => p.id === me?.id && p.active);
const isAdmin = () => !!db.profiles.find((p) => p.id === me?.id && p.active && p.role === "Administrator");
const setting = (k, d = "") => (db.settings.find((s) => s.key === k) || { value: d }).value;
const isAvailable = (b) => b.status === "Present" && !db.loans.some((l) => l.accession_no === b.accession_no && l.return_date == null);
const need = (ok, msg) => { if (!ok) throw new Error(msg); };

export async function rpc(name, a = {}) {
  switch (name) {
    case "public_info":
      return { school_name: setting("school_name", "School Library"), school_logo: setting("school_logo"), needs_setup: db.profiles.length === 0 };
    case "public_catalogue": {
      const q = (a.q || "").toLowerCase();
      return clone(db.books.filter((b) => !q || [b.title, b.author, b.isbn, b.accession_no, b.category].some((x) => String(x || "").toLowerCase().includes(q)))
        .sort((x, y) => x.title.localeCompare(y.title)).slice(0, 150)
        .map((b) => ({ accession_no: b.accession_no, title: b.title, author: b.author, category: b.category, shelf_location: b.shelf_location, language: b.language,
          publication_year: b.publication_year, status: b.status, available: isAvailable(b) })));
    }
    case "bootstrap_first_admin":
      need(me, "Sign in first."); need(!db.profiles.length, "Setup is already complete. Ask an administrator to add you.");
      db.profiles.push({ id: me.id, username: a.p_username, full_name: a.p_full_name, role: "Administrator", active: true, created_at: new Date().toISOString(), last_login: null }); persist(); return null;
    case "admin_add_staff": {
      need(isAdmin(), "Only administrators can add staff.");
      const u = db._auth.find((x) => x.email.toLowerCase() === a.p_email.trim().toLowerCase());
      need(u, "No user with that email. Create the user first (demo: sign up on the login page).");
      const ex = db.profiles.find((p) => p.id === u.id);
      if (ex) Object.assign(ex, { username: a.p_username, full_name: a.p_full_name, role: a.p_role, active: true });
      else db.profiles.push({ id: u.id, username: a.p_username, full_name: a.p_full_name, role: a.p_role, active: true, created_at: new Date().toISOString(), last_login: null });
      persist(); return null;
    }
    case "fix_sequences": return null;
    case "touch_login": { const p = db.profiles.find((x) => x.id === me?.id); if (p) p.last_login = new Date().toISOString(); persist(); return null; }
    case "collect_fine": {
      need(isStaff(), "Not allowed.");
      const c = db.fine_charges.find((x) => x.id === Number(a.p_charge)); need(c, "Charge not found.");
      const amt = Number(a.p_amount); need(amt > 0, "Enter an amount greater than zero.");
      const bal = Math.round((c.amount - c.paid_amount) * 100) / 100;
      need(amt <= bal + 0.00001, `Collection exceeds the outstanding balance (${bal.toFixed(2)}).`);
      db.fine_payments.push({ id: nextId("fine_payments"), charge_id: c.id, amount: amt, payment_date: TODAY(), payment_method: a.p_method || "Cash", receipt_note: a.p_note || "" });
      c.paid_amount = Math.round((c.paid_amount + amt) * 100) / 100; persist(); return null;
    }
    case "sync_overdue_charges": {
      need(isStaff(), "Not allowed.");
      const grace = parseInt(setting("fine_grace_days", "0"), 10) || 0;
      const sr = parseFloat(setting("student_daily_fine", "0")) || 0, tr = parseFloat(setting("staff_daily_fine", "0")) || 0;
      for (const l of db.loans) {
        if (a.p_member && l.member_id !== a.p_member) continue;
        const m = db.members.find((x) => x.member_id === l.member_id); if (!m) continue;
        const end = l.return_date || TODAY();
        const days = Math.max(0, Math.round((Date.parse(end) - Date.parse(l.due_date)) / 864e5) - grace);
        const amt = Math.round(days * (m.member_type === "Student" ? sr : tr) * 100) / 100;
        const ch = db.fine_charges.find((f) => f.loan_id === l.id && f.charge_type === "Overdue");
        if (ch) ch.amount = Math.max(amt, ch.paid_amount);
        else if (amt > 0) db.fine_charges.push({ id: nextId("fine_charges"), member_id: l.member_id, loan_id: l.id, charge_type: "Overdue", amount: amt, paid_amount: 0, description: `Overdue loan #${l.id}`, created_at: new Date().toISOString() });
      }
      persist(); return null;
    }
    case "portal_make_code": {
      need(isStaff(), "Not allowed."); need(db.members.some((m) => m.member_id === a.p_member), "Member not found.");
      const code = Math.random().toString(16).slice(2, 12).toUpperCase().padEnd(10, "0");
      const ex = db.portal_accounts.find((p) => p.member_id === a.p_member);
      if (ex) Object.assign(ex, { claim_code: code, user_id: null, active: true });
      else db.portal_accounts.push({ member_id: a.p_member, user_id: null, claim_code: code, active: true, created_at: new Date().toISOString(), last_login: null });
      persist(); return code;
    }
    case "portal_claim": {
      need(me, "Sign in first.");
      const p = db.portal_accounts.find((x) => x.member_id.toLowerCase() === String(a.p_member).trim().toLowerCase() && x.claim_code && x.claim_code === String(a.p_code).trim().toUpperCase() && x.active);
      need(p, "That member ID / code combination is not valid.");
      p.user_id = me.id; p.claim_code = null; persist(); return null;
    }
    case "portal_overview": {
      const p = db.portal_accounts.find((x) => x.user_id === me?.id && x.active); if (!p) return null;
      const m = db.members.find((x) => x.member_id === p.member_id && x.active); const { phone, email, ...safe } = m || {};
      const title = (acc) => db.books.find((b) => b.accession_no === acc) || {};
      return clone({
        member: m ? safe : null,
        fines: db.fine_charges.filter((f) => f.member_id === p.member_id).reduce((s, f) => s + f.amount - f.paid_amount, 0),
        loans: db.loans.filter((l) => l.member_id === p.member_id).sort((x, y) => y.id - x.id).slice(0, 30).map((l) => ({ id: l.id, title: title(l.accession_no).title, author: title(l.accession_no).author, issue_date: l.issue_date, due_date: l.due_date, return_date: l.return_date, accession_no: l.accession_no })),
        reservations: db.book_reservations.filter((r) => r.member_id === p.member_id && ["Pending", "Ready"].includes(r.status)).sort((x, y) => y.id - x.id).map((r) => ({ id: r.id, title: title(r.accession_no).title, status: r.status, requested_at: r.requested_at, accession_no: r.accession_no })),
      });
    }
    case "portal_reserve": {
      const p = db.portal_accounts.find((x) => x.user_id === me?.id && x.active); need(p, "Portal access is not enabled for this account.");
      const b = db.books.find((x) => x.accession_no === a.p_acc);
      need(b && b.status === "Present", "This book is not eligible for reservation.");
      need(db.loans.some((l) => l.accession_no === a.p_acc && l.return_date == null), "This book is currently available; please ask the librarian to borrow it.");
      need(!db.book_reservations.some((r) => r.member_id === p.member_id && r.accession_no === a.p_acc && ["Pending", "Ready"].includes(r.status)), "You already have an active reservation for this book.");
      db.book_reservations.push({ id: nextId("book_reservations"), member_id: p.member_id, accession_no: a.p_acc, requested_at: new Date().toISOString(), status: "Pending", updated_at: new Date().toISOString() });
      persist(); return null;
    }
    case "portal_cancel": {
      const p = db.portal_accounts.find((x) => x.user_id === me?.id && x.active);
      const r = db.book_reservations.find((x) => x.id === Number(a.p_id) && x.member_id === p?.member_id && ["Pending", "Ready"].includes(x.status));
      if (r) { r.status = "Cancelled"; r.updated_at = new Date().toISOString(); persist(); } return null;
    }
    default: throw new Error(`Unknown function ${name}`);
  }
}
