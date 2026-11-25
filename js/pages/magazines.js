import * as api from "../api.js";
import { $, esc, icon, fmtDate, money, tableHtml, statusBadge, badge, toast, modal, confirmDialog, formHtml, readForm, validateForm, downloadCSV, todayISO, daysBetween } from "../ui.js";
import { CURRENCIES } from "../currencies.js";
import { pageHead } from "./shared.js";
const FREQ = ["Daily", "Weekly", "Fortnightly", "Biweekly", "Monthly", "Quarterly", "Half-yearly", "Annually", "Yearly", "Irregular", "Custom"];
export default {
  subtitle: "Periodical subscriptions, renewals and issue receipts",
  async mount(view) {
    view.innerHTML = pageHead("Magazines & periodicals", "Each subscription has a unique serial number; each received issue has a unique issue serial.", `<button class="btn" id="g-export">${icon("download", 17)} Export</button><button class="btn primary" id="g-new">${icon("plus", 17)} New subscription</button>`) + `<div class="glass card"><div id="g-table"><div class="spinner"></div></div></div>`;
    let rows = [];
    async function load() {
      try {
        rows = api.must(await api.sb.from("magazine_subscriptions").select("*").order("serial_no")).data; const rc = await api.fetchAll(() => api.sb.from("magazine_receipts").select("subscription_id").order("id")); const cnt = {}; rc.forEach((r) => (cnt[r.subscription_id] = (cnt[r.subscription_id] || 0) + 1));
        $("#g-table", view).innerHTML = tableHtml([{ label: "Serial", key: "serial_no", cls: "nowrap" }, { label: "Title", title: true, render: (r) => `<b>${esc(r.title)}</b><br><small class="muted">${esc(r.publisher)}${r.supplier ? " · via " + esc(r.supplier) : ""}</small>` }, { label: "Frequency", render: (r) => esc(r.frequency === "Custom" ? r.custom_frequency || "Custom" : r.frequency) }, { label: "Cost", cls: "right", render: (r) => money(r.cost, r.currency_code) },
          { label: "Valid until", render: (r) => fmtDate(r.end_date) || "—" }, { label: "Renewal due", render: (r) => { const d = r.renewal_due; if (!d) return "—"; const n = daysBetween(todayISO(), d); return fmtDate(d) + (r.status === "Active" && n <= 30 ? " " + badge(n < 0 ? "overdue" : `${n}d`, n < 0 ? "bad" : "warn") : ""); } },
          { label: "Issues", render: (r) => cnt[r.id] || 0 }, { label: "Status", render: (r) => statusBadge(r.status) },
          { label: "", cls: "right", render: (r) => `<div class="row-actions"><button class="btn sm" data-rc="${r.id}">${icon("file", 15)} Issues</button><button class="btn sm" data-edit="${r.id}">${icon("edit", 15)}</button><button class="btn sm danger" data-del="${r.id}">${icon("trash", 15)}</button></div>` }], rows, { empty: "No subscriptions yet." });
      } catch (e) { $("#g-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    view.addEventListener("click", async (e) => { const ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]"), rc = e.target.closest("[data-rc]");
      if (ed) form(rows.find((r) => r.id === Number(ed.dataset.edit)), load); if (rc) receipts(rows.find((r) => r.id === Number(rc.dataset.rc)), load);
      if (del && (await confirmDialog("Delete this subscription and all its issue receipts?", { danger: true, okLabel: "Delete" }))) { try { api.must(await api.sb.from("magazine_subscriptions").delete().eq("id", Number(del.dataset.del))); await api.log("Catalogue", "Subscription deleted", del.dataset.del); toast("ok", "Deleted"); load(); } catch (err) { toast("err", "Could not delete", err.message); } } });
    $("#g-new", view).onclick = () => form(null, load);
    $("#g-export", view).onclick = () => downloadCSV(`magazines_${todayISO()}.csv`, ["Serial", "Title", "Type", "Publisher", "Supplier", "Frequency", "Subscription no", "Cost", "Currency", "Start", "End", "Renewal due", "Status", "Contact", "Phone", "Email"], rows.map((r) => [r.serial_no, r.title, r.publication_type, r.publisher, r.supplier, r.frequency === "Custom" ? r.custom_frequency : r.frequency, r.subscription_no, r.cost, r.currency_code, r.start_date, r.end_date, r.renewal_due, r.status, r.contact_person, r.phone, r.email]));
    await load();
  },
};
function form(r, done) {
  const edit = !!r; r = r || { frequency: "Monthly", publication_type: "Magazine", currency_code: "INR", status: "Active", cost: 0, start_date: todayISO() };
  modal({ title: edit ? `Edit ${r.serial_no}` : "New subscription", size: "lg", body: formHtml([
    { name: "serial_no", label: "Serial no.", req: true, value: r.serial_no, attrs: edit ? "readonly" : "" }, { name: "publication_type", label: "Type", type: "select", options: ["Magazine", "Newspaper", "Journal", "Periodical"], value: r.publication_type },
    { name: "title", label: "Title", req: true, value: r.title, full: true }, { name: "publisher", label: "Publisher", value: r.publisher }, { name: "supplier", label: "Supplier / agent", value: r.supplier },
    { name: "frequency", label: "Frequency", type: "select", options: FREQ, value: r.frequency }, { name: "custom_frequency", label: "Custom frequency", value: r.custom_frequency, hint: "Used when Frequency = Custom" },
    { name: "language", label: "Language", value: r.language }, { name: "subscription_no", label: "Subscription no.", value: r.subscription_no },
    { name: "cost", label: "Cost", type: "number", value: r.cost, attrs: 'min="0" step="0.01"' }, { name: "currency_code", label: "Currency", type: "select", value: r.currency_code, options: CURRENCIES.map((c) => [c[0], `${c[0]} — ${c[1]}`]) },
    { name: "start_date", label: "Start date", type: "date", value: r.start_date }, { name: "end_date", label: "End date", type: "date", value: r.end_date }, { name: "renewal_due", label: "Renewal due", type: "date", value: r.renewal_due },
    { name: "status", label: "Status", type: "select", options: ["Active", "Expired", "Cancelled", "On hold"], value: r.status },
    { name: "contact_person", label: "Contact person", value: r.contact_person }, { name: "phone", label: "Phone", type: "tel", value: r.phone }, { name: "email", label: "Email", type: "email", value: r.email },
    { name: "delivery_address", label: "Delivery address", type: "textarea", value: r.delivery_address, full: true }, { name: "notes", label: "Notes", type: "textarea", value: r.notes, full: true }]),
    actions: [{ label: "Cancel" }, { label: "Save", cls: "primary", keepOpen: true, onClick: async (m) => {
      if (!validateForm(m.body)) return false; const v = readForm(m.body); const cost = Number(v.cost || 0); if (!(cost >= 0)) { toast("warn", "Invalid cost"); return false; }
      const row = { title: v.title, publication_type: v.publication_type, publisher: v.publisher, supplier: v.supplier, frequency: v.frequency, custom_frequency: v.custom_frequency, language: v.language, subscription_no: v.subscription_no, cost, currency_code: v.currency_code, start_date: v.start_date, end_date: v.end_date, renewal_due: v.renewal_due, delivery_address: v.delivery_address, contact_person: v.contact_person, phone: v.phone, email: v.email, status: v.status, notes: v.notes };
      try { if (edit) api.must(await api.sb.from("magazine_subscriptions").update(row).eq("id", r.id)); else api.must(await api.sb.from("magazine_subscriptions").insert({ serial_no: v.serial_no, ...row })); await api.log("Catalogue", edit ? "Subscription updated" : "Subscription added", `${v.serial_no || r.serial_no} • ${v.title}`); toast("ok", "Saved"); m.close(); done(); } catch (e) { toast("err", "Could not save", e.message); return false; }
    } }] });
}
async function receipts(sub, done) {
  const m = modal({ title: `Issues received — ${sub.title}`, size: "lg", body: `<div class="toolbar"><input id="rc-ser" placeholder="Issue serial (e.g. 2026-11)" style="min-width:200px"><input id="rc-date" type="date" value="${todayISO()}" title="Received date"><input id="rc-iss" type="date" title="Issue date"><button class="btn primary" id="rc-add">${icon("plus", 16)} Record issue</button></div><div id="rc-table"><div class="spinner"></div></div>` });
  async function load() {
    const rows = api.must(await api.sb.from("magazine_receipts").select("*").eq("subscription_id", sub.id).order("received_date", { ascending: false })).data;
    $("#rc-table", m.el).innerHTML = tableHtml([{ label: "Issue serial", key: "issue_serial", title: true }, { label: "Issue date", render: (r) => fmtDate(r.issue_date) }, { label: "Received", render: (r) => fmtDate(r.received_date) }, { label: "Qty", key: "quantity" }, { label: "", cls: "right", render: (r) => `<button class="btn sm danger" data-d="${r.id}">${icon("trash", 14)}</button>` }], rows, { empty: "No issues recorded yet." });
  }
  $("#rc-add", m.el).onclick = async () => { const s = $("#rc-ser", m.el).value.trim(); if (!s) return toast("warn", "Enter an issue serial"); try { api.must(await api.sb.from("magazine_receipts").insert({ subscription_id: sub.id, issue_serial: s, issue_date: $("#rc-iss", m.el).value, received_date: $("#rc-date", m.el).value })); await api.log("Catalogue", "Issue received", `${sub.serial_no} • ${s}`); $("#rc-ser", m.el).value = ""; toast("ok", "Issue recorded"); await load(); done(); } catch (e) { toast("err", "Could not record", e.message); } };
  m.el.addEventListener("click", async (e) => { const d = e.target.closest("[data-d]"); if (d && (await confirmDialog("Remove this issue record?", { danger: true }))) { api.must(await api.sb.from("magazine_receipts").delete().eq("id", Number(d.dataset.d))); await load(); done(); } });
  await load();
}
