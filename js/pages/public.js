// Public-facing screens: first-run setup, open catalogue, sign-in / activation, student portal.
import { $, $$, esc, debounce, dmy, money } from "../util.js";
import { icon } from "../icons.js";
import { S, school } from "../state.js";
import { sb, q, rpc, saveConnection, forgetConnection, safeSearch } from "../supa.js";
import { signInStaff, signUpStaff, signInPortal, activatePortal, signOut } from "../auth.js";
import { toast, ok, fail, badge, withBusy } from "../ui.js";

function themeToggle() {
  const t = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = t; try { localStorage.setItem("slm.theme", t); } catch { /* ignore */ }
  const b = $("#pubTheme"); if (b) b.innerHTML = icon(t === "light" ? "moon" : "sun");
}

function shell(inner, active) {
  const light = document.documentElement.dataset.theme === "light";
  const logo = S.settings.school_logo_url;
  return `<div class="aurora" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <header class="public-top glass">
    <a class="row" href="#/catalogue" style="gap:12px;color:inherit;text-decoration:none"><span class="brand-mark" style="width:40px;height:40px">${logo ? `<img alt="" src="${esc(logo)}">` : icon("library")}</span>
      <span class="brand-text"><b>${esc(school())}</b><small>Open library portal</small></span></a>
    <span class="nav-spacer" style="flex:1"></span>
    <a class="btn sm ${active === "catalogue" ? "primary" : "ghost"}" href="#/catalogue">${icon("search")}<span class="hide-sm">Catalogue</span></a>
    ${S.mode === "student" ? `<a class="btn sm ${active === "me" ? "primary" : "ghost"}" href="#/me">${icon("user")}<span class="hide-sm">My library</span></a><button class="btn sm ghost" id="pubOut">${icon("logout")}<span class="hide-sm">Sign out</span></button>`
      : `<a class="btn sm ${active === "login" ? "primary" : ""}" href="#/login">${icon("login")}<span class="hide-sm">Sign in</span></a>`}
    <button class="icon-btn" id="pubTheme" aria-label="Toggle theme">${icon(light ? "moon" : "sun")}</button>
  </header>
  <div class="public-wrap">${inner}</div>
  <style>@media(max-width:560px){.hide-sm{display:none}.public-top .brand-text small{display:none}}</style>`;
}
function wireShell(root, ctx) {
  $("#pubTheme", root).onclick = themeToggle;
  const out = $("#pubOut", root); if (out) out.onclick = async () => { await signOut(); ctx.reroute(); location.hash = "#/catalogue"; };
}

/* ---------- first-run connection screen ---------- */
export function renderSetup(app) {
  app.innerHTML = `<div class="aurora" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="auth-card glass" style="width:min(560px,100%)">
    <div class="brand"><div class="brand-mark">${icon("database")}</div><div class="brand-text"><b>Connect to Supabase</b><small>One-time setup for this browser</small></div></div>
    <p class="muted" style="margin:6px 0 18px">Create a free project at supabase.com, run <code>supabase/schema.sql</code> in the SQL Editor, then paste the <b>Project URL</b> and <b>anon public key</b> from <i>Project Settings → API</i>. You can also hard-code them in <code>js/config.js</code>.</p>
    <form id="setupForm" class="form cols-1">
      <div class="field"><label for="u">Project URL</label><input class="input" id="u" required placeholder="https://xxxxxxxx.supabase.co" inputmode="url" autocomplete="off"></div>
      <div class="field"><label for="k">Anon public key</label><textarea class="input" id="k" required rows="3" placeholder="eyJhbGciOi…" style="font-family:var(--mono);font-size:12px"></textarea></div>
      <button class="btn primary block" type="submit">${icon("ok")}Save &amp; continue</button>
    </form>
    <p class="hint" style="margin-top:14px">Never paste the <b>service_role</b> key here. The anon key is safe in a browser because data is protected by Row Level Security.</p>
  </div>`;
  $("#setupForm").onsubmit = (e) => {
    e.preventDefault();
    const url = $("#u").value.trim(), key = $("#k").value.trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(url) && !/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(url)) return toast("err", "Check the URL", "It should look like https://abcd1234.supabase.co");
    if (/service_role/i.test(atobSafe(key.split(".")[1] || ""))) return toast("err", "Wrong key", "That is the service_role key. Use the anon public key.");
    saveConnection(url, key.replace(/\s+/g, "")); location.reload();
  };
}
function atobSafe(s) { try { return atob(s.replace(/-/g, "+").replace(/_/g, "/")); } catch { return ""; } }

export function renderPending(app, done) {
  app.innerHTML = `<div class="aurora" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="auth-card glass" style="text-align:center"><div class="brand-mark" style="margin:0 auto 14px;width:56px;height:56px">${icon("clock")}</div>
    <h2>Waiting for approval</h2><p class="muted" style="margin:10px 0 20px">Your librarian account <b>${esc(S.profile?.username)}</b> has been created. An Administrator must activate it before you can sign in.</p>
    <div class="row" style="justify-content:center"><button class="btn" id="chk">${icon("refresh")}Check again</button><button class="btn ghost" id="out">${icon("logout")}Sign out</button></div></div>`;
  $("#chk").onclick = async () => { const { restore } = await import("../auth.js"); await restore(); done(); };
  $("#out").onclick = async () => { await signOut(); location.hash = "#/login"; done(); };
}

/* ---------- open catalogue ---------- */
const catalogue = {
  id: "catalogue", title: "Open Catalogue",
  async render(root, ctx) {
    root.innerHTML = shell(`
      <section class="hero"><h1>Find your next read</h1><p>Search the school library by title, author, ISBN or accession number. No account needed — sign in only to reserve books or see your own loans.</p></section>
      <div class="glass card" style="max-width:760px;margin:0 auto 22px"><div class="search-box rel" style="width:100%">${icon("search")}<input id="cq" type="search" placeholder="Search title, author, ISBN, accession…" autofocus autocomplete="off"></div>
        <div class="row" style="margin-top:12px"><label class="check"><input type="checkbox" id="onlyAvail"> Available now only</label><span class="muted" id="cinfo" style="margin-left:auto"></span></div></div>
      <div id="clist" class="book-grid"></div>`, "catalogue");
    wireShell(root, ctx);
    const list = $("#clist", root), info = $("#cinfo", root);
    const load = async () => {
      const t = safeSearch($("#cq", root).value); const only = $("#onlyAvail", root).checked;
      let qy = sb().from("public_catalogue").select("*").order("title").limit(120);
      if (t) qy = qy.or(`title.ilike.%${t}%,author.ilike.%${t}%,isbn.ilike.%${t}%,accession_no.ilike.%${t}%,category.ilike.%${t}%`);
      if (only) qy = qy.eq("available", true);
      try {
        const rows = await q(qy);
        info.textContent = rows.length === 120 ? "Showing first 120 matches" : `${rows.length} result${rows.length === 1 ? "" : "s"}`;
        list.innerHTML = rows.map((b) => {
          const st = b.available ? badge("Available") : b.status === "Present" ? badge("On loan") : badge(b.status);
          const act = !b.available && b.status === "Present" && S.mode === "student" ? `<button class="btn sm" data-res="${esc(b.accession_no)}">${icon("bookmark")}Reserve</button>` : "";
          return `<article class="book-card glass"><div class="row" style="gap:14px;align-items:flex-start"><div class="book-spine"></div><div style="min-width:0"><h4>${esc(b.title)}</h4><div class="muted">${esc(b.author) || "Unknown author"}</div></div></div>
            <div class="row" style="gap:6px">${st}${b.category ? `<span class="badge b-mute">${esc(b.category)}</span>` : ""}</div>
            <div class="muted" style="font-size:12.5px">${b.shelf_location ? `Shelf ${esc(b.shelf_location)} · ` : ""}Acc. ${esc(b.accession_no)}</div>${act}</article>`;
        }).join("") || `<div class="empty glass card" style="grid-column:1/-1">${icon("search")}<div>No matching books found.</div></div>`;
      } catch (e) { list.innerHTML = `<div class="notice bad" style="grid-column:1/-1">${esc(e.message)}</div>`; }
    };
    $("#cq", root).addEventListener("input", debounce(load, 300)); $("#onlyAvail", root).addEventListener("change", load);
    list.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-res]"); if (!b) return;
      try { await withBusy(b, () => rpc("portal_reserve", { p_acc: b.dataset.res })); ok("Reservation requested", "The library will update its status."); } catch (er) { fail(er, "Could not reserve"); }
    });
    load();
  },
};

/* ---------- sign-in / activation ---------- */
const login = {
  id: "login", title: "Sign in",
  async render(root, ctx) {
    const tabsDef = [["staff", "Librarian"], ["student", "Student / Staff"], ["activate", "Activate"], ["new", "New librarian"]];
    let tab = S.mode === "student" ? "student" : "staff";
    const draw = () => {
      const forms = {
        staff: `<form data-f="staff" class="form cols-1"><div class="field"><label>Email</label><input class="input" name="email" type="email" required autocomplete="username"></div>
          <div class="field"><label>Password</label><input class="input" name="password" type="password" required autocomplete="current-password"></div>
          <button class="btn primary block">${icon("login")}Sign in</button></form>`,
        student: `<form data-f="student" class="form cols-1"><div class="field"><label>Student / staff ID</label><input class="input" name="id" required autocomplete="username"></div>
          <div class="field"><label>Password</label><input class="input" name="password" type="password" required autocomplete="current-password"></div>
          <button class="btn primary block">${icon("login")}Sign in</button><p class="hint">First time? Use <b>Activate</b> with the code from your librarian.</p></form>`,
        activate: `<form data-f="activate" class="form cols-1"><div class="field"><label>Student / staff ID</label><input class="input" name="id" required></div>
          <div class="field"><label>Activation code (from the librarian)</label><input class="input mono" name="code" required style="text-transform:uppercase" autocomplete="off"></div>
          <div class="field"><label>Choose a password (8+ characters)</label><input class="input" name="password" type="password" minlength="8" required autocomplete="new-password"></div>
          <button class="btn primary block">${icon("key")}Activate my account</button></form>`,
        new: `<form data-f="new" class="form cols-1"><div class="field"><label>Full name</label><input class="input" name="full_name" required></div>
          <div class="field"><label>Username (3–30 letters / numbers)</label><input class="input" name="username" required pattern="[A-Za-z0-9._-]{3,30}"></div>
          <div class="field"><label>Email</label><input class="input" name="email" type="email" required autocomplete="email"></div>
          <div class="field"><label>Password (8+ characters)</label><input class="input" name="password" type="password" minlength="8" required autocomplete="new-password"></div>
          <button class="btn primary block">${icon("plus")}Create librarian account</button>
          <p class="hint">The very first account becomes the Administrator. Later accounts must be approved by an Administrator.</p></form>`,
      };
      root.innerHTML = shell(`<div class="auth-card glass"><div class="tabs" style="width:100%;margin-bottom:18px;justify-content:space-between">${tabsDef.map(([k, l]) => `<button class="tab ${k === tab ? "active" : ""}" data-t="${k}" style="flex:1;padding:9px 6px;font-size:12px">${l}</button>`).join("")}</div>${forms[tab]}</div>`, "login");
      wireShell(root, ctx);
      $$("[data-t]", root).forEach((b) => (b.onclick = () => { tab = b.dataset.t; draw(); }));
      $("form", root).onsubmit = async (e) => {
        e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f)); const btn = $("button.primary", f);
        try {
          await withBusy(btn, async () => {
            if (tab === "staff") { const r = await signInStaff(v.email, v.password); ctx.reroute(); location.hash = r === "staff" ? "#/dashboard" : "#/login"; }
            else if (tab === "student") { await signInPortal(v.id, v.password); ctx.reroute(); location.hash = "#/me"; }
            else if (tab === "activate") { await activatePortal(v.id, v.code, v.password); ok("Account activated"); ctx.reroute(); location.hash = "#/me"; }
            else { const r = await signUpStaff(v); if (r === "confirm-email") { toast("info", "Check your email", "Confirm your address, then sign in."); tab = "staff"; draw(); } else { ok("Account created"); ctx.reroute(); location.hash = "#/dashboard"; } }
          });
        } catch (er) { fail(er, "Could not continue"); }
      };
    };
    draw();
  },
};

/* ---------- student / staff portal ---------- */
const me = {
  id: "me", title: "My library", guard: () => S.mode === "student",
  async render(root, ctx) {
    S.portal = await rpc("portal_me");
    const p = S.portal; if (!p) { await signOut(); ctx.reroute(); return; }
    const m = p.member;
    const loanRows = p.loans.map((l) => {
      const late = !l.return_date && l.due_date < new Date().toISOString().slice(0, 10);
      return `<tr><td data-label="Book" class="title-cell">${esc(l.title)}<div class="muted" style="font-size:12px">${esc(l.author || "")}</div></td><td data-label="Due">${dmy(l.due_date)}</td><td data-label="Status">${l.return_date ? badge("Returned") : late ? badge("OVERDUE") : badge("On loan")}</td></tr>`;
    }).join("");
    root.innerHTML = shell(`
      <section class="hero" style="padding-bottom:10px"><h1>Hello, ${esc(m.full_name.split(" ")[0])}</h1><p>${esc(m.member_type)} ${m.class_section ? "· " + esc(m.class_section) : ""} · ID ${esc(m.member_id)}</p></section>
      <div class="grid g3" style="margin-bottom:16px">
        <div class="stat glass" style="--c:#fb7185"><div class="chip">${icon("wallet")}</div><div><b>${money(p.fines)}</b><span>Outstanding fines</span></div></div>
        <div class="stat glass" style="--c:#8b5cf6"><div class="chip">${icon("book")}</div><div><b>${p.loans.filter((l) => !l.return_date).length}</b><span>Books on loan</span></div></div>
        <div class="stat glass" style="--c:#22d3ee"><div class="chip">${icon("bookmark")}</div><div><b>${p.reservations.length}</b><span>Active reservations</span></div></div></div>
      <div class="grid g2">
        <div class="card glass"><div class="card-title">${icon("history")}My borrowing history</div>${p.loans.length ? `<div class="table-wrap"><table class="t rt"><thead><tr><th>Book</th><th>Due</th><th>Status</th></tr></thead><tbody>${loanRows}</tbody></table></div>` : `<div class="empty">No borrowing records yet.</div>`}</div>
        <div class="card glass"><div class="card-title">${icon("bookmark")}My reservations</div>${p.reservations.length ? p.reservations.map((r) => `<div class="row between" style="padding:10px 0;border-bottom:1px solid var(--stroke)"><div><b>${esc(r.title)}</b><div class="muted" style="font-size:12px">Requested ${dmy(r.requested_at)}</div></div><div class="row">${badge(r.status)}<button class="btn sm ghost" data-cancel="${r.id}">Cancel</button></div></div>`).join("") : `<div class="empty">No active reservations.</div>`}
          <a class="btn primary" style="margin-top:14px" href="#/catalogue">${icon("search")}Browse catalogue</a></div>
      </div>`, "me");
    wireShell(root, ctx);
    root.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-cancel]"); if (!b) return;
      try { await rpc("portal_cancel_reservation", { p_id: Number(b.dataset.cancel) }); ok("Reservation cancelled"); ctx.reroute(); } catch (er) { fail(er); }
    });
  },
};

export const publicPages = [catalogue, login, me];
export { forgetConnection };
