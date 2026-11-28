/* Backend connection, session, settings and shared domain logic (Supabase). */
import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_JS_CDN, LIBRARIES } from "./config.js";
import { todayISO, addDaysISO, daysBetween, isoDate } from "./ui.js";

export let sb = null;
const LIBRARY_KEY = "slm.library";
const RESERVED_SCHEMAS = new Set(["auth", "extensions", "information_schema", "pg_catalog", "storage"]);
function normalizeLibrary(library) {
  const schema = String(library.schema || "").trim();
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(schema) || RESERVED_SCHEMAS.has(schema)) {
    throw new Error(`Invalid library schema "${schema}". Use a non-reserved PostgreSQL schema name.`);
  }
  const name = String(library.name || "").trim();
  if (!name || name.length > 80) throw new Error("Library names must be between 1 and 80 characters.");
  return { name, schema };
}
const configuredLibraries = LIBRARIES.map(normalizeLibrary);
export let libraries = [...configuredLibraries];
if (!libraries.length || new Set(libraries.map((library) => library.schema)).size !== libraries.length) {
  throw new Error("Configure at least one library and use a unique schema for each.");
}
const savedSchema = (() => { try { return localStorage.getItem(LIBRARY_KEY); } catch { return null; } })();
const initialLibrary = libraries.find((library) => library.schema === savedSchema) || libraries[0];
export const state = { isDemo: false, session: null, profile: null, isMasterAdmin: false, settings: {}, schoolName: initialLibrary.name, library: initialLibrary };
let publicClient = null;

export const withTimeout = (promise, ms, msg) => Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
const loadScript = (src) => new Promise((res, rej) => { const t = document.createElement("script"); t.src = src; t.onload = res; t.onerror = () => rej(new Error("blocked")); document.head.appendChild(t); });
function createSupabaseClient(createClient, schema) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    db: { schema },
    auth: { storageKey: `slm-auth-${schema}`, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
}
function clientForSchema(schema) {
  if (schema === "public" && publicClient) return publicClient;
  return createSupabaseClient(window.supabase.createClient, schema);
}

export async function refreshLibraries() {
  if (!publicClient) throw new Error("Supabase is not connected.");
  const { data, error } = await publicClient.from("library_registry").select("name,schema_name").order("name");
  if (error) throw new Error(friendly(error));
  const bySchema = new Map(configuredLibraries.map((library) => [library.schema, library]));
  for (const row of data || []) bySchema.set(row.schema_name, normalizeLibrary({ name: row.name, schema: row.schema_name }));
  libraries = [...bySchema.values()];
  return libraries;
}

export async function initBackend() {
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    if (!window.supabase) {
      // jsDelivr first, then unpkg as a fallback; each attempt gives up after 8 seconds.
      for (const src of [SUPABASE_JS_CDN, SUPABASE_JS_CDN.replace("https://cdn.jsdelivr.net/npm/", "https://unpkg.com/")]) {
        try { await withTimeout(loadScript(src), 8000, "timeout"); if (window.supabase) break; } catch { /* try next */ }
      }
      if (!window.supabase) throw new Error("Could not load the Supabase library from the CDN. Check your internet connection or ad-blocker, then retry.");
    }
    publicClient = createSupabaseClient(window.supabase.createClient, "public");
    await refreshLibraries();
    state.library = libraries.find((library) => library.schema === savedSchema) || libraries[0];
    state.schoolName = state.library.name;
    sb = clientForSchema(state.library.schema);
    state.isDemo = false;
  } else {
    const { createMockClient } = await import("./supabase-mock.js");
    sb = createMockClient(); state.isDemo = true;
  }
  return sb;
}

export async function selectLibrary(schema) {
  const library = libraries.find((item) => item.schema === schema);
  if (!library) throw new Error("That library is not registered in Supabase.");
  if (state.library.schema === library.schema) return;
  state.library = library;
  try { localStorage.setItem(LIBRARY_KEY, library.schema); } catch { /* selection remains active until reload */ }
  if (!state.isDemo) sb = clientForSchema(library.schema);
  state.session = null;
  state.profile = null;
  state.isMasterAdmin = false;
  state.settings = {};
  state.schoolName = library.name;
  if (!state.isDemo) await loadSession();
}

/* ------------------------------ errors ------------------------------ */
export function friendly(error) {
  if (!error) return "";
  const m = error.message || String(error);
  if (error.code === "23505" || /duplicate key|unique constraint/i.test(m)) {
    if (/uq_loans_one_open/.test(m)) return "This book is already issued and has not been returned.";
    return "That code/number already exists. Each accession number, barcode and register number must be unique.";
  }
  if (error.code === "23503" || /foreign key/i.test(m)) return "This record is linked to other records (loans, readings…) and cannot be removed or referenced.";
  if (error.code === "42501" || /row-level security|permission denied/i.test(m)) return "You don't have permission for this action. Your account may be pending approval or not an Administrator.";
  if (/Failed to fetch|NetworkError|network/i.test(m)) return "Cannot reach the server. Check your internet connection.";
  if (/library_registry|register_library|rename_library|unregister_library/i.test(m) && /does not exist|schema cache|could not find/i.test(m)) return "The library registry is not installed. Run the updated supabase/schema.sql in the public schema and each library schema.";
  if (/relation .* does not exist|schema cache|Could not find the table/i.test(m)) return "Database tables are missing. Run supabase/schema.sql in the Supabase SQL Editor.";
  return m;
}
/** Unwrap a Supabase response or throw a friendly Error. */
export function must(res) { if (res.error) { const e = new Error(friendly(res.error)); e.raw = res.error; throw e; } return res; }

/* Escape user text for use inside PostgREST ilike / or() filters. */
export const safeLike = (s) => String(s).trim().replace(/[%,()*\\]/g, " ").replace(/\s+/g, " ");

/** Fetch every row of a query in 1000-row pages. make() must return a fresh builder. */
export async function fetchAll(make, page = 1000) {
  const out = [];
  for (let from = 0; ; from += page) {
    const { data } = must(await make().range(from, from + page - 1));
    out.push(...(data || [])); if (!data || data.length < page) break;
  }
  return out;
}
/** Load rows of `table` where `key` is in ids (chunked) → Map(key → row). */
export async function mapBy(table, key, ids, cols = "*") {
  const uniq = [...new Set(ids.filter((x) => x != null && x !== ""))]; const m = new Map();
  for (let i = 0; i < uniq.length; i += 150) {
    const { data } = must(await sb.from(table).select(cols).in(key, uniq.slice(i, i + 150)));
    (data || []).forEach((r) => m.set(r[key], r));
  }
  return m;
}
export const count = async (q) => (must(await q).count ?? 0);

/* ------------------------------- auth ------------------------------- */
export async function loadSession() {
  const { data } = await sb.auth.getSession(); state.session = data.session || null;
  if (state.session) {
    await loadProfile();
    state.isMasterAdmin = !!must(await sb.schema("public").rpc("is_master_admin"));
  } else { state.profile = null; state.isMasterAdmin = false; }
  return state.session;
}
export async function loadProfile() {
  const { data, error } = await sb.from("profiles").select("*").eq("id", state.session.user.id).maybeSingle();
  if (error) throw new Error(friendly(error));
  state.profile = data || null; return state.profile;
}
export const isAdmin = () => state.profile?.role === "Administrator" && state.profile?.active;
export const isActiveStaff = () => !!state.profile?.active;
export const username = () => state.profile?.username || state.profile?.email || "";
export async function signIn(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw new Error(error.message); }
export async function signUp(email, password, fullName) {
  const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: fullName } } }); if (error) throw new Error(error.message); return data;
}
export async function addLibraryStaff(email, fullName) {
  const { error } = await sb.rpc("provision_library_staff", { p_email: email, p_full_name: fullName });
  if (error) throw new Error(friendly(error));
}
export async function masterLibraryOverview() {
  const { data, error } = await sb.schema("public").rpc("master_library_overview");
  if (error) throw new Error(friendly(error));
  return data || [];
}
export async function setLibraryAdmin(schema, email, active) {
  const { error } = await sb.schema("public").rpc("master_set_library_admin", {
    p_schema_name: schema, p_email: email, p_active: active,
  });
  if (error) throw new Error(friendly(error));
}
export async function registerLibrary(name, schema) {
  if (!isAdmin()) throw new Error("Only an active Administrator can register a library.");
  const library = normalizeLibrary({ name, schema });
  if (libraries.some((item) => item.schema === library.schema)) throw new Error("That schema is already registered.");
  const { error } = await sb.rpc("register_library", { p_name: library.name, p_schema_name: library.schema });
  if (error) throw new Error(friendly(error));
  libraries = [...libraries, library];
  return library;
}
export const isBootstrapLibrary = (schema) => configuredLibraries.some((library) => library.schema === schema);
export const canUnregisterLibrary = (schema) => !isBootstrapLibrary(schema) && schema !== state.library.schema;
export async function renameLibrary(schema, name) {
  if (!isAdmin()) throw new Error("Only an active Administrator can rename a library.");
  if (!libraries.some((library) => library.schema === schema)) throw new Error("That library is not registered.");
  const library = normalizeLibrary({ name, schema });
  const { error } = await sb.rpc("rename_library", { p_name: library.name, p_schema_name: library.schema });
  if (error) throw new Error(friendly(error));
  libraries = libraries.map((item) => item.schema === library.schema ? library : item);
  return library;
}
export async function unregisterLibrary(schema) {
  if (!isAdmin()) throw new Error("Only an active Administrator can unregister a library.");
  if (isBootstrapLibrary(schema)) throw new Error("Bootstrap libraries cannot be unregistered here.");
  if (schema === state.library.schema) throw new Error("Switch to another library before unregistering this one.");
  if (!libraries.some((library) => library.schema === schema)) throw new Error("That library is not registered.");
  const { error } = await sb.rpc("unregister_library", { p_schema_name: schema });
  if (error) throw new Error(friendly(error));
  libraries = libraries.filter((library) => library.schema !== schema);
}
export async function signOut() { await sb.auth.signOut(); state.session = null; state.profile = null; state.isMasterAdmin = false; }

/* ----------------------------- settings ----------------------------- */
export async function loadSettings() {
  const { data } = must(await sb.from("settings").select("*")); state.settings = Object.fromEntries((data || []).map((r) => [r.key, r.value]));
  state.schoolName = state.settings.school_name || "School Library"; return state.settings;
}
export const S = (k, d = "") => (state.settings[k] !== undefined && state.settings[k] !== "" ? state.settings[k] : d);
export const SN = (k, d = 0) => { const n = Number(S(k, d)); return Number.isFinite(n) ? n : d; };
export async function saveSettings(obj) {
  const rows = Object.entries(obj).map(([key, value]) => ({ key, value: String(value ?? "") }));
  must(await sb.from("settings").upsert(rows, { onConflict: "key" })); Object.assign(state.settings, obj); state.schoolName = state.settings.school_name || state.schoolName;
}

/* --------------------------- activity log --------------------------- */
export async function log(category, action, details = "") {
  try { await sb.from("activity_log").insert({ username: username(), category, action, details, computer: "web" }); } catch { /* logging must never block work */ }
}

/* --------------------------- catalogue helpers --------------------------- */
export async function resolveBook(code) {
  code = String(code || "").trim(); if (!code) return null;
  let { data } = must(await sb.from("books").select("*").eq("accession_no", code).maybeSingle()); if (data) return data;
  ({ data } = must(await sb.from("books").select("*").eq("barcode", code).maybeSingle())); return data || null;
}
export async function activeLoanFor(accession) {
  const { data } = must(await sb.from("loans").select("*").eq("accession_no", accession).is("return_date", null).order("id", { ascending: false }).limit(1)); return data?.[0] || null;
}
export async function getMember(id) { const { data } = must(await sb.from("members").select("*").eq("member_id", String(id).trim()).maybeSingle()); return data; }

/* ------------------------------- fines ------------------------------- */
export async function syncFines(memberId) { if (!SN("student_daily_fine", 0) && !SN("staff_daily_fine", 0)) return; try { await sb.rpc("sync_overdue_charges", memberId ? { p_member: memberId } : {}); } catch { /* optional */ } }
export async function outstandingOverdue(memberId) {
  const { data } = must(await sb.from("fine_charges").select("amount,paid_amount").eq("member_id", memberId).eq("charge_type", "Overdue"));
  return (data || []).reduce((a, r) => a + Math.max(0, Number(r.amount) - Number(r.paid_amount)), 0);
}
export function fineForLoan(loan, member) {
  const end = loan.return_date || todayISO(); const days = Math.max(0, daysBetween(loan.due_date, end) - SN("fine_grace_days", 0));
  const rate = SN(member?.member_type === "Student" ? "student_daily_fine" : "staff_daily_fine", 0); return Math.round(days * rate * 100) / 100;
}

/* ---------------------------- circulation ---------------------------- */
export async function issueBook({ code, memberId, issue, due }) {
  const b = await resolveBook(code); if (!b) throw new Error(`Book code “${code}” was not found. Check the barcode/accession or add the book first.`);
  if (b.status !== "Present") throw new Error(`Book status is ${b.status}. Only books marked Present can be issued.`);
  const m = await getMember(memberId); if (!m) throw new Error(`Member ID “${memberId}” was not found.`);
  if (!m.active) throw new Error("This member is marked Inactive.");
  if (await activeLoanFor(b.accession_no)) throw new Error("This book is already issued and has not been returned.");
  if (!issue || !due) throw new Error("Issue date and due date are required."); if (due < issue) throw new Error("Due date cannot be earlier than the issue date.");
  if (m.member_type === "Student") {
    await syncFines(m.member_id); const owed = await outstandingOverdue(m.member_id);
    if (owed > 0.00001) throw new Error(`This student has an unpaid overdue fine of ${owed.toFixed(2)}. Collect the fine before issuing another book.`);
  }
  const { data } = must(await sb.from("loans").insert({ accession_no: b.accession_no, member_id: m.member_id, issue_date: issue, due_date: due, issued_by: username(), issued_at: new Date().toISOString() }).select());
  const loan = Array.isArray(data) ? data[0] : data;
  await log("Circulation", "Issued book", `Loan #${loan?.id}: ${b.accession_no} '${b.title}' to ${m.member_id} ${m.full_name}, due ${due}`);
  return { loan, book: b, member: m };
}
export async function returnBook({ code, date }) {
  const b = await resolveBook(code); if (!b) throw new Error(`Book code “${code}” was not found.`);
  const loan = await activeLoanFor(b.accession_no); if (!loan) throw new Error("This book does not have an active loan.");
  if (date < loan.issue_date) throw new Error("Return date cannot be earlier than the issue date.");
  must(await sb.from("loans").update({ return_date: date, returned_by: username(), returned_at: new Date().toISOString() }).eq("id", loan.id));
  await log("Circulation", "Returned book", `Loan #${loan.id}: ${b.accession_no} '${b.title}' from ${loan.member_id}, return date ${date}`);
  const m = await getMember(loan.member_id); await syncFines(loan.member_id);
  return { loan, book: b, member: m, fine: fineForLoan({ ...loan, return_date: date }, m) };
}
export async function markLostDamaged({ accession, status, memberId, amount, note }) {
  const b = await resolveBook(accession); if (!b) throw new Error("Book not found.");
  amount = Math.round(Number(amount || 0) * 100) / 100; if (amount < 0) throw new Error("Charge cannot be negative.");
  if (amount > 0 && !["Lost", "Damaged"].includes(status)) throw new Error("A charge can only be raised for Lost or Damaged books.");
  if (amount > 0 && !(await getMember(memberId))) throw new Error("Enter a valid Member ID for the charge.");
  const open = await activeLoanFor(b.accession_no);
  must(await sb.from("books").update({ status }).eq("accession_no", b.accession_no));
  if (status === "Lost" && open) must(await sb.from("loans").update({ return_date: todayISO(), returned_by: username(), returned_at: new Date().toISOString(), note: ("Lost " + (note || "")).trim() }).eq("id", open.id));
  if (amount > 0) must(await sb.from("fine_charges").insert({ member_id: memberId, charge_type: status === "Lost" ? "Lost book" : "Damaged book", amount, description: `${b.accession_no} — ${b.title}` + (note ? ` (${note})` : "") }));
  await log("Catalogue", "Book status changed", `${b.accession_no} '${b.title}' → ${status}`);
  return open;
}

/* ------------------------------ dashboard ------------------------------ */
export async function dashboardMetrics() {
  const [books, present, issued, overdue, members, missing] = await Promise.all([
    count(sb.from("books").select("accession_no", { count: "exact", head: true })),
    count(sb.from("books").select("accession_no", { count: "exact", head: true }).eq("status", "Present")),
    count(sb.from("loans").select("id", { count: "exact", head: true }).is("return_date", null)),
    count(sb.from("loans").select("id", { count: "exact", head: true }).is("return_date", null).lt("due_date", todayISO())),
    count(sb.from("members").select("member_id", { count: "exact", head: true }).eq("active", true)),
    count(sb.from("books").select("accession_no", { count: "exact", head: true }).eq("status", "Missing")),
  ]);
  // Copies that are on loan AND still marked Present (open loans are few, so this is cheap)
  const open = await fetchAll(() => sb.from("loans").select("accession_no").is("return_date", null).order("id"));
  const bm = open.length ? await mapBy("books", "accession_no", open.map((l) => l.accession_no), "accession_no,status") : new Map();
  const issuedPresent = open.filter((l) => bm.get(l.accession_no)?.status === "Present").length;
  return { books, available: Math.max(0, present - issuedPresent), issued, overdue, members, missing };
}
export async function overdueLoans(limit = 200) {
  const { data } = must(await sb.from("loans").select("*").is("return_date", null).lt("due_date", todayISO()).order("due_date").limit(limit));
  const [bm, mm] = await Promise.all([mapBy("books", "accession_no", data.map((l) => l.accession_no)), mapBy("members", "member_id", data.map((l) => l.member_id))]);
  return data.map((l) => { const m = mm.get(l.member_id), b = bm.get(l.accession_no); return { ...l, title: b?.title || "", name: m?.full_name || "", member_type: m?.member_type || "", days: daysBetween(l.due_date, todayISO()), fine: fineForLoan(l, m) }; });
}
export async function currentPeriod() {
  const now = new Date(); const wd = (now.getDay() + 6) % 7; if (wd > 5) return null;
  const { data } = must(await sb.from("class_timetable").select("*").eq("weekday", wd).order("period_no"));
  const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const cur = (data || []).find((p) => p.start_time && p.end_time && p.start_time <= hm && hm < p.end_time);
  const next = (data || []).find((p) => p.start_time && p.start_time > hm && !p.is_break);
  return { weekday: wd, rows: data || [], current: cur || null, next: next || null };
}

/* --------------------------- reading analytics --------------------------- */
export const READING_STATUSES = ["Completed", "In Progress", "Needs Support", "Absent"];
export function parsePages(text) {
  const t = String(text || ""); const nums = (t.match(/\d+/g) || []).map(Number);
  if (nums.length >= 2 && /\d+\s*[-–]+\s*\d+|\d+\s*to\s*\d+/.test(t)) return Math.max(0, nums[1] - nums[0] + 1); return nums[0] || 0;
}
export function periodRange(kind, fromISO, toISO) {
  const now = new Date(); const y = now.getFullYear(), m = now.getMonth(); const startMonth = SN("academic_year_start_month", 4) - 1;
  const d = (yy, mm, dd = 1) => isoDate(new Date(yy, mm, dd));
  switch (kind) {
    case "This month": return [d(y, m), d(y, m + 1)];
    case "Last month": return [d(y, m - 1), d(y, m)];
    case "Last 3 months": return [d(y, m - 2), d(y, m + 1)];
    case "Last 6 months": return [d(y, m - 5), d(y, m + 1)];
    case "Last 12 months": return [d(y, m - 11), d(y, m + 1)];
    case "Academic year": { const ys = m >= startMonth ? y : y - 1; return [d(ys, startMonth), d(ys + 1, startMonth)]; }
    case "Calendar year": return [d(y, 0), d(y + 1, 0)];
    case "Custom": return [fromISO, addDaysISO(1, toISO)];
    default: return [d(y, m - 2), d(y, m + 1)];
  }
}
export function monthKeys(start, end) {
  const out = []; let [y, m] = start.split("-").map(Number); const [ey, em] = end.split("-").map(Number);
  while (y < ey || (y === ey && m <= em)) { out.push(`${y}-${String(m).padStart(2, "0")}`); m++; if (m > 12) { m = 1; y++; } if (out.length > 60) break; }
  return out;
}
/** Distinct books each student has read in [start,end): returned loans + 'Completed' individual readings. */
export async function readsIn(start, end) {
  const members = await fetchAll(() => sb.from("members").select("*").order("member_id")); const mm = new Map(members.map((m) => [m.member_id, m]));
  const loans = await fetchAll(() => sb.from("loans").select("member_id,accession_no,return_date,note").not("return_date", "is", null).gte("return_date", start).lt("return_date", end).order("id"));
  const ind = await fetchAll(() => sb.from("individual_student_reading").select("member_id,book_accession_no,reading_date,reading_status,comprehension_score,pages_read,class_section").gte("reading_date", start).lt("reading_date", end).order("id"));
  const reads = [];
  loans.forEach((l) => { if (mm.get(l.member_id)?.member_type === "Student" && !String(l.note || "").startsWith("Lost")) reads.push({ member_id: l.member_id, book: l.accession_no, date: l.return_date }); });
  ind.forEach((r) => { if (r.reading_status === "Completed" && r.book_accession_no) reads.push({ member_id: r.member_id, book: r.book_accession_no, date: r.reading_date }); });
  return { reads, members, mm, ind };
}
export const awardFor = (n, g = SN("award_gold", 15), s = SN("award_silver", 10), b = SN("award_bronze", 5)) => (n >= g ? "Gold" : n >= s ? "Silver" : n >= b ? "Bronze" : "");
