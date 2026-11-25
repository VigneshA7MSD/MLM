import * as api from "../api.js";
import { $, $$, esc, icon, money, fmtDate, tableHtml, statusBadge, badge, toast, modal, confirmDialog, formHtml, readForm, validateForm, debounce, downloadCSV, parseCSV, pickFile, readText, todayISO } from "../ui.js";
import { CURRENCIES, currencyLabel } from "../currencies.js";
import { pageHead, CATEGORIES, LANGUAGES } from "./shared.js";

const PAGE = 25;
const STATUSES = ["Present", "Missing", "Lost", "Damaged"];
const HEADERS = ["accession_no", "barcode", "title", "subtitle", "author", "publisher", "publication_year", "isbn", "category", "language", "shelf_location", "price", "currency_code", "status"];
const ALIASES = { accession: "accession_no", "accession number": "accession_no", "accession no": "accession_no", acc_no: "accession_no", year: "publication_year", shelf: "shelf_location", currency: "currency_code", "book title": "title" };

export default {
  subtitle: "Accession register — add, edit, search, import and label books",
  async mount(view, { params }) {
    const st = { q: params.q || "", status: "", category: "", page: 0, total: 0 };
    view.innerHTML = pageHead("Book catalogue", "Every physical copy has its own accession number. Books are never renumbered.",
      `<button class="btn" id="b-labels">${icon("barcode", 17)} Labels</button><button class="btn" id="b-import">${icon("upload", 17)} Import</button><button class="btn" id="b-export">${icon("download", 17)} Export</button><button class="btn primary" id="b-new">${icon("plus", 17)} Add book</button>`) +
      `<div class="glass card">
        <div class="toolbar"><div class="grow"><input type="search" id="b-q" placeholder="Search title, author, accession, barcode, ISBN…" value="${esc(st.q)}" aria-label="Search books"></div>
          <select id="b-status" aria-label="Status"><option value="">All statuses</option>${STATUSES.map((s) => `<option>${s}</option>`).join("")}</select>
          <select id="b-cat" aria-label="Category"><option value="">All categories</option>${CATEGORIES.map((s) => `<option>${s}</option>`).join("")}</select></div>
        <div id="b-table"><div class="spinner"></div></div><div class="pager" id="b-pager"></div></div>`;

    async function load() {
      let q = api.sb.from("books").select("*", { count: "exact" });
      if (st.q) { const t = api.safeLike(st.q); if (t) q = q.or(`title.ilike.%${t}%,author.ilike.%${t}%,accession_no.ilike.%${t}%,barcode.ilike.%${t}%,isbn.ilike.%${t}%`); }
      if (st.status) q = q.eq("status", st.status); if (st.category) q = q.eq("category", st.category);
      try {
        const { data, count } = api.must(await q.order("accession_no").range(st.page * PAGE, st.page * PAGE + PAGE - 1)); st.total = count ?? data.length;
        const open = data.length ? api.must(await api.sb.from("loans").select("accession_no,member_id,due_date").in("accession_no", data.map((b) => b.accession_no)).is("return_date", null)).data : [];
        const om = new Map(open.map((l) => [l.accession_no, l]));
        $("#b-table", view).innerHTML = tableHtml([
          { label: "Accession", key: "accession_no", cls: "nowrap" },
          { label: "Title", title: true, render: (b) => `<b>${esc(b.title)}</b>${b.subtitle ? `<br><small class="muted">${esc(b.subtitle)}</small>` : ""}<br><small class="muted">${esc(b.author || "")}</small>` },
          { label: "Category", render: (b) => esc(b.category || "—") }, { label: "Shelf", render: (b) => esc(b.shelf_location || "—") },
          { label: "Price", cls: "right nowrap", render: (b) => money(b.price, b.currency_code) },
          { label: "Status", render: (b) => om.has(b.accession_no) ? badge("Issued", "info") + ` <small class="muted">due ${fmtDate(om.get(b.accession_no).due_date)}</small>` : statusBadge(b.status) + (b.status !== "Present" ? "" : "") },
          { label: "", cls: "right", render: (b) => `<div class="row-actions"><button class="btn sm" data-edit="${esc(b.accession_no)}" aria-label="Edit ${esc(b.title)}">${icon("edit", 15)}</button>${api.isAdmin() ? `<button class="btn sm danger" data-del="${esc(b.accession_no)}" aria-label="Delete ${esc(b.title)}">${icon("trash", 15)}</button>` : ""}</div>` },
        ], data, { empty: st.q || st.status || st.category ? "No books match your filters." : "No books yet. Click “Add book” or import a CSV." });
        const from = st.total ? st.page * PAGE + 1 : 0, to = Math.min(st.total, (st.page + 1) * PAGE);
        $("#b-pager", view).innerHTML = `<span>${from}–${to} of ${st.total.toLocaleString()} books</span><div class="actions"><button class="btn sm" id="pg-prev" ${st.page === 0 ? "disabled" : ""}>${icon("chevL", 15)} Prev</button><button class="btn sm" id="pg-next" ${to >= st.total ? "disabled" : ""}>Next ${icon("chevR", 15)}</button></div>`;
      } catch (e) { $("#b-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    const reload = (resetPage = true) => { if (resetPage) st.page = 0; return load(); };
    $("#b-q", view).addEventListener("input", debounce((e) => { st.q = e.target.value; reload(); }, 300));
    $("#b-status", view).onchange = (e) => { st.status = e.target.value; reload(); }; $("#b-cat", view).onchange = (e) => { st.category = e.target.value; reload(); };
    view.addEventListener("click", async (e) => {
      if (e.target.closest("#pg-prev")) { st.page--; load(); } else if (e.target.closest("#pg-next")) { st.page++; load(); }
      const ed = e.target.closest("[data-edit]"); if (ed) { const { data } = api.must(await api.sb.from("books").select("*").eq("accession_no", ed.dataset.edit).maybeSingle()); bookForm(data, reload); }
      const del = e.target.closest("[data-del]");
      if (del && (await confirmDialog(`Delete book ${del.dataset.del}? This cannot be undone. Books with loan history cannot be deleted — mark them Lost/Missing instead.`, { danger: true, okLabel: "Delete" }))) {
        try { api.must(await api.sb.from("books").delete().eq("accession_no", del.dataset.del)); await api.log("Catalogue", "Book deleted", del.dataset.del); toast("ok", "Book deleted"); reload(false); } catch (err) { toast("err", "Could not delete", err.message); }
      }
    });
    $("#b-new", view).onclick = () => bookForm(null, reload);
    $("#b-export", view).onclick = async () => { try { const rows = await api.fetchAll(() => api.sb.from("books").select("*").order("accession_no")); downloadCSV(`books_${todayISO()}.csv`, HEADERS, rows.map((r) => HEADERS.map((h) => r[h]))); await api.log("Reports", "Exported books", `${rows.length} rows`); } catch (e) { toast("err", "Export failed", e.message); } };
    $("#b-import", view).onclick = () => importBooks(reload);
    $("#b-labels", view).onclick = () => labels(st);
    if (params.new) bookForm(null, reload);
    await load();
  },
};

function bookForm(b, done) {
  const edit = !!b; b = b || { language: "English", status: "Present", currency_code: "INR", price: 0 };
  const fields = [
    { name: "accession_no", label: "Accession number", req: true, value: b.accession_no, attrs: edit ? "readonly" : "", hint: edit ? "Accession numbers cannot be changed." : "" },
    { name: "barcode", label: "Barcode", value: b.barcode, hint: "Optional — defaults to the accession number." },
    { name: "title", label: "Book title", req: true, value: b.title, full: true }, { name: "subtitle", label: "Subtitle", value: b.subtitle, full: true },
    { name: "author", label: "Author", value: b.author }, { name: "publisher", label: "Publisher", value: b.publisher },
    { name: "publication_year", label: "Year", value: b.publication_year, attrs: 'inputmode="numeric" maxlength="4"' }, { name: "isbn", label: "ISBN", value: b.isbn },
    { name: "category", label: "Category", value: b.category, attrs: 'list="dl-cat"' }, { name: "language", label: "Language", value: b.language, attrs: 'list="dl-lang"' },
    { name: "shelf_location", label: "Shelf location", value: b.shelf_location },
    { name: "price", label: "Price", type: "number", value: b.price, attrs: 'min="0" step="0.01"' },
    { name: "currency_code", label: "Currency", type: "select", value: b.currency_code, options: CURRENCIES.map((c) => [c[0], `${c[0]} — ${c[1]}`]) },
    { name: "status", label: "Status", type: "select", value: b.status, options: STATUSES },
  ];
  modal({ title: edit ? `Edit book ${b.accession_no}` : "Add a book", size: "lg", body: formHtml(fields) + `<datalist id="dl-cat">${CATEGORIES.map((c) => `<option value="${c}">`).join("")}</datalist><datalist id="dl-lang">${LANGUAGES.map((c) => `<option value="${c}">`).join("")}</datalist>`,
    actions: [{ label: "Cancel" }, { label: edit ? "Save changes" : "Add book", cls: "primary", icon: "check", keepOpen: true, onClick: async (m) => {
      if (!validateForm(m.body)) return false; const v = readForm(m.body); const price = Number(v.price || 0); if (!(price >= 0)) { toast("warn", "Invalid price"); return false; }
      const row = { barcode: v.barcode || v.accession_no, title: v.title, subtitle: v.subtitle, author: v.author, publisher: v.publisher, publication_year: v.publication_year, isbn: v.isbn, category: v.category, language: v.language || "English", shelf_location: v.shelf_location, price, currency_code: v.currency_code, status: v.status };
      try {
        if (edit) api.must(await api.sb.from("books").update(row).eq("accession_no", b.accession_no)); else api.must(await api.sb.from("books").insert({ accession_no: v.accession_no, ...row }));
        await api.log("Catalogue", edit ? "Book updated" : "Book added", `${v.accession_no || b.accession_no} • ${v.title} • ${v.status}`); toast("ok", edit ? "Book updated" : "Book added to the accession register"); m.close(); done(false);
      } catch (e) { toast("err", "Could not save book", e.message); return false; }
    } }] });
}

async function importBooks(done) {
  const m = modal({ title: "Import books from CSV", body: `<p class="muted" style="margin-top:0">Upload a CSV with a header row. Required columns: <b>accession_no</b> and <b>title</b>. Existing accession numbers are <b>updated</b>; new ones are added.</p>
    <p><button class="btn sm" id="tpl">${icon("download", 15)} Download template</button> <button class="btn sm" id="pick">${icon("upload", 15)} Choose CSV file</button></p><div id="imp-res" class="inline-info">No file selected.</div>`,
    actions: [{ label: "Close" }, { label: "Import", cls: "primary", keepOpen: true, onClick: async () => { if (!rowsToImport.length) { toast("warn", "Choose a CSV file first"); return false; } return runImport(rowsToImport, m, done); } }] });
  let rowsToImport = [];
  $("#tpl", m.el).onclick = () => downloadCSV("books_template.csv", HEADERS, [["1001", "", "The Jungle Book", "", "Rudyard Kipling", "Penguin", "2015", "9780141325293", "Fiction", "English", "S1", "199", "INR", "Present"]]);
  $("#pick", m.el).onclick = async () => {
    const f = await pickFile(".csv,text/csv"); if (!f) return; const out = $("#imp-res", m.el);
    try {
      const table = parseCSV(await readText(f)); const head = table[0].map((h) => { const k = h.trim().toLowerCase().replace(/\s+/g, "_"); return ALIASES[h.trim().toLowerCase()] || ALIASES[k] || k; });
      if (!head.includes("accession_no") || !head.includes("title")) throw new Error("The file needs accession_no and title columns.");
      rowsToImport = []; const seen = new Set(); let skipped = 0;
      for (const r of table.slice(1)) { const o = {}; head.forEach((h, i) => { if (HEADERS.includes(h)) o[h] = (r[i] ?? "").trim(); }); if (!o.accession_no || !o.title || seen.has(o.accession_no)) { skipped++; continue; } seen.add(o.accession_no); rowsToImport.push(o); }
      out.className = "inline-info ok"; out.innerHTML = `<b>${esc(f.name)}</b>: ${rowsToImport.length} valid rows ready${skipped ? `, ${skipped} skipped (missing/duplicate accession or title)` : ""}.`;
    } catch (e) { rowsToImport = []; out.className = "inline-info bad"; out.textContent = e.message; }
  };
}
async function runImport(rows, m, done) {
  const out = $("#imp-res", m.el); let ok = 0; const errors = [];
  const clean = rows.map((o) => { const r = { ...o }; r.barcode = r.barcode || r.accession_no; r.price = Number(r.price || 0) || 0; r.currency_code = (r.currency_code || "INR").toUpperCase(); r.status = STATUSES.includes(r.status) ? r.status : "Present"; r.language = r.language || "English"; return r; });
  for (let i = 0; i < clean.length; i += 100) {
    out.textContent = `Importing… ${i}/${clean.length}`; const chunk = clean.slice(i, i + 100);
    const res = await api.sb.from("books").upsert(chunk, { onConflict: "accession_no" });
    if (res.error) { // fall back row-by-row to pinpoint bad rows (e.g. duplicate barcode)
      for (const r of chunk) { const one = await api.sb.from("books").upsert(r, { onConflict: "accession_no" }); one.error ? errors.push(`${r.accession_no}: ${api.friendly(one.error)}`) : ok++; }
    } else ok += chunk.length;
  }
  await api.log("Import", "Books imported", `${ok} rows, ${errors.length} errors`);
  out.className = "inline-info " + (errors.length ? "bad" : "ok"); out.innerHTML = `Imported <b>${ok}</b> books.` + (errors.length ? `<br>${errors.length} failed:<br>${errors.slice(0, 8).map(esc).join("<br>")}` : ""); toast(errors.length ? "warn" : "ok", "Import finished", `${ok} imported, ${errors.length} failed`); done(); return false;
}

function loadScript(src) { return new Promise((res, rej) => { if (window.JsBarcode) return res(); const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load the barcode library.")); document.head.appendChild(s); }); }
function labels(st) {
  modal({ title: "Print barcode labels", size: "sm", body: `<p class="muted" style="margin-top:0">Prints Code-128 labels for books matching the current search/filters (max 300), or for a single accession number.</p><div class="field"><label for="lb-one">Single accession (optional)</label><input id="lb-one" type="text"></div>`,
    actions: [{ label: "Cancel" }, { label: "Generate", cls: "primary", icon: "print", keepOpen: true, onClick: async (m) => {
      try {
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jsbarcode/3.11.6/JsBarcode.all.min.js");
        const one = $("#lb-one", m.el).value.trim(); let rows;
        if (one) { const b = await api.resolveBook(one); rows = b ? [b] : []; } else {
          let q = api.sb.from("books").select("accession_no,barcode,title,author,shelf_location"); if (st.q) { const t = api.safeLike(st.q); q = q.or(`title.ilike.%${t}%,author.ilike.%${t}%,accession_no.ilike.%${t}%,barcode.ilike.%${t}%`); } if (st.status) q = q.eq("status", st.status); if (st.category) q = q.eq("category", st.category);
          rows = api.must(await q.order("accession_no").limit(300)).data; }
        if (!rows.length) { toast("warn", "No books to label"); return false; }
        const cells = rows.map((b) => { const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); window.JsBarcode(svg, String(b.barcode || b.accession_no), { format: "CODE128", height: 38, width: 1.5, fontSize: 12, margin: 0, displayValue: true });
          return `<div class="label"><b>${esc(b.title)}</b><small>${esc(b.author || "")}${b.shelf_location ? " · " + esc(b.shelf_location) : ""}</small>${svg.outerHTML}</div>`; }).join("");
        const w = window.open("", "_blank"); if (!w) { toast("warn", "Pop-up blocked", "Allow pop-ups to print labels."); return false; }
        w.document.write(`<!doctype html><title>Labels</title><style>body{font-family:Arial,sans-serif;margin:10mm}.sheet{display:grid;grid-template-columns:repeat(auto-fill,52mm);gap:3mm}.label{border:1px dashed #888;padding:2mm;border-radius:2mm;break-inside:avoid;width:52mm}.label b{display:block;font-size:9pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.label small{font-size:7pt;color:#444;display:block}.label svg{width:100%;height:12mm}</style><div class="sheet">${cells}</div><script>setTimeout(()=>print(),300)<\/script>`); w.document.close(); return true;
      } catch (e) { toast("err", "Could not create labels", e.message); return false; }
    } }] });
}
