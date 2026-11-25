// Supabase client + thin helpers so pages never deal with {data,error} plumbing.
import cfg from "./config.js";
import { store } from "./util.js";

let client = null;
export function getConnection() {
  const saved = (() => { try { return JSON.parse(store.get("slm.supabase", "null")); } catch { return null; } })();
  const url = (cfg.SUPABASE_URL || saved?.url || "").trim();
  const key = (cfg.SUPABASE_ANON_KEY || saved?.key || "").trim();
  return url && key ? { url, key } : null;
}
export function saveConnection(url, key) { store.set("slm.supabase", JSON.stringify({ url: url.trim(), key: key.trim() })); }
export function forgetConnection() { store.del("slm.supabase"); }
export function connect() {
  const c = getConnection(); if (!c) return null;
  if (!window.supabase?.createClient) throw new Error("The Supabase library failed to load. Check your internet connection and reload.");
  client = window.supabase.createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  return client;
}
export const sb = () => client;

const FRIENDLY = {
  "23505": "That value already exists (duplicate accession number, barcode, register number or ID).",
  "23503": "This record is linked to other records and cannot be changed or removed that way.",
  "23514": "One of the values is outside the allowed range.",
  "42501": "You do not have permission to do that. Ask an Administrator.",
  PGRST301: "Your session has expired. Please sign in again.",
};
export function explain(error) {
  if (!error) return null;
  let msg = FRIENDLY[error.code] || error.message || "Request failed.";
  if (error.code === "23505" && /idx_loans_one_active/.test(error.message || "")) msg = "This book is already issued and has not been returned.";
  if (error.code === "23505" && /individual_student_reading_reading_date/.test(error.message || "")) msg = "A reading record already exists for this student on that date and period.";
  if (/JWT expired|Invalid Refresh Token/i.test(msg)) msg = FRIENDLY.PGRST301;
  if (/Failed to fetch|NetworkError/i.test(msg)) msg = "Cannot reach Supabase. Check your internet connection.";
  const e = new Error(msg); e.code = error.code; e.raw = error; return e;
}
/** await q(sb().from('books').select()) → data, throws a friendly Error */
export async function q(promise) {
  const { data, error, count } = await promise;
  if (error) throw explain(error);
  q.count = count; return data;
}
export const rpc = (fn, args = {}) => q(client.rpc(fn, args));
/** Fetch every row of a query in pages of 1000 (PostgREST caps responses). */
export async function fetchAll(build) {
  const out = []; const size = 1000;
  for (let from = 0; ; from += size) {
    const rows = await q(build().range(from, from + size - 1));
    out.push(...rows); if (rows.length < size) break;
  }
  return out;
}
export const safeSearch = (s) => String(s || "").replace(/[%,()*\\]/g, " ").trim();
