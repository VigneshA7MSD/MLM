import * as api from "../api.js";
import { $, esc, icon, fmtDate, tableHtml, statusBadge, badge, toast, modal, confirmDialog, formHtml, readForm, validateForm, debounce, downloadCSV, todayISO } from "../ui.js";
import { pageHead } from "./shared.js";
const TYPES = ["Gift Book", "Specimen Copy", "Reference Book"];
export default {
  subtitle: "Gift books, specimen copies and reference books (separate register numbers)",
  async mount(view) {
    const st = { q: "", type: "" };
    view.innerHTML = pageHead("Non-accessioned holdings", "These items use their own Register No. and never consume an accession number.", `<button class="btn" id="h-export">${icon("download", 17)} Export</button><button class="btn primary" id="h-new">${icon("plus", 17)} Add holding</button>`) +
      `<div class="glass card"><div class="toolbar"><div class="grow"><input type="search" id="h-q" placeholder="Search title, register no., donor…"></div><select id="h-t"><option value="">All types</option>${TYPES.map((t) => `<option>${t}</option>`).join("")}</select></div><div id="h-table"><div class="spinner"></div></div></div>`;
    let rows = [];
    async function load() {
      try {
        let q = api.sb.from("non_accessioned_holdings").select("*"); if (st.type) q = q.eq("holding_type", st.type); if (st.q) { const t = api.safeLike(st.q); if (t) q = q.or(`title.ilike.%${t}%,register_no.ilike.%${t}%,donor_supplier.ilike.%${t}%,author.ilike.%${t}%`); }
        rows = api.must(await q.order("register_no").limit(500)).data;
        $("#h-table", view).innerHTML = tableHtml([{ label: "Register no.", key: "register_no", cls: "nowrap" }, { label: "Title", title: true, render: (r) => `<b>${esc(r.title)}</b><br><small class="muted">${esc(r.author)}</small>` }, { label: "Type", render: (r) => badge(r.holding_type, "info") }, { label: "Qty", key: "quantity" }, { label: "Shelf", render: (r) => esc(r.shelf_location || "—") }, { label: "Donor / supplier", render: (r) => esc(r.donor_supplier || "—") }, { label: "Received", render: (r) => fmtDate(r.received_date) }, { label: "Status", render: (r) => statusBadge(r.status) },
          { label: "", cls: "right", render: (r) => `<div class="row-actions"><button class="btn sm" data-edit="${r.id}">${icon("edit", 15)}</button><button class="btn sm danger" data-del="${r.id}">${icon("trash", 15)}</button></div>` }], rows, { empty: "No holdings recorded." });
      } catch (e) { $("#h-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    $("#h-q", view).addEventListener("input", debounce((e) => { st.q = e.target.value; load(); }, 300)); $("#h-t", view).onchange = (e) => { st.type = e.target.value; load(); };
    view.addEventListener("click", async (e) => { const ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]"); if (ed) form(rows.find((r) => r.id === Number(ed.dataset.edit)), load);
      if (del && (await confirmDialog("Delete this holding record?", { danger: true, okLabel: "Delete" }))) { try { api.must(await api.sb.from("non_accessioned_holdings").delete().eq("id", Number(del.dataset.del))); await api.log("Catalogue", "Holding deleted", del.dataset.del); toast("ok", "Deleted"); load(); } catch (err) { toast("err", "Could not delete", err.message); } } });
    $("#h-new", view).onclick = () => form(null, load);
    $("#h-export", view).onclick = () => downloadCSV(`non_accessioned_${todayISO()}.csv`, ["Register no", "Title", "Type", "Author", "Publisher", "Year", "ISBN", "Classification", "Shelf", "Quantity", "Donor/Supplier", "Received", "Status", "Remarks"], rows.map((r) => [r.register_no, r.title, r.holding_type, r.author, r.publisher, r.publication_year, r.isbn, r.classification_no, r.shelf_location, r.quantity, r.donor_supplier, r.received_date, r.status, r.remarks]));
    await load();
  },
};
function form(r, done) {
  const edit = !!r; r = r || { holding_type: "Gift Book", quantity: 1, status: "Available", received_date: todayISO() };
  modal({ title: edit ? `Edit ${r.register_no}` : "Add a holding", size: "lg", body: formHtml([
    { name: "register_no", label: "Register no.", req: true, value: r.register_no, attrs: edit ? "readonly" : "" }, { name: "holding_type", label: "Type", type: "select", options: TYPES, value: r.holding_type },
    { name: "title", label: "Title", req: true, value: r.title, full: true }, { name: "author", label: "Author", value: r.author }, { name: "publisher", label: "Publisher", value: r.publisher },
    { name: "publication_year", label: "Year", value: r.publication_year }, { name: "isbn", label: "ISBN", value: r.isbn }, { name: "classification_no", label: "Classification no.", value: r.classification_no }, { name: "shelf_location", label: "Shelf", value: r.shelf_location },
    { name: "quantity", label: "Quantity", type: "number", value: r.quantity, attrs: 'min="1" step="1"' }, { name: "donor_supplier", label: "Donor / supplier", value: r.donor_supplier }, { name: "received_date", label: "Received date", type: "date", value: r.received_date },
    { name: "status", label: "Status", type: "select", options: ["Available", "Withdrawn", "Damaged", "Lost"], value: r.status }, { name: "remarks", label: "Remarks", type: "textarea", value: r.remarks, full: true }]),
    actions: [{ label: "Cancel" }, { label: "Save", cls: "primary", keepOpen: true, onClick: async (m) => {
      if (!validateForm(m.body)) return false; const v = readForm(m.body); const qty = parseInt(v.quantity || "1", 10); if (!(qty > 0)) { toast("warn", "Quantity must be at least 1"); return false; }
      const row = { title: v.title, holding_type: v.holding_type, author: v.author, publisher: v.publisher, publication_year: v.publication_year, isbn: v.isbn, classification_no: v.classification_no, shelf_location: v.shelf_location, quantity: qty, donor_supplier: v.donor_supplier, received_date: v.received_date, remarks: v.remarks, status: v.status };
      try { if (edit) api.must(await api.sb.from("non_accessioned_holdings").update(row).eq("id", r.id)); else api.must(await api.sb.from("non_accessioned_holdings").insert({ register_no: v.register_no, ...row })); await api.log("Catalogue", edit ? "Holding updated" : "Holding added", `${v.register_no || r.register_no} • ${v.title}`); toast("ok", "Saved"); m.close(); done(); } catch (e) { toast("err", "Could not save", e.message); return false; }
    } }] });
}
