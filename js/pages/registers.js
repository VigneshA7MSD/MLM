import { store } from "../store.js";
import { $, $$, esc, icon, toast, errMsg, modal, badge, tableHTML, fmtDate, todayISO, diffDays, html, formHTML, readForm, validateForm, confirmBox } from "../ui.js";
import { CURRENCY_OPTIONS, money, logActivity, byClass } from "../logic.js";
import { renderCrud, changed } from "./crud.js";

// ---------------------------------------------------------------- non-accessioned holdings
export const nonAccessioned = {
  id: "nonacc", title: "Gift / Specimen / Reference", icon: "archive", section: "Registers",
  render: (ctx) => renderCrud(ctx, {
    table: "non_accessioned_holdings", key: "id", noun: "holding", title: "Non-accessioned holdings register", subtitle: "Gift books, specimen copies and reference books with their own register numbers. No accession number is generated or consumed.", addLabel: "Add holding", logCategory: "Catalogue", size: "lg",
    order: [["register_no", true]], labelKey: "register_no", searchKeys: ["register_no", "title", "author", "holding_type", "donor_supplier", "shelf_location", "isbn"],
    columns: [{ label: "Register no.", key: "register_no", render: (r) => `<b>${esc(r.register_no)}</b>` }, { label: "Title", key: "title" }, { label: "Type", key: "holding_type", render: (r) => badge(r.holding_type, { "Gift Book": "ok", "Specimen Copy": "warn", "Reference Book": "info" }[r.holding_type]), csv: (r) => r.holding_type },
      { label: "Author", key: "author" }, { label: "Qty", key: "quantity", cls: "num" }, { label: "Donor / supplier", key: "donor_supplier" }, { label: "Received", render: (r) => esc(fmtDate(r.received_date)), csv: (r) => r.received_date }, { label: "Shelf", key: "shelf_location" }, { label: "Status", key: "status" }],
    fields: [{ name: "register_no", label: "Register no.", required: true, help: "Must be unique" }, { name: "holding_type", label: "Holding type", type: "select", options: ["Gift Book", "Specimen Copy", "Reference Book"] }, { name: "title", label: "Title", required: true, span: 2 }, { name: "author", label: "Author" }, { name: "publisher", label: "Publisher" },
      { name: "publication_year", label: "Publication year" }, { name: "isbn", label: "ISBN" }, { name: "classification_no", label: "Classification no." }, { name: "shelf_location", label: "Shelf location" }, { name: "quantity", label: "Quantity", type: "number", min: 1, default: 1 }, { name: "donor_supplier", label: "Donor / supplier" },
      { name: "received_date", label: "Received date", type: "date" }, { name: "status", label: "Status", type: "select", options: ["Available", "Withdrawn", "Damaged", "Lost"], default: "Available" }, { name: "remarks", label: "Remarks", type: "textarea", span: 2 }],
    fromForm: (v) => ({ ...v, quantity: Math.max(1, Math.round(+v.quantity || 1)) }),
    extraFilters: () => `<select data-filter id="f-ht" aria-label="Filter by type" style="width:auto"><option value="">All types</option><option>Gift Book</option><option>Specimen Copy</option><option>Reference Book</option></select>`,
    filterFn: (r, root) => { const v = root.querySelector("#f-ht")?.value; return !v || r.holding_type === v; },
  }),
};

// ---------------------------------------------------------------- magazines
const FREQ = ["Daily", "Weekly", "Fortnightly", "Biweekly", "Monthly", "Quarterly", "Half-yearly", "Annually", "Yearly", "Irregular", "Custom"];
export const magazines = {
  id: "magazines", title: "Magazines", icon: "mag", section: "Registers",
  render: (ctx) => renderCrud(ctx, {
    table: "magazine_subscriptions", key: "id", noun: "subscription", title: "Magazine & periodical subscriptions", subtitle: "Serial-numbered subscriptions with renewal reminders and an issue-receipt register.", addLabel: "New subscription", logCategory: "Catalogue", size: "lg",
    order: [["serial_no", true]], labelKey: "serial_no", searchKeys: ["serial_no", "title", "publisher", "supplier", "frequency", "status", "subscription_no"],
    columns: [{ label: "Serial", key: "serial_no", render: (r) => `<b>${esc(r.serial_no)}</b>` }, { label: "Title", key: "title" }, { label: "Frequency", render: (r) => esc(r.frequency === "Custom" ? r.custom_frequency || "Custom" : r.frequency), csv: (r) => r.frequency },
      { label: "Supplier", key: "supplier" }, { label: "Cost", cls: "num", render: (r) => esc(money(r.cost, r.currency_code)), csv: (r) => r.cost },
      { label: "Renewal due", render: (r) => { if (!r.renewal_due) return ""; const d = diffDays(r.renewal_due, todayISO()); return `${esc(fmtDate(r.renewal_due))} ${r.status === "Active" ? (d < 0 ? badge("Overdue", "bad") : d <= 30 ? badge(d + "d left", "warn") : "") : ""}`; }, csv: (r) => r.renewal_due }, { label: "Status", render: (r) => badge(r.status, r.status === "Active" ? "ok" : "neutral"), csv: (r) => r.status }],
    fields: [{ name: "serial_no", label: "Serial no.", required: true, help: "Must be unique" }, { name: "publication_type", label: "Type", type: "select", options: ["Magazine", "Journal", "Newspaper", "Periodical"] }, { name: "title", label: "Title", required: true, span: 2 }, { name: "publisher", label: "Publisher" }, { name: "supplier", label: "Supplier / agent" },
      { name: "frequency", label: "Frequency", type: "select", options: FREQ, default: "Monthly" }, { name: "custom_frequency", label: "Custom frequency", help: "Only if Frequency = Custom" }, { name: "language", label: "Language" }, { name: "subscription_no", label: "Subscription no." },
      { name: "cost", label: "Cost", type: "number", step: "0.01", min: 0, default: 0 }, { name: "currency_code", label: "Currency", type: "select", options: CURRENCY_OPTIONS, default: "INR" }, { name: "start_date", label: "Start date", type: "date" }, { name: "end_date", label: "End date", type: "date" }, { name: "renewal_due", label: "Renewal due", type: "date" },
      { name: "status", label: "Status", type: "select", options: ["Active", "Expired", "Cancelled", "On hold"] }, { name: "contact_person", label: "Contact person" }, { name: "phone", label: "Phone", type: "tel" }, { name: "email", label: "Email", type: "email" }, { name: "delivery_address", label: "Delivery address", type: "textarea", span: 2 }, { name: "notes", label: "Notes", type: "textarea", span: 2 }],
    fromForm: (v) => ({ ...v, cost: Math.max(0, +v.cost || 0) }),
    beforeSave: (v) => { if (v.frequency === "Custom" && !v.custom_frequency) throw new Error("Describe the custom frequency."); if (v.start_date && v.end_date && v.end_date < v.start_date) throw new Error("End date cannot be before the start date."); },
    beforeDelete: async (r) => ((await store.list("magazine_receipts", { eq: { subscription_id: r.id }, limit: 1 })).length ? "Delete the issue receipts of this subscription first (or set its status to Cancelled)." : ""),
    rowActions: (r) => `<button class="btn sm" data-act="rcpt">${icon("file", 14)} Issues</button> `,
    onRowAction: (e, rec) => receipts(rec),
    summary: (rows) => { const act = rows.filter((r) => r.status === "Active"); const soon = act.filter((r) => r.renewal_due && diffDays(r.renewal_due, todayISO()) <= 30).length; return `<div class="kpi glass"><div class="ico">${icon("mag", 20)}</div><b>${act.length}</b><span>Active subscriptions</span></div><div class="kpi glass" style="--k:#f5a524"><div class="ico">${icon("alert", 20)}</div><b>${soon}</b><span>Renewals within 30 days</span></div>`; },
  }),
};
async function receipts(sub) {
  const body = html(`<div class="stack"><div id="rc-list"></div><hr style="border:0;border-top:1px solid var(--stroke);width:100%"><h4>Record a received issue</h4>${formHTML([{ name: "issue_serial", label: "Issue serial / number", required: true, placeholder: "e.g. Vol 12 No 5" }, { name: "issue_date", label: "Issue date", type: "date" }, { name: "received_date", label: "Received on", type: "date", default: todayISO() }, { name: "quantity", label: "Copies", type: "number", min: 1, default: 1 }, { name: "remarks", label: "Remarks", span: 2 }])}</div>`);
  const fields = [{ name: "issue_serial", required: true, label: "Issue serial" }, { name: "issue_date" }, { name: "received_date" }, { name: "quantity", type: "number" }, { name: "remarks" }]; const form = $("form", body); form.onsubmit = (e) => e.preventDefault();
  const draw = async () => { const rows = await store.list("magazine_receipts", { eq: { subscription_id: sub.id }, order: [["received_date", false]] }); $("#rc-list", body).innerHTML = tableHTML([{ label: "Issue", key: "issue_serial", render: (r) => `<b>${esc(r.issue_serial)}</b>` }, { label: "Issue date", render: (r) => esc(fmtDate(r.issue_date)) }, { label: "Received", render: (r) => esc(fmtDate(r.received_date)) }, { label: "Copies", key: "quantity", cls: "num" }, { label: "Remarks", key: "remarks" }], rows, { empty: "No issues received yet.", actions: (r) => `<button class="icon-btn sm" data-d="${r.id}" aria-label="Delete">${icon("trash", 14)}</button>` }); };
  body.addEventListener("click", async (e) => { const b = e.target.closest("[data-d]"); if (b && (await confirmBox("Delete this receipt entry?", { okLabel: "Delete" }))) { await store.remove("magazine_receipts", { id: +b.dataset.d }); draw(); } });
  modal({ title: `Issues received — ${sub.title}`, body, size: "lg", actions: [{ label: "Close" }, { label: "Add receipt", kind: "primary", keepOpen: true, onClick: async () => {
    try { validateForm(form, fields); const v = readForm(form, fields); await store.insert("magazine_receipts", { ...v, subscription_id: sub.id, quantity: Math.max(1, Math.round(+v.quantity || 1)) }); await logActivity("Catalogue", "Magazine issue received", `${sub.serial_no} • ${v.issue_serial}`); toast("Issue recorded."); form.elements.issue_serial.value = ""; draw(); } catch (x) { toast(errMsg(x), x.code === "23505" ? "warn" : "err"); } return false;
  } }] }); draw();
}

// ---------------------------------------------------------------- student lifecycle
const EVENTS = ["Student", "Promotion", "Drop Out", "Completed"];
async function recordEvent(m, ev) {
  if (!EVENTS.includes(ev.event_type)) throw new Error("Invalid student event.");
  await store.insert("student_status_history", { member_id: m.member_id, ...ev, event_date: ev.event_date || todayISO() });
  await store.update("members", { member_id: m.member_id }, { student_status: ev.event_type, academic_year: ev.academic_year || m.academic_year || "", class_section: ev.to_class || m.class_section, active: !["Drop Out", "Completed"].includes(ev.event_type) });
}
export const lifecycle = {
  id: "lifecycle", title: "Student Lifecycle", icon: "grad", section: "Registers",
  async render({ root }) {
    root.insertAdjacentHTML("beforeend", `<div class="page-head"><div><h2>Student status &amp; promotion history</h2><p>Append-only history of Promotion, Drop Out and Completed events. Drop Out and Completed make the member inactive; the history is always kept.</p></div><div class="toolbar no-print"><button class="btn" id="lc-bulk">${icon("users", 18)} Promote a class</button><button class="btn primary" id="lc-add">${icon("plus", 18)} Record event</button></div></div>
      <section class="glass card"><div class="toolbar" style="margin-bottom:14px"><div class="searchbox"><span>${icon("search", 18)}</span><input id="lc-q" type="search" placeholder="Search student, class, event…"></div><span class="muted" id="lc-n"></span></div><div id="lc-t"></div></section>`);
    let students = [], hist = [];
    const load = async () => { students = await store.list("members", { eq: { member_type: "Student" }, order: [["member_id", true]] }); hist = await store.list("student_status_history", { order: [["id", false]] }); draw(); };
    const draw = () => { const q = $("#lc-q", root).value.trim().toLowerCase(); const nm = Object.fromEntries(students.map((s) => [s.member_id, s.full_name]));
      const rows = hist.map((h) => ({ ...h, name: nm[h.member_id] || "" })).filter((h) => !q || [h.member_id, h.name, h.event_type, h.from_class, h.to_class, h.academic_year].join(" ").toLowerCase().includes(q)); $("#lc-n", root).textContent = `${rows.length} events`;
      $("#lc-t", root).innerHTML = tableHTML([{ label: "Date", render: (r) => esc(fmtDate(r.event_date)) }, { label: "Student", render: (r) => `<b>${esc(r.name)}</b> <span class="muted">${esc(r.member_id)}</span>` }, { label: "Event", render: (r) => badge(r.event_type, { Promotion: "ok", "Drop Out": "bad", Completed: "info", Student: "neutral" }[r.event_type]) }, { label: "Academic year", key: "academic_year" }, { label: "From", key: "from_class" }, { label: "To", key: "to_class" }, { label: "Remarks", key: "remarks" }], rows, { empty: "No lifecycle events recorded yet." }); };
    $("#lc-q", root).addEventListener("input", draw);
    const classes = () => [...new Set(students.map((s) => (s.class_section || "").trim()).filter(Boolean))].sort(byClass);
    $("#lc-add", root).onclick = () => {
      const fields = [{ name: "student", label: "Student", required: true, span: 2, list: students.map((s) => `${s.member_id} • ${s.full_name}`) }, { name: "event_type", label: "Event", type: "select", options: EVENTS, default: "Promotion" }, { name: "event_date", label: "Event date", type: "date", default: todayISO() }, { name: "academic_year", label: "Academic year", placeholder: "2026-27" }, { name: "to_class", label: "New class (promotion)", list: classes() }, { name: "remarks", label: "Remarks", span: 2 }];
      const body = html(`<div>${formHTML(fields)}</div>`); const form = $("form", body); form.onsubmit = (e) => e.preventDefault();
      modal({ title: "Record student event", body, actions: [{ label: "Cancel" }, { label: "Save event", kind: "primary", onClick: async () => {
        validateForm(form, fields); const v = readForm(form, fields); const id = v.student.split(" • ")[0]; const m = students.find((s) => s.member_id === id); if (!m) throw new Error("Choose a student from the list.");
        if (v.event_type === "Promotion" && !v.to_class) throw new Error("Enter the new class for a promotion.");
        await recordEvent(m, { event_type: v.event_type, academic_year: v.academic_year, from_class: m.class_section, to_class: v.event_type === "Promotion" ? v.to_class : "", event_date: v.event_date, remarks: v.remarks });
        await logActivity("Members", `Student ${v.event_type}`, `${id} ${v.academic_year}`); toast("Event recorded."); changed(); await load();
      } }] });
    };
    $("#lc-bulk", root).onclick = () => {
      const fields = [{ name: "from", label: "Promote class", required: true, list: classes() }, { name: "to", label: "To class", required: true }, { name: "academic_year", label: "Academic year", required: true, placeholder: "2026-27" }, { name: "event_date", label: "Date", type: "date", default: todayISO() }];
      const body = html(`<div>${formHTML(fields)}<p class="muted" style="margin-top:12px;font-size:.85rem">Every <b>active</b> student in the source class gets a Promotion event and moves to the new class.</p></div>`); const form = $("form", body); form.onsubmit = (e) => e.preventDefault();
      modal({ title: "Promote a whole class", size: "sm", body, actions: [{ label: "Cancel" }, { label: "Promote", kind: "primary", onClick: async () => {
        validateForm(form, fields); const v = readForm(form, fields); const group = students.filter((s) => s.active && (s.class_section || "").trim() === v.from); if (!group.length) throw new Error(`No active students found in ${v.from}.`);
        if (!(await confirmBox(`Promote ${group.length} students from ${v.from} to ${v.to}?`, { okLabel: "Promote", kind: "primary", title: "Confirm promotion" }))) return false;
        for (const m of group) await recordEvent(m, { event_type: "Promotion", academic_year: v.academic_year, from_class: v.from, to_class: v.to, event_date: v.event_date, remarks: "Bulk class promotion" });
        await logActivity("Members", "Class promoted", `${v.from} → ${v.to} (${group.length} students) ${v.academic_year}`); toast(`${group.length} students promoted to ${v.to}.`); changed(); await load();
      } }] });
    };
    await load();
  },
};
