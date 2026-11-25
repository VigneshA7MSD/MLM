import * as api from "../api.js";
import { $, esc, icon, fmtDate, money, tableHtml, toast, modal, confirmDialog, formHtml, readForm, validateForm, downloadCSV, todayISO } from "../ui.js";
import { CURRENCIES } from "../currencies.js";
import { pageHead } from "./shared.js";
export default {
  subtitle: "Purchase register — invoices, suppliers and costs",
  async mount(view) {
    view.innerHTML = pageHead("Book acquisition register", "Record purchases before accessioning. Totals shown per currency.", `<button class="btn" id="a-export">${icon("download", 17)} Export</button><button class="btn primary" id="a-new">${icon("plus", 17)} New entry</button>`) + `<div class="glass card"><div id="a-sum" class="actions" style="margin-bottom:12px"></div><div id="a-table"><div class="spinner"></div></div></div>`;
    let rows = [];
    async function load() {
      try {
        rows = api.must(await api.sb.from("book_acquisitions").select("*").order("purchase_date", { ascending: false }).order("id", { ascending: false }).limit(500)).data;
        const tot = {}; rows.forEach((r) => (tot[r.currency_code] = (tot[r.currency_code] || 0) + r.quantity * Number(r.unit_cost))); const qty = rows.reduce((a, r) => a + r.quantity, 0);
        $("#a-sum", view).innerHTML = `<span class="badge info">${qty} copies</span>` + Object.entries(tot).map(([c, v]) => `<span class="badge ok">${money(v, c)} ${c}</span>`).join("");
        $("#a-table", view).innerHTML = tableHtml([{ label: "Date", render: (r) => fmtDate(r.purchase_date), cls: "nowrap" }, { label: "Title", title: true, render: (r) => `<b>${esc(r.title)}</b><br><small class="muted">${esc(r.author)}</small>` }, { label: "Supplier", render: (r) => esc(r.supplier || "—") }, { label: "Invoice", render: (r) => esc(r.invoice_no || "—") }, { label: "Qty", key: "quantity" }, { label: "Unit cost", cls: "right", render: (r) => money(r.unit_cost, r.currency_code) }, { label: "Total", cls: "right", render: (r) => `<b>${money(r.quantity * r.unit_cost, r.currency_code)}</b>` },
          { label: "", cls: "right", render: (r) => `<button class="btn sm danger" data-del="${r.id}">${icon("trash", 15)}</button>` }], rows, { empty: "No acquisitions recorded." });
      } catch (e) { $("#a-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    view.addEventListener("click", async (e) => { const d = e.target.closest("[data-del]"); if (d && (await confirmDialog("Delete this acquisition entry?", { danger: true, okLabel: "Delete" }))) { try { api.must(await api.sb.from("book_acquisitions").delete().eq("id", Number(d.dataset.del))); await api.log("Catalogue", "Acquisition deleted", d.dataset.del); load(); } catch (err) { toast("err", "Could not delete", err.message); } } });
    $("#a-new", view).onclick = () => modal({ title: "New acquisition entry", size: "lg", body: formHtml([
      { name: "purchase_date", label: "Purchase date", type: "date", req: true, value: todayISO() }, { name: "supplier", label: "Supplier" }, { name: "invoice_no", label: "Invoice no." }, { name: "title", label: "Title", req: true }, { name: "author", label: "Author" }, { name: "isbn", label: "ISBN" },
      { name: "quantity", label: "Quantity", type: "number", req: true, value: "1", attrs: 'min="1" step="1"' }, { name: "unit_cost", label: "Unit cost", type: "number", value: "0", attrs: 'min="0" step="0.01"' }, { name: "currency_code", label: "Currency", type: "select", value: "INR", options: CURRENCIES.map((c) => [c[0], `${c[0]} — ${c[1]}`]) }, { name: "notes", label: "Notes", type: "textarea", full: true }]),
      actions: [{ label: "Cancel" }, { label: "Save entry", cls: "primary", keepOpen: true, onClick: async (m) => {
        if (!validateForm(m.body)) return false; const v = readForm(m.body); const q = parseInt(v.quantity, 10), c = Number(v.unit_cost || 0); if (!(q > 0) || !(c >= 0)) { toast("warn", "Enter a positive quantity and non-negative cost"); return false; }
        try { api.must(await api.sb.from("book_acquisitions").insert({ purchase_date: v.purchase_date, supplier: v.supplier, invoice_no: v.invoice_no, title: v.title, author: v.author, isbn: v.isbn, quantity: q, unit_cost: c, currency_code: v.currency_code, notes: v.notes })); await api.log("Catalogue", "Acquisition added", `${v.title} × ${q}`); toast("ok", "Entry saved"); m.close(); load(); } catch (e) { toast("err", "Could not save", e.message); return false; }
      } }] });
    $("#a-export", view).onclick = () => downloadCSV(`acquisitions_${todayISO()}.csv`, ["Date", "Supplier", "Invoice", "Title", "Author", "ISBN", "Quantity", "Unit cost", "Currency", "Notes"], rows.map((r) => [r.purchase_date, r.supplier, r.invoice_no, r.title, r.author, r.isbn, r.quantity, r.unit_cost, r.currency_code, r.notes]));
    await load();
  },
};
