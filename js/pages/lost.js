import * as api from "../api.js";
import { $, esc, icon, money, fmtDate, tableHtml, statusBadge, toast, modal, formHtml, readForm, validateForm, downloadCSV, todayISO } from "../ui.js";
import { pageHead } from "./shared.js";

export default {
  subtitle: "Track missing, lost and damaged copies and raise compensation",
  async mount(view) {
    view.innerHTML = pageHead("Lost & damaged books", "Marking a book Lost closes any open loan. Optionally raise a compensation charge.", `<button class="btn" id="l-export">${icon("download", 17)} Export</button><button class="btn primary" id="l-mark">${icon("alert", 17)} Change book status</button>`) + `<div class="glass card"><div id="l-table"><div class="spinner"></div></div></div>`;
    let rows = [];
    async function load() {
      try {
        const books = api.must(await api.sb.from("books").select("*").in("status", ["Missing", "Lost", "Damaged"]).order("status").order("accession_no")).data;
        const charges = await api.fetchAll(() => api.sb.from("fine_charges").select("description,amount,paid_amount,charge_type").in("charge_type", ["Lost book", "Damaged book"]).order("id"));
        const loans = books.length ? await api.fetchAll(() => api.sb.from("loans").select("accession_no,member_id,issue_date").in("accession_no", books.map((b) => b.accession_no)).order("id")) : [];
        const mm = await api.mapBy("members", "member_id", loans.map((l) => l.member_id));
        rows = books.map((b) => { const last = loans.filter((l) => l.accession_no === b.accession_no).sort((a, c) => (a.issue_date < c.issue_date ? 1 : -1))[0]; const ch = charges.filter((c) => c.description.includes(b.accession_no));
          return { ...b, last: last ? `${mm.get(last.member_id)?.full_name || last.member_id} (${fmtDate(last.issue_date)})` : "—", charged: ch.reduce((a, c) => a + Number(c.amount), 0), collected: ch.reduce((a, c) => a + Number(c.paid_amount), 0) }; });
        $("#l-table", view).innerHTML = tableHtml([{ label: "Accession", key: "accession_no", cls: "nowrap" }, { label: "Title", title: true, render: (r) => `<b>${esc(r.title)}</b><br><small class="muted">${esc(r.author || "")}</small>` }, { label: "Status", render: (r) => statusBadge(r.status) }, { label: "Shelf", render: (r) => esc(r.shelf_location || "—") }, { label: "Last borrower", render: (r) => esc(r.last) }, { label: "Charged", cls: "right", render: (r) => money(r.charged) }, { label: "Collected", cls: "right", render: (r) => money(r.collected) }, { label: "", cls: "right", render: (r) => `<button class="btn sm" data-fix="${esc(r.accession_no)}">${icon("edit", 15)} Update</button>` }], rows, { empty: "No missing, lost or damaged books. 🎉" });
      } catch (e) { $("#l-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    view.addEventListener("click", (e) => { const b = e.target.closest("[data-fix]"); if (b) markForm(load, b.dataset.fix); });
    $("#l-mark", view).onclick = () => markForm(load);
    $("#l-export", view).onclick = () => downloadCSV(`lost_damaged_${todayISO()}.csv`, ["Accession", "Title", "Author", "Status", "Shelf", "Last borrower", "Charged", "Collected"], rows.map((r) => [r.accession_no, r.title, r.author, r.status, r.shelf_location, r.last, r.charged, r.collected]));
    await load();
  },
};
function markForm(done, acc = "") {
  modal({ title: "Change book status", size: "sm", body: formHtml([
    { name: "accession", label: "Accession / barcode", req: true, value: acc, full: true }, { name: "status", label: "New status", type: "select", options: ["Present", "Missing", "Lost", "Damaged"], full: true, value: acc ? "Present" : "Lost" },
    { name: "member_id", label: "Charge member ID (optional)", full: true, hint: "Only for Lost / Damaged compensation." }, { name: "amount", label: "Compensation amount", type: "number", attrs: 'min="0" step="0.01"', full: true, value: "0" }, { name: "note", label: "Note", full: true }]),
    actions: [{ label: "Cancel" }, { label: "Apply", cls: "primary", keepOpen: true, onClick: async (m) => {
      if (!validateForm(m.body)) return false; const v = readForm(m.body);
      try { const open = await api.markLostDamaged({ accession: v.accession, status: v.status, memberId: v.member_id, amount: v.amount, note: v.note }); toast("ok", "Status updated", open && v.status === "Lost" ? "Open loan was closed as lost." : ""); m.close(); done(); }
      catch (e) { toast("err", "Could not update", e.message); return false; }
    } }] });
}
