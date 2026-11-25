import * as api from "../api.js";
import { $, esc, icon, fmtDateTime, tableHtml, statusBadge, toast, modal, formHtml, readForm, validateForm } from "../ui.js";
import { pageHead } from "./shared.js";
const ST = ["Pending", "Ready", "Fulfilled", "Cancelled", "Expired"];
export default {
  subtitle: "Hold requests from members",
  async mount(view) {
    view.innerHTML = pageHead("Reservations", "Staff-managed hold requests. Set Ready when the book is set aside for collection.", `<button class="btn primary" id="r-new">${icon("plus", 17)} New reservation</button>`) + `<div class="glass card"><div class="toolbar"><select id="r-f"><option value="active">Pending & Ready</option><option value="all">All</option></select></div><div id="r-table"><div class="spinner"></div></div></div>`;
    async function load() {
      try {
        let q = api.sb.from("book_reservations").select("*"); if ($("#r-f", view).value === "active") q = q.in("status", ["Pending", "Ready"]); const rows = api.must(await q.order("requested_at", { ascending: false }).limit(300)).data;
        const [mm, bm] = await Promise.all([api.mapBy("members", "member_id", rows.map((r) => r.member_id)), api.mapBy("books", "accession_no", rows.map((r) => r.accession_no))]);
        $("#r-table", view).innerHTML = tableHtml([{ label: "#", key: "id" }, { label: "Member", title: true, render: (r) => `${esc(mm.get(r.member_id)?.full_name || "")} <small class="muted">${esc(r.member_id)}</small>` }, { label: "Book", render: (r) => `${esc(bm.get(r.accession_no)?.title || "")} <small class="muted">${esc(r.accession_no)}</small>` }, { label: "Requested", render: (r) => fmtDateTime(r.requested_at) }, { label: "Status", render: (r) => statusBadge(r.status) },
          { label: "Update", cls: "right", render: (r) => `<select data-st="${r.id}" aria-label="Status" style="min-width:130px">${ST.map((s) => `<option ${s === r.status ? "selected" : ""}>${s}</option>`).join("")}</select>` }], rows, { empty: "No reservations." });
      } catch (e) { $("#r-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    $("#r-f", view).onchange = load;
    view.addEventListener("change", async (e) => { const s = e.target.closest("[data-st]"); if (!s) return; try { api.must(await api.sb.from("book_reservations").update({ status: s.value, updated_at: new Date().toISOString() }).eq("id", Number(s.dataset.st))); await api.log("Circulation", "Reservation updated", `#${s.dataset.st} → ${s.value}`); toast("ok", "Reservation updated"); load(); } catch (err) { toast("err", "Could not update", err.message); } });
    $("#r-new", view).onclick = () => modal({ title: "New reservation", size: "sm", body: formHtml([{ name: "member_id", label: "Member ID", req: true, full: true }, { name: "accession", label: "Book accession / barcode", req: true, full: true }]), actions: [{ label: "Cancel" }, { label: "Reserve", cls: "primary", keepOpen: true, onClick: async (m) => {
      if (!validateForm(m.body)) return false; const v = readForm(m.body);
      try { const b = await api.resolveBook(v.accession); if (!b) throw new Error("Book not found."); if (!(await api.getMember(v.member_id))) throw new Error("Member not found."); api.must(await api.sb.from("book_reservations").insert({ member_id: v.member_id, accession_no: b.accession_no })); await api.log("Circulation", "Reservation created", `${v.member_id} → ${b.accession_no}`); toast("ok", "Reservation created"); m.close(); load(); } catch (e) { toast("err", "Could not reserve", e.message); return false; }
    } }] });
    await load();
  },
};
