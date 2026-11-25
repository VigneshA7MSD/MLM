import * as api from "../api.js";
import { $, esc, icon, fmtDate, money, tableHtml, badge, toast, modal, formHtml, readForm, validateForm, todayISO, downloadCSV, debounce } from "../ui.js";
import { pageHead, PAYMENT_METHODS } from "./shared.js";

export default {
  subtitle: "Overdue charges, lost/damaged compensation and payments",
  async mount(view) {
    const st = { only: "outstanding", q: "" };
    view.innerHTML = pageHead("Fines & collections", "Overdue charges accrue automatically using the Student/Staff daily rates in Settings.",
      `<button class="btn" id="f-export">${icon("download", 17)} Export</button><button class="btn primary" id="f-add">${icon("plus", 17)} Add charge</button>`) +
      `<div class="metrics" style="grid-template-columns:repeat(3,minmax(0,1fr))" id="f-metrics"></div>
      <div class="glass card"><div class="toolbar"><div class="grow"><input type="search" id="f-q" placeholder="Search member, ID or description…"></div><select id="f-only"><option value="outstanding">Outstanding only</option><option value="all">All charges</option></select></div><div id="f-table"><div class="spinner"></div></div></div>
      <div class="glass card"><h3>Payment history</h3><div id="p-table"></div></div>`;
    let rows = [];
    async function load() {
      try {
        await api.syncFines();
        const charges = await api.fetchAll(() => api.sb.from("fine_charges").select("*").order("id", { ascending: false }));
        const mm = await api.mapBy("members", "member_id", charges.map((c) => c.member_id));
        rows = charges.map((c) => ({ ...c, name: mm.get(c.member_id)?.full_name || "", mtype: mm.get(c.member_id)?.member_type || "", balance: Math.max(0, Number(c.amount) - Number(c.paid_amount)) }));
        const tot = rows.reduce((a, r) => a + Number(r.amount), 0), paid = rows.reduce((a, r) => a + Number(r.paid_amount), 0);
        $("#f-metrics", view).innerHTML = [["Total charged", money(tot), "#7c5cff", "coins"], ["Collected", money(paid), "#22c55e", "check"], ["Outstanding", money(tot - paid), "#f43f5e", "alert"]].map(([l, v, c, ic]) => `<div class="metric glass" style="--tone:${c}"><div class="ico">${icon(ic, 19)}</div><div class="val" style="font-size:22px">${v}</div><div class="lbl">${l}</div></div>`).join("");
        paint();
        const pays = await api.fetchAll(() => api.sb.from("fine_payments").select("*").order("id", { ascending: false }));
        const cm = new Map(rows.map((r) => [r.id, r]));
        $("#p-table", view).innerHTML = tableHtml([{ label: "Payment #", key: "id" }, { label: "Charge #", key: "charge_id" }, { label: "Member", render: (p) => esc(cm.get(p.charge_id)?.name || cm.get(p.charge_id)?.member_id || "") }, { label: "Amount", cls: "right", render: (p) => money(p.amount) }, { label: "Date", render: (p) => fmtDate(p.payment_date) }, { label: "Method", key: "payment_method" }, { label: "Note", key: "receipt_note" }], pays.slice(0, 200), { empty: "No payments recorded yet." });
      } catch (e) { $("#f-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    function paint() {
      const q = st.q.toLowerCase(); const list = rows.filter((r) => (st.only === "all" || r.balance > 0.00001) && (!q || [r.member_id, r.name, r.description, r.charge_type].join(" ").toLowerCase().includes(q)));
      $("#f-table", view).innerHTML = tableHtml([
        { label: "#", key: "id" }, { label: "Member", title: true, render: (r) => `<a href="#/history?id=${encodeURIComponent(r.member_id)}">${esc(r.name)}</a> <small class="muted">${esc(r.member_id)}</small>` },
        { label: "Type", render: (r) => badge(r.charge_type, r.charge_type === "Overdue" ? "warn" : "bad") }, { label: "Description", render: (r) => esc(r.description) },
        { label: "Amount", cls: "right", render: (r) => money(r.amount) }, { label: "Collected", cls: "right", render: (r) => money(r.paid_amount) }, { label: "Balance", cls: "right", render: (r) => `<b>${money(r.balance)}</b>` },
        { label: "Date", render: (r) => fmtDate(String(r.created_at).slice(0, 10)), cls: "nowrap" },
        { label: "", cls: "right", render: (r) => r.balance > 0.00001 ? `<button class="btn sm primary" data-pay="${r.id}">${icon("coins", 15)} Collect</button>` : badge("Paid", "ok") },
      ], list.slice(0, 300), { empty: st.only === "outstanding" ? "🎉 No outstanding fines." : "No charges." });
    }
    $("#f-q", view).addEventListener("input", debounce((e) => { st.q = e.target.value; paint(); }, 200)); $("#f-only", view).onchange = (e) => { st.only = e.target.value; paint(); };
    view.addEventListener("click", (e) => { const b = e.target.closest("[data-pay]"); if (b) collect(rows.find((r) => r.id === Number(b.dataset.pay)), load); });
    $("#f-add", view).onclick = () => addCharge(load);
    $("#f-export", view).onclick = () => downloadCSV(`fines_${todayISO()}.csv`, ["Charge ID", "Member ID", "Name", "Type", "Description", "Amount", "Collected", "Balance", "Date"], rows.map((r) => [r.id, r.member_id, r.name, r.charge_type, r.description, r.amount, r.paid_amount, r.balance, String(r.created_at).slice(0, 10)]));
    await load();
  },
};

function addCharge(done) {
  modal({ title: "Add a charge", size: "sm", body: formHtml([
    { name: "member_id", label: "Member ID", req: true, full: true }, { name: "charge_type", label: "Charge type", type: "select", options: ["Lost book", "Damaged book", "Other"], full: true },
    { name: "amount", label: "Amount", type: "number", req: true, attrs: 'min="0.01" step="0.01"', full: true }, { name: "description", label: "Description / accession number", full: true },
  ]), actions: [{ label: "Cancel" }, { label: "Save charge", cls: "primary", keepOpen: true, onClick: async (m) => {
    if (!validateForm(m.body)) return false; const v = readForm(m.body);
    try {
      if (!(await api.getMember(v.member_id))) throw new Error("Member ID was not found."); const amt = Math.round(Number(v.amount) * 100) / 100; if (!(amt > 0)) throw new Error("Enter an amount greater than zero.");
      api.must(await api.sb.from("fine_charges").insert({ member_id: v.member_id, charge_type: v.charge_type, amount: amt, description: v.description })); await api.log("Fines", "Charge added", `${v.member_id} • ${v.charge_type} • ${amt} • ${v.description}`); toast("ok", "Charge recorded"); m.close(); done();
    } catch (e) { toast("err", "Could not add charge", e.message); return false; }
  } }] });
}
function collect(c, done) {
  if (!c) return; modal({ title: `Collect payment — charge #${c.id}`, size: "sm", body: `<p style="margin-top:0"><b>${esc(c.name)}</b> <small class="muted">${esc(c.member_id)}</small><br>Outstanding: <b>${money(c.balance)}</b></p>` + formHtml([
    { name: "amount", label: "Amount collected", type: "number", req: true, value: c.balance.toFixed(2), attrs: `min="0.01" max="${c.balance}" step="0.01"`, full: true }, { name: "payment_method", label: "Method", type: "select", options: PAYMENT_METHODS, full: true }, { name: "receipt_note", label: "Receipt / note", full: true }]),
    actions: [{ label: "Cancel" }, { label: "Record collection", cls: "ok", keepOpen: true, onClick: async (m) => {
      const v = readForm(m.body); const amt = Math.round(Number(v.amount) * 100) / 100;
      try {
        if (!(amt > 0)) throw new Error("Enter an amount greater than zero."); const { data: fresh } = api.must(await api.sb.from("fine_charges").select("*").eq("id", c.id).single()); const bal = Math.round((Number(fresh.amount) - Number(fresh.paid_amount)) * 100) / 100;
        if (amt > bal + 0.00001) throw new Error(`Collection exceeds the outstanding balance (${money(bal)}).`);
        api.must(await api.sb.from("fine_payments").insert({ charge_id: c.id, amount: amt, payment_date: todayISO(), payment_method: v.payment_method, receipt_note: v.receipt_note }));
        api.must(await api.sb.from("fine_charges").update({ paid_amount: Math.round((Number(fresh.paid_amount) + amt) * 100) / 100 }).eq("id", c.id));
        await api.log("Fines", "Payment collected", `Charge #${c.id} • ${c.member_id} • ${amt} • ${v.payment_method}`); toast("ok", "Payment recorded", `${money(amt)} against charge #${c.id}`); m.close(); done();
      } catch (e) { toast("err", "Could not record payment", e.message); return false; }
    } }] });
}
