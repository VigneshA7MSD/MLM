/* Application shell: auth, router, sidebar / navbar / burger, theme. */
import * as api from "./api.js";
import { $, $$, el, esc, icon, toast, initials, debounce, modal } from "./ui.js";

const root = document.getElementById("root");
let backendReady = false;

/* Navigation model ------------------------------------------------------- */
const NAV = [
  { group: "Overview", items: [["dashboard", "Dashboard", "home"], ["insights", "Reading Insights", "chart"]] },
  { group: "Circulation", items: [["circulation", "Issue / Return", "swap"], ["fines", "Fines & Collections", "coins"], ["reservations", "Reservations", "bookmark"]] },
  { group: "Collection", items: [["books", "Book Catalogue", "books"], ["lost", "Lost & Damaged", "alert"], ["stock", "Stock Verification", "scan"], ["holdings", "Non-accessioned", "gift"], ["magazines", "Magazines", "mag"], ["acquisitions", "Acquisitions", "cart"]] },
  { group: "People", items: [["members", "Members", "users"], ["history", "Student History", "history"], ["lifecycle", "Promotions & Status", "student"]] },
  { group: "Reading Programme", items: [["classroom", "Classroom Reading", "class"], ["individual", "Individual Reading", "star"], ["timetable", "Class Timetable", "clock"]] },
  { group: "Administration", items: [["reports", "Reports & Export", "file"], ["users", "Users & Activity", "shield", "admin"], ["settings", "Settings & Backup", "settings"], ["master", "Master Admin", "shield", "master"]] },
];
const ROUTES = Object.fromEntries(NAV.flatMap((g) => g.items.map((i) => [i[0], { title: i[1], icon: i[2], admin: i[3] === "admin" }])));
const BOTTOM = [["dashboard", "Home", "home"], ["circulation", "Issue", "swap"], ["books", "Books", "books"], ["members", "Members", "users"]];

/* Routing ---------------------------------------------------------------- */
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, ""); const [path, query = ""] = raw.split("?");
  return { name: path || "dashboard", params: Object.fromEntries(new URLSearchParams(query)) };
}
let cleanup = null; let shellBuilt = false; let navToken = 0;

async function route() {
  const { name, params } = parseHash();
  if (name === "catalogue") { shellBuilt = false; closeNav(); return (await import("./pages/catalogue.js")).default.mount(root, { params, signedIn: !!api.state.session }); }
  if (!api.state.session) return renderAuth();
  if (name === "master" && !api.state.isMasterAdmin) {
    toast("warn", "Master Admins only"); location.hash = "#/dashboard"; return;
  }
  if (api.state.isMasterAdmin && (!api.state.profile?.active || name === "master")) {
    shellBuilt = false; closeNav();
    return (await import("./pages/master.js")).default.mount(root);
  }
  if (!api.state.profile) return renderProblem("profile");
  if (!api.state.profile.active) return renderProblem("pending");
  const r = ROUTES[name] ? name : "dashboard"; const def = ROUTES[r];
  const modPromise = import(`./pages/${r}.js`); modPromise.catch(() => {}); // start downloading the page while the shell builds
  if (!shellBuilt) await buildShell();
  if (def.admin && !api.isAdmin()) { toast("warn", "Administrators only", "You don't have access to that screen."); return (location.hash = "#/dashboard"); }
  const token = ++navToken; if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
  $$(".nav a, .bottom-nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === r));
  $("#page-title").textContent = def.title; document.title = `${def.title} · ${api.state.schoolName}`;
  const view = $("#view"); view.innerHTML = '<div class="spinner"></div>'; closeNav(); window.scrollTo({ top: 0 });
  try {
    const mod = (await modPromise).default;
    if (token !== navToken) return; $("#page-sub").textContent = mod.subtitle || "";
    view.innerHTML = ""; const page = el('<div class="page"></div>'); view.appendChild(page);
    cleanup = (await mod.mount(page, { params, navigate: go, refreshShell })) || null;
  } catch (e) {
    console.error(e); view.innerHTML = `<div class="glass card"><h3>Something went wrong</h3><p class="muted">${esc(e.message || e)}</p><button class="btn" onclick="location.reload()">Reload</button></div>`;
  }
}
export const go = (name, params) => { const q = params ? "?" + new URLSearchParams(params) : ""; location.hash = `#/${name}${q}`; };
function refreshShell() { const sn = $("#school-name"); if (sn) sn.textContent = api.state.schoolName; }

/* Theme ------------------------------------------------------------------ */
function currentTheme() { const t = document.documentElement.getAttribute("data-theme"); return t || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); }
function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark"; document.documentElement.setAttribute("data-theme", next);
  try { localStorage.setItem("slm_theme", next); } catch { /* ignore */ } paintThemeIcon();
}
function paintThemeIcon() { const b = $("#theme-btn"); if (b) b.innerHTML = icon(currentTheme() === "dark" ? "sun" : "moon", 19); }

/* Drawer / sidebar ------------------------------------------------------- */
const openNav = () => { document.body.classList.add("nav-open"); $("#burger")?.setAttribute("aria-expanded", "true"); };
function closeNav() { document.body.classList.remove("nav-open"); $("#burger")?.setAttribute("aria-expanded", "false"); }
const toggleNav = () => (document.body.classList.contains("nav-open") ? closeNav() : openNav());
function toggleCollapse() {
  const c = document.body.classList.toggle("sidebar-collapsed"); try { localStorage.setItem("slm_collapsed", c ? "1" : "0"); } catch { /* ignore */ }
}

/* Shell ------------------------------------------------------------------ */
async function buildShell() {
  try { await api.loadSettings(); } catch (e) { toast("err", "Could not load settings", e.message); }
  const p = api.state.profile; const admin = api.isAdmin();
  const nav = NAV.map((g) => { const items = g.items.filter((i) => (i[3] !== "admin" || admin) && (i[3] !== "master" || api.state.isMasterAdmin)); if (!items.length) return ""; return `<div class="nav-group"><div class="nav-title">${g.group}</div>${items.map(([k, label, ic]) => `<a href="#/${k}" data-route="${k}" title="${label}">${icon(ic, 20)}<span>${label}</span></a>`).join("")}</div>`; }).join("");
  root.innerHTML = `
    <div class="app">
      <aside class="sidebar" id="sidebar" aria-label="Main navigation">
        <div class="sidebar-inner">
          <div class="brand"><div class="brand-logo">${icon("book", 24)}</div><div class="brand-text"><b id="school-name">${esc(api.state.schoolName)}</b><small>Library Manager</small></div></div>
          <nav class="nav">${nav}<div class="nav-group"><div class="nav-title">Public</div><a href="#/catalogue" title="Open catalogue">${icon("globe", 20)}<span>Open Catalogue</span></a></div></nav>
          <div class="sidebar-foot">
            <div class="user-chip"><div class="avatar">${esc(initials(p.full_name || p.username))}</div><div class="who"><b>${esc(p.full_name || p.username)}</b><small>${esc(p.role)}</small></div></div>
            <button class="btn block ghost" id="logout-btn" style="margin-top:6px">${icon("logout", 18)}<span class="lbl">Sign out</span></button>
          </div>
        </div>
      </aside>
      <div class="scrim" id="scrim"></div>
      <div class="main">
        <header class="topbar">
          <button class="icon-btn burger" id="burger" aria-label="Open menu" aria-controls="sidebar" aria-expanded="false"><span></span><span></span><span></span></button>
          <button class="icon-btn collapse-btn" id="collapse-btn" aria-label="Collapse sidebar" title="Collapse / expand sidebar">${icon("panel", 19)}</button>
          <div class="topbar-title"><h1 id="page-title"></h1><small id="page-sub"></small></div>
          <div class="global-search" id="gsearch">${icon("search", 18)}<input type="search" id="gs-input" placeholder="Search books or members…" aria-label="Search books or members" autocomplete="off"><div class="search-pop glass hidden" id="gs-pop"></div></div>
          <button class="icon-btn search-btn" id="gs-open" aria-label="Search">${icon("search", 19)}</button>
          ${api.state.isDemo ? '<span class="badge warn" title="Sample data stored in this browser only">Demo</span>' : ""}
          <button class="icon-btn" id="theme-btn" aria-label="Toggle light / dark theme"></button>
        </header>
        <main class="content" id="view" tabindex="-1"></main>
      </div>
      <nav class="bottom-nav" aria-label="Quick navigation">${BOTTOM.map(([k, l, ic]) => `<a href="#/${k}" data-route="${k}">${icon(ic, 21)}<span>${l}</span></a>`).join("")}<button id="bn-menu" aria-label="Open menu">${icon("grid", 21)}<span>Menu</span></button></nav>
    </div>`;
  shellBuilt = true;
  if (localStorage.getItem("slm_collapsed") === "1") document.body.classList.add("sidebar-collapsed");
  paintThemeIcon();
  $("#burger").onclick = toggleNav; $("#bn-menu").onclick = openNav; $("#scrim").onclick = closeNav; $("#collapse-btn").onclick = toggleCollapse; $("#theme-btn").onclick = toggleTheme;
  $("#logout-btn").onclick = async () => { await api.signOut(); shellBuilt = false; location.hash = ""; renderAuth(); };
  $(".nav").addEventListener("click", (e) => { if (e.target.closest("a")) closeNav(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeNav(); });
  matchMedia("(min-width: 1024px)").addEventListener("change", (m) => m.matches && closeNav());
  wireSearch();
}

/* Global search ------------------------------------------------------------ */
function wireSearch() {
  const input = $("#gs-input"), pop = $("#gs-pop");
  $("#gs-open").onclick = () => { const m = modal({ title: "Search", body: '<input type="search" id="ms-q" placeholder="Book title, accession no., member name or ID…" autocomplete="off"><div id="ms-res" style="margin-top:12px"></div>' }); const q = $("#ms-q", m.el), res = $("#ms-res", m.el); q.addEventListener("input", debounce(async () => { res.innerHTML = await searchHtml(q.value, true); }, 250)); res.onclick = (e) => e.target.closest("a") && m.close(); };
  input.addEventListener("input", debounce(async () => { const v = input.value.trim(); if (v.length < 2) return pop.classList.add("hidden"); pop.innerHTML = await searchHtml(v); pop.classList.remove("hidden"); }, 250));
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") { pop.classList.add("hidden"); input.blur(); } if (e.key === "Enter" && input.value.trim()) { go("books", { q: input.value.trim() }); pop.classList.add("hidden"); } });
  document.addEventListener("click", (e) => { if (!e.target.closest("#gsearch")) pop.classList.add("hidden"); else if (e.target.closest("#gs-pop a")) { pop.classList.add("hidden"); input.value = ""; } });
}
async function searchHtml(q, big) {
  q = api.safeLike(q); if (q.length < 2) return '<div class="hint muted">Type at least 2 characters.</div>';
  try {
    const [b, m] = await Promise.all([
      api.sb.from("books").select("accession_no,title,author,status").or(`title.ilike.%${q}%,author.ilike.%${q}%,accession_no.ilike.%${q}%,barcode.ilike.%${q}%`).order("title").limit(5),
      api.sb.from("members").select("member_id,full_name,class_section,member_type").or(`full_name.ilike.%${q}%,member_id.ilike.%${q}%`).order("full_name").limit(5)]);
    const bh = (b.data || []).map((x) => `<a href="#/books?q=${encodeURIComponent(x.accession_no)}">${icon("book", 15)} <b>${esc(x.title)}</b><small>${esc(x.accession_no)} · ${esc(x.author || "")} · ${esc(x.status)}</small></a>`).join("");
    const mh = (m.data || []).map((x) => `<a href="#/history?id=${encodeURIComponent(x.member_id)}">${icon("user", 15)} <b>${esc(x.full_name)}</b><small>${esc(x.member_id)} · ${esc(x.member_type)} ${esc(x.class_section || "")}</small></a>`).join("");
    return (bh || mh) ? `${bh ? '<div class="nav-title">Books</div>' + bh : ""}${mh ? '<div class="nav-title">Members</div>' + mh : ""}` : '<div class="hint muted">No matches.</div>';
  } catch (e) { return `<div class="hint muted">${esc(e.message)}</div>`; }
}

/* Auth screens ------------------------------------------------------------- */
async function renderAuth(mode = "in") {
  closeNav(); shellBuilt = false; document.title = "Sign in · School Library Manager";
  const school = "School Library"; const signup = mode === "up";
  root.innerHTML = `<div class="auth-screen"><div class="auth-card glass">
    <div class="brand"><div class="brand-logo">${icon("book", 32)}</div></div>
    <h1>${esc(school)}</h1><p class="sub">${signup ? "Create a staff account" : "Sign in to the Library Manager"}</p>
    <form id="auth-form" novalidate>
      ${api.libraries.length > 1 && !api.state.isDemo ? `<div class="field"><label for="a-library">Library</label><select id="a-library" ${backendReady ? "" : "disabled"}>${api.libraries.map((library) => `<option value="${esc(library.schema)}" ${library.schema === api.state.library.schema ? "selected" : ""}>${esc(library.name)}</option>`).join("")}</select></div>` : ""}
      ${signup ? '<div class="field"><label for="a-name">Full name</label><input id="a-name" type="text" autocomplete="name" required></div>' : ""}
      <div class="field"><label for="a-email">Email</label><input id="a-email" type="email" autocomplete="username" inputmode="email" required></div>
      <div class="field"><label for="a-pw">Password</label><input id="a-pw" type="password" autocomplete="${signup ? "new-password" : "current-password"}" minlength="6" required></div>
      <button class="btn primary block" id="a-go" type="submit" ${backendReady ? "" : "disabled"}>${signup ? "Create account" : "Sign in"}</button>
    </form>
    ${backendReady ? "" : '<p class="muted" id="auth-status" role="status">Connecting to the library…</p>'}
    <div class="auth-links"><a href="#" id="a-switch">${signup ? "Already have an account? Sign in" : "New staff? Create an account"}</a><a href="#/catalogue">${icon("globe", 14)} Open catalogue</a></div>
    ${api.state.isDemo ? `<div class="demo-banner"><b>Demo mode</b> — no Supabase keys set in <code>js/config.js</code>. Sample data lives in this browser only.<br>Try: <b>admin@demo.school</b> / <b>demo1234</b> <button class="btn sm" id="a-fill" style="margin-left:6px">Fill</button></div>` : ""}
  </div></div>`;
  if (api.sb) api.withTimeout(Promise.resolve(api.sb.rpc("public_school_name")), 5000, "slow").then(({ data }) => { const h = $(".auth-card h1"); if (data && h) h.textContent = data; }).catch(() => {});
  $("#a-library")?.addEventListener("change", async (e) => {
    const select = e.currentTarget; select.disabled = true;
    try { await api.selectLibrary(select.value); renderAuth(mode); }
    catch (err) { toast("err", "Could not switch library", err.message); select.disabled = false; }
  });
  $("#a-switch").onclick = (e) => { e.preventDefault(); renderAuth(signup ? "in" : "up"); };
  $("#a-fill")?.addEventListener("click", () => { $("#a-email").value = "admin@demo.school"; $("#a-pw").value = "demo1234"; });
  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault(); if (!backendReady) return;
    const email = $("#a-email").value.trim(), pw = $("#a-pw").value, btn = $("#a-go");
    if (!email || !pw) return toast("warn", "Enter your email and password");
    btn.disabled = true; btn.textContent = "Please wait…";
    try {
      if (signup) { const name = $("#a-name").value.trim(); if (!name) throw new Error("Full name is required."); const d = await api.signUp(email, pw, name); if (!d.session) { toast("ok", "Check your email", "Confirm your address, then sign in."); return renderAuth("in"); } }
      else await api.signIn(email, pw);
      await api.loadSession(); const target = !location.hash || location.hash.startsWith("#/catalogue") ? "#/dashboard" : location.hash; if (location.hash !== target) location.hash = target; else route();
    } catch (err) { toast("err", signup ? "Could not create account" : "Sign-in failed", err.message); btn.disabled = false; btn.textContent = signup ? "Create account" : "Sign in"; }
  };
}
function renderProblem(kind) {
  closeNav(); shellBuilt = false; const pending = kind === "pending";
  root.innerHTML = `<div class="auth-screen"><div class="auth-card glass" style="text-align:center">
    <div class="brand"><div class="brand-logo">${icon(pending ? "lock" : "alert", 30)}</div></div>
    <h1>${pending ? "Awaiting approval" : "Account not set up"}</h1>
    <p class="sub">${pending ? "Your account was created, but an Administrator must activate it before you can use the library system." : "This account is not authorized for the selected library yet. Ask that library's Administrator or the Master Admin to grant access, then check again. You can use this same account in any library where it has been authorized."}</p>
    <div class="actions" style="justify-content:center"><button class="btn" id="p-refresh">${icon("history", 17)} Check again</button><button class="btn primary" id="p-out">${icon("logout", 17)} Sign out</button></div></div></div>`;
  $("#p-refresh").onclick = async () => { await api.loadSession(); route(); }; $("#p-out").onclick = async () => { await api.signOut(); renderAuth(); };
}

/* Boot ------------------------------------------------------------------- */
(async function boot() {
  try {
    if (location.protocol === "file:") throw new Error("Open this app through a web server (http://localhost…) or GitHub Pages — browsers block JavaScript modules on file:// pages. Run:  python3 -m http.server 8080  and open http://localhost:8080");
    renderAuth();
    await api.initBackend();
    backendReady = true;
    renderAuth();
    const authButton = $("#a-go"); if (authButton) authButton.disabled = false;
    $("#auth-status")?.remove();
    await api.withTimeout(api.loadSession(), 12000, "Supabase did not respond within 12 seconds. A free Supabase project that has been idle is paused — open your Supabase dashboard and click “Restore project”, then retry. Also check the URL and key in js/config.js.");
    api.sb.auth.onAuthStateChange(async (ev) => { if (ev === "SIGNED_OUT") { shellBuilt = false; renderAuth(); } });
    window.addEventListener("hashchange", route); await route();
  } catch (e) {
    console.error(e); root.innerHTML = `<div class="auth-screen"><div class="auth-card glass"><h1>Cannot connect</h1><p class="sub">${esc(e.message || e)}</p><button class="btn primary block" onclick="location.reload()">Retry</button></div></div>`;
  }
})();
