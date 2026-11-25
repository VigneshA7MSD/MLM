// Authentication: staff (Supabase Auth + profiles) and student/staff portal (member-linked accounts).
import { sb, q, rpc, explain } from "./supa.js";
import { S } from "./state.js";

const PORTAL_DOMAIN = "portal.school-library.app";
export function memberEmail(memberId) {
  const slug = String(memberId).trim().toLowerCase().replace(/[^a-z0-9._-]/g, (c) => "_" + c.charCodeAt(0).toString(16));
  return `${slug}@${PORTAL_DOMAIN}`;
}

export async function loadSettings() {
  try {
    const rows = await q(sb().from("settings").select("key,value"));
    S.settings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  } catch { /* anon sees only public keys; ignore failures */ }
}

export async function restore() {
  const { data } = await sb().auth.getSession();
  S.session = data.session; S.user = data.session?.user || null; S.profile = null; S.portal = null; S.mode = "public";
  if (!S.user) return;
  const prof = await sb().from("profiles").select("*").eq("id", S.user.id).maybeSingle();
  if (prof.data) { S.profile = prof.data; S.mode = prof.data.active ? "staff" : "pending"; return; }
  try { S.portal = await rpc("portal_me"); if (S.portal) S.mode = "student"; } catch { /* not a portal user */ }
}

export async function signInStaff(email, password) {
  const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(/invalid login/i.test(error.message) ? "Invalid email or password." : explain(error).message);
  await restore();
  if (S.mode === "pending") return "pending";
  if (S.mode !== "staff") { await signOut(); throw new Error("This account is not a librarian account. Use Student / Staff sign-in instead."); }
  sb().from("profiles").update({ last_login: new Date().toISOString() }).eq("id", S.user.id).then(() => {});
  return "staff";
}

export async function signUpStaff({ email, password, full_name, username }) {
  const { data, error } = await sb().auth.signUp({ email: email.trim(), password, options: { data: { kind: "staff", full_name, username } } });
  if (error) throw explain(error);
  if (!data.session) return "confirm-email";
  await restore();
  return S.mode; // staff (first admin) or pending
}

export async function signInPortal(memberId, password) {
  const { error } = await sb().auth.signInWithPassword({ email: memberEmail(memberId), password });
  if (error) throw new Error("Invalid member ID or password, or portal access is not active yet.");
  await restore();
  if (S.mode !== "student") { await signOut(); throw new Error("Portal access is not active for this ID. Ask the librarian for an activation code."); }
}

export async function activatePortal(memberId, code, password) {
  if (password.length < 8) throw new Error("Choose a password of at least 8 characters.");
  const email = memberEmail(memberId);
  let { data, error } = await sb().auth.signUp({ email, password, options: { data: { kind: "student" } } });
  if (error && /already/i.test(error.message)) {
    const r = await sb().auth.signInWithPassword({ email, password });
    if (r.error) throw new Error("This ID already has an account — sign in instead, or ask the librarian to reset it.");
    data = r.data; error = null;
  }
  if (error) throw explain(error);
  if (!data.session) throw new Error("Email confirmation is switched on in Supabase. Turn off Auth → Providers → Email → “Confirm email” so portal IDs can sign in.");
  try { await rpc("claim_portal_account", { p_member: memberId.trim(), p_code: code.trim() }); }
  catch (e) { await sb().auth.signOut(); throw e; }
  await restore();
  if (S.mode !== "student") throw new Error("Activation succeeded but the account could not be loaded. Try signing in.");
}

export async function signOut() { await sb().auth.signOut(); S.session = S.user = S.profile = S.portal = null; S.mode = "public"; }

export function logActivity(category, action, details = "") {
  if (S.mode !== "staff") return;
  sb().rpc("log_activity", { p_category: category, p_action: action, p_details: details }).then(() => {}, () => {});
}
