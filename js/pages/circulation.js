import * as api from "../api.js";
import { $, esc, icon, fmtDate, money, tableHtml, statusBadge, badge, toast, todayISO, addDaysISO, confirmDialog, modal, debounce } from "../ui.js";
import { pageHead } from "./shared.js";

export default {
  subtitle: "Scan or type codes — Enter moves you along",
  async mount(view) {
    const loanDays = api.SN("loan_days", 14);
    view.innerHTML = pageHead("Issue / Return", "Barcode scanners type like a keyboard: scan into any highlighted box.") + `
      <div class="grid cols-2">
        <div class="glass card"><h3>${icon("swap", 18)} Issue a book</h3>
          <div class="form">
            <div class="field full"><label for="i-book">Book barcode / accession no.</label><input class="big-input" id="i-book" type="text" autocomplete="off" inputmode="text" autofocus></div>
            <div class="field full"><label for="i-mem">Member ID</label><input class="big-input" id="i-mem" type="text" autocomplete="off"></div>
            <div class="field"><label for="i-issue">Issue date</label><input id="i-issue" type="date" value="${todayISO()}"></div>
            <div class="field"><label for="i-due">Due date</label><input id="i-due" type="date" value="${addDaysISO(loanDays)}"></div>
          </div>
          <div class="inline-info" id="i-info">Scan a book, then a member.</div>
          <button class="btn primary block" id="i-go" style="margin-top:12px">${icon("check", 18)} Issue book</button></div>
        <div class="glass card"><h3>${icon("download", 18)} Return a book</h3>
          <div class="form"><div class="field full"><label for="r-book">Book barcode / accession no.</label><input class="big-input" id="r-book" type="text" autocomplete="off"></div>
            <div class="field full"><label for="r-date">Return date</label><input id="r-date" type="date" value="${todayISO()}"></div></div>
          <div class="inline-info" id="r-info">Scan the returned book.</div>
          <button class="btn ok block" id="r-go" style="margin-top:12px">${icon("check", 18)} Return book</button></div>
      </div>
      <div class="glass card"><h3><span class="grow">Books currently on loan</span><input type="search" id="l-q" placeholder="Filter…" style="width:200px" aria-label="Filter loans"></h3><div id="loans"><div class="spinner"></div></div></div>`;

    const issueDate = $("#i-issue", view), dueDate = $("#i-due", view);
    issueDate.onchange = () => { if (issueDate.value) dueDate.value = addDaysISO(loanDays, issueDate.value); };

    /* live look-ups */
    const infoI = $("#i-info", view);
    const lookIssue = debounce(async () => {
      const bc = $("#i-book", view).value.trim(), mid = $("#i-mem", view).value.trim(); const parts = []; let bad = false;
      try {
        if (bc) { const b = await api.resolveBook(bc); if (!b) { parts.push(`❌ Book “${esc(bc)}” not found`); bad = true; } else { const l = await api.activeLoanFor(b.accession_no); parts.push(`📘 <b>${esc(b.title)}</b> <small class="muted">(${esc(b.accession_no)})</small> — ${l ? badge("Already issued", "bad") : statusBadge(b.status)}`); if (l || b.status !== "Present") bad = true; } }
        if (mid) { const m = await api.getMember(mid); if (!m) { parts.push(`❌ Member “${esc(mid)}” not found`); bad = true; } else { parts.push(`👤 <b>${esc(m.full_name)}</b> <small class="muted">${esc(m.member_type)} ${esc(m.class_section || "")}</small> ${m.active ? "" : badge("Inactive", "bad")}`); if (!m.active) bad = true; } }
      } catch (e) { parts.push(esc(e.message)); bad = true; }
      infoI.className = "inline-info " + (parts.length ? (bad ? "bad" : "ok") : ""); infoI.innerHTML = parts.join("<br>") || "Scan a book, then a member.";
    }, 250);
    $("#i-book", view).addEventListener("input", lookIssue); $("#i-mem", view).addEventListener("input", lookIssue);
    $("#i-book", view).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#i-mem", view).focus(); } });
    $("#i-mem", view).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#i-go", view).click(); } });
    const infoR = $("#r-info", view);
    $("#r-book", view).addEventListener("input", debounce(async (e) => {
      const bc = e.target.value.trim(); if (!bc) { infoR.className = "inline-info"; infoR.textContent = "Scan the returned book."; return; }
      try { const b = await api.resolveBook(bc); if (!b) { infoR.className = "inline-info bad"; infoR.textContent = `Book “${bc}” not found.`; return; } const l = await api.activeLoanFor(b.accession_no);
        if (!l) { infoR.className = "inline-info bad"; infoR.innerHTML = `📘 <b>${esc(b.title)}</b> — no active loan.`; return; } const m = await api.getMember(l.member_id);
        infoR.className = "inline-info ok"; infoR.innerHTML = `📘 <b>${esc(b.title)}</b><br>Borrowed by <b>${esc(m?.full_name || l.member_id)}</b> · due ${fmtDate(l.due_date)} ${l.due_date < todayISO() ? badge("Overdue", "bad") : ""}`;
      } catch (err) { infoR.className = "inline-info bad"; infoR.textContent = err.message; }
    }, 250));
    $("#r-book", view).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#r-go", view).click(); } });

    /* actions */
    $("#i-go", view).onclick = async (ev) => {
      const btn = ev.currentTarget; btn.disabled = true;
      try {
        const r = await api.issueBook({ code: $("#i-book", view).value, memberId: $("#i-mem", view).value, issue: issueDate.value, due: dueDate.value });
        toast("ok", "Book issued", `${r.book.title} → ${r.member.full_name}, due ${fmtDate(r.loan?.due_date || dueDate.value)}`);
        $("#i-book", view).value = ""; $("#i-mem", view).value = ""; issueDate.value = todayISO(); dueDate.value = addDaysISO(loanDays); infoI.className = "inline-info"; infoI.textContent = "Scan a book, then a member."; $("#i-book", view).focus(); await loadLoans();
      } catch (e) { toast("err", "Could not issue book", e.message); } finally { btn.disabled = false; }
    };
    $("#r-go", view).onclick = async (ev) => {
      const btn = ev.currentTarget; btn.disabled = true;
      try {
        const r = await api.returnBook({ code: $("#r-book", view).value, date: $("#r-date", view).value || todayISO() });
        toast(r.fine > 0 ? "warn" : "ok", "Book returned", `${r.book.title}${r.fine > 0 ? ` — overdue fine ${money(r.fine)} recorded` : ""}`);
        $("#r-book", view).value = ""; infoR.className = "inline-info"; infoR.textContent = "Scan the returned book."; $("#r-book", view).focus(); await loadLoans();
      } catch (e) { toast("err", "Could not return book", e.message); } finally { btn.disabled = false; }
    };

    /* active loans */
    let allLoans = [];
    async function loadLoans() {
      try {
        const loans = await api.fetchAll(() => api.sb.from("loans").select("*").is("return_date", null).order("due_date"));
        const [bm, mm] = await Promise.all([api.mapBy("books", "accession_no", loans.map((l) => l.accession_no)), api.mapBy("members", "member_id", loans.map((l) => l.member_id))]);
        allLoans = loans.map((l) => ({ ...l, title: bm.get(l.accession_no)?.title || "", name: mm.get(l.member_id)?.full_name || "" })); paint();
      } catch (e) { $("#loans", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    function paint() {
      const f = $("#l-q", view).value.trim().toLowerCase(); const rows = f ? allLoans.filter((l) => [l.accession_no, l.title, l.member_id, l.name].join(" ").toLowerCase().includes(f)) : allLoans;
      $("#loans", view).innerHTML = tableHtml([
        { label: "Loan #", key: "id" }, { label: "Accession", key: "accession_no", cls: "nowrap" }, { label: "Book", title: true, render: (l) => esc(l.title) },
        { label: "Member", render: (l) => `${esc(l.name)} <small class="muted">${esc(l.member_id)}</small>` }, { label: "Issued", render: (l) => fmtDate(l.issue_date), cls: "nowrap" }, { label: "Due", render: (l) => fmtDate(l.due_date), cls: "nowrap" },
        { label: "Status", render: (l) => statusBadge(l.due_date < todayISO() ? "OVERDUE" : "Issued") }, { label: "By", render: (l) => esc(l.issued_by) },
        { label: "", cls: "right", render: (l) => `<button class="btn sm ok" data-ret="${esc(l.accession_no)}">${icon("check", 15)} Return</button>` },
      ], rows, { empty: "No books are currently on loan." });
    }
    $("#l-q", view).addEventListener("input", paint);
    view.addEventListener("click", async (e) => { const b = e.target.closest("[data-ret]"); if (!b) return; $("#r-book", view).value = b.dataset.ret; $("#r-book", view).dispatchEvent(new Event("input")); $("#r-go", view).click(); });
    await loadLoans();
  },
};
