/* Public open catalogue — works without signing in (reads the public_catalogue view). */
import * as api from "../api.js";
import { esc, icon, badge, debounce, $, statusBadge } from "../ui.js";
import { CATEGORIES } from "./shared.js";
const PAGE = 24;
export default {
  async mount(root, { signedIn }) {
    let school = "School Library"; try { const { data } = await api.sb.rpc("public_school_name"); if (data) school = data; } catch { /* ignore */ }
    document.title = `Catalogue · ${school}`; const st = { q: "", cat: "", avail: false, page: 0 };
    root.innerHTML = `<div class="public-wrap"><div class="public-bar glass"><div class="brand"><div class="brand-logo">${icon("book", 22)}</div><div class="brand-text"><b>${esc(school)}</b><small>Open catalogue</small></div></div><button class="icon-btn" id="pc-theme" aria-label="Toggle theme">${icon("moon", 19)}</button><a class="btn primary" href="${signedIn ? "#/dashboard" : "#/"}" id="pc-back">${icon(signedIn ? "home" : "user", 17)} ${signedIn ? "Back to app" : "Staff sign in"}</a></div>
      <div class="glass card"><div class="toolbar"><div class="grow"><input type="search" id="pc-q" placeholder="Search by title, author, subject or accession no…" aria-label="Search catalogue" autofocus></div><select id="pc-cat" aria-label="Category"><option value="">All categories</option>${CATEGORIES.map((c) => `<option>${c}</option>`).join("")}</select><label class="check"><input type="checkbox" id="pc-av"> Available only</label></div></div>
      <div id="pc-grid" class="cat-grid"></div><div class="pager" id="pc-pager"></div></div>`;
    $("#pc-theme", root).onclick = () => { const d = (document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark"; document.documentElement.setAttribute("data-theme", d ? "light" : "dark"); try { localStorage.setItem("slm_theme", d ? "light" : "dark"); } catch { /* ignore */ } };
    async function load() {
      const grid = $("#pc-grid", root); grid.innerHTML = '<div class="spinner" style="grid-column:1/-1"></div>';
      let q = api.sb.from("public_catalogue").select("*", { count: "exact" }); const t = api.safeLike(st.q); if (t) q = q.or(`title.ilike.%${t}%,author.ilike.%${t}%,category.ilike.%${t}%,accession_no.ilike.%${t}%,publisher.ilike.%${t}%`);
      if (st.cat) q = q.eq("category", st.cat); if (st.avail) q = q.eq("available", true);
      const { data, count, error } = await q.order("title").range(st.page * PAGE, st.page * PAGE + PAGE - 1);
      if (error) { grid.innerHTML = `<div class="glass card" style="grid-column:1/-1">${esc(api.friendly(error))}</div>`; return; }
      grid.innerHTML = data.length ? data.map((b) => `<article class="book-card glass"><h4>${esc(b.title)}</h4>${b.subtitle ? `<small>${esc(b.subtitle)}</small>` : ""}<small>${esc(b.author || "Unknown author")}</small><div class="actions">${b.available ? badge("Available", "ok") : b.status === "Present" ? badge("On loan", "info") : statusBadge(b.status)}${b.category ? badge(b.category) : ""}</div><small>Acc. ${esc(b.accession_no)}${b.shelf_location ? " · Shelf " + esc(b.shelf_location) : ""}${b.publication_year ? " · " + esc(b.publication_year) : ""}</small></article>`).join("") : '<div class="glass card empty-state" style="grid-column:1/-1">No books match your search.</div>';
      const total = count ?? data.length, from = total ? st.page * PAGE + 1 : 0, to = Math.min(total, (st.page + 1) * PAGE);
      $("#pc-pager", root).innerHTML = `<span>${from}–${to} of ${total.toLocaleString()}</span><div class="actions"><button class="btn sm" id="pc-prev" ${st.page === 0 ? "disabled" : ""}>Prev</button><button class="btn sm" id="pc-next" ${to >= total ? "disabled" : ""}>Next</button></div>`;
      $("#pc-prev", root).onclick = () => { st.page--; load(); window.scrollTo(0, 0); }; $("#pc-next", root).onclick = () => { st.page++; load(); window.scrollTo(0, 0); };
    }
    $("#pc-q", root).addEventListener("input", debounce((e) => { st.q = e.target.value; st.page = 0; load(); }, 300)); $("#pc-cat", root).onchange = (e) => { st.cat = e.target.value; st.page = 0; load(); }; $("#pc-av", root).onchange = (e) => { st.avail = e.target.checked; st.page = 0; load(); };
    await load();
  },
};
