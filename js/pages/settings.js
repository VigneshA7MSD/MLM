import * as api from "../api.js";
import { $, esc, icon, toast, confirmDialog, modal, formHtml, readForm, validateForm, downloadFile, pickFile, readText, todayISO } from "../ui.js";
import { pageHead } from "./shared.js";

const TABLES = ["settings", "books", "members", "loans", "fine_charges", "fine_payments", "stock_audits", "stock_audit_scans", "classroom_reading_sessions", "individual_student_reading", "class_timetable", "book_acquisitions", "book_reservations", "non_accessioned_holdings", "student_status_history", "magazine_subscriptions", "magazine_receipts", "activity_log"];
const PK = { settings: "key", books: "accession_no", members: "member_id", class_timetable: "weekday,period_no" };

export default {
  subtitle: "School details, library schemas, fine rates, awards and backup",
  async mount(view) {
    const admin = api.isAdmin(); const S = api.S;
    const libraryRows = () => api.libraries.map((library) => {
      const bootstrap = api.isBootstrapLibrary(library.schema);
      const current = library.schema === api.state.library.schema;
      return `<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line)"><div><b>${esc(library.name)}</b> <code>${esc(library.schema)}</code>${current ? '<small class="muted" style="margin-left:8px">Current</small>' : ""}</div>
        ${admin && !api.state.isDemo ? `<div class="actions"><button type="button" class="btn sm" data-library-rename="${esc(library.schema)}">Rename</button>${!bootstrap && !current ? `<button type="button" class="btn sm danger" data-library-unregister="${esc(library.schema)}">Unregister</button>` : ""}</div>` : ""}</div>`;
    }).join("");
    view.innerHTML = pageHead("Settings & backup", "Rates apply from the next calculation. Backups are plain JSON you can keep anywhere.") + `
      <div class="grid cols-2"><div class="glass card"><h3>${icon("settings", 18)} School & circulation</h3>${formHtml([
        { name: "school_name", label: "School / library name", value: S("school_name", "School Library"), full: true }, { name: "loan_days", label: "Default loan days", type: "number", value: S("loan_days", 14), attrs: 'min="1" max="365"' }, { name: "fine_grace_days", label: "Fine grace days", type: "number", value: S("fine_grace_days", 0), attrs: 'min="0"' },
        { name: "student_daily_fine", label: "Student fine / day", type: "number", value: S("student_daily_fine", 0), attrs: 'min="0" step="0.01"' }, { name: "staff_daily_fine", label: "Staff fine / day", type: "number", value: S("staff_daily_fine", 0), attrs: 'min="0" step="0.01"' }])}</div>
      <div class="glass card"><h3>${icon("star", 18)} Reading programme</h3>${formHtml([
        { name: "monthly_reading_target", label: "Books / student / month", type: "number", value: S("monthly_reading_target", 2), attrs: 'min="1"' }, { name: "academic_year_start_month", label: "Academic year starts (month 1–12)", type: "number", value: S("academic_year_start_month", 4), attrs: 'min="1" max="12"' },
        { name: "award_gold", label: "Gold award (books)", type: "number", value: S("award_gold", 15) }, { name: "award_silver", label: "Silver award", type: "number", value: S("award_silver", 10) }, { name: "award_bronze", label: "Bronze award", type: "number", value: S("award_bronze", 5) }])}</div></div>
      <div class="actions" style="margin-bottom:16px"><button class="btn primary" id="s-save" ${admin ? "" : "disabled"}>${icon("check", 17)} Save settings</button>${admin ? "" : '<span class="muted">Only Administrators can change settings.</span>'}</div>
      <div class="glass card" style="margin-bottom:16px"><h3>${icon("lib", 18)} Libraries</h3>
        <p class="muted" style="margin-top:0">Each library uses a separate PostgreSQL schema. Create and provision the schema, and expose it in Supabase API settings, before registering it here. Renaming changes only its display name; unregistering hides it from login but keeps its schema and data.</p>
        <div id="s-library-list">${libraryRows()}</div>
        ${admin && !api.state.isDemo ? `<form id="s-library-form" class="form cols-2" style="margin-top:14px">
          <div class="field"><label for="sl-name">Library name</label><input id="sl-name" name="library_name" required maxlength="80" autocomplete="off"></div>
          <div class="field"><label for="sl-schema">Existing schema name</label><input id="sl-schema" name="library_schema" required pattern="[a-z][a-z0-9_]{0,62}" title="Use lowercase letters, numbers, and underscores; start with a letter." autocomplete="off"></div>
          <div class="field full"><button class="btn primary" type="submit">${icon("plus", 17)} Register library</button></div>
        </form>` : admin ? '<p class="hint">Library registration is available when connected to Supabase.</p>' : '<p class="hint">Only an Administrator can register libraries.</p>'}
      </div>
      <div class="grid cols-2">
        <div class="glass card"><h3>${icon("db", 18)} Backup & restore</h3><p class="muted" style="margin-top:0">Download a full JSON backup of every table. Restore merges records back (existing IDs are overwritten). Supabase also offers its own daily backups on paid plans.</p>
          <div class="actions"><button class="btn primary" id="s-backup">${icon("download", 17)} Download backup</button><button class="btn danger" id="s-restore" ${admin ? "" : "disabled"}>${icon("upload", 17)} Restore from backup</button></div><div id="s-msg" class="inline-info" style="margin-top:12px">Last backup is not tracked automatically — back up regularly.</div></div>
        <div class="glass card"><h3>${icon("lock", 18)} My account</h3><p class="muted" style="margin-top:0">Signed in as <b>${esc(api.state.profile.email || api.state.profile.username)}</b> (${esc(api.state.profile.role)}).</p><div class="actions"><button class="btn" id="s-pw">${icon("lock", 17)} Change password</button><a class="btn" href="#/catalogue">${icon("globe", 17)} Open public catalogue</a></div>
          ${api.state.isDemo ? `<hr style="border:0;border-top:1px solid var(--line);margin:16px 0"><p class="muted">Demo mode keeps sample data in this browser only.</p><button class="btn danger" id="s-reset">Reset demo data</button>` : ""}</div></div>`;
    const libraryForm = $("#s-library-form", view);
    if (libraryForm) libraryForm.onsubmit = async (ev) => {
      ev.preventDefault(); if (!libraryForm.reportValidity()) return;
      const values = readForm(libraryForm); const button = $("button[type=submit]", libraryForm);
      button.disabled = true;
      try {
        const library = await api.registerLibrary(values.library_name, values.library_schema);
        $("#s-library-list", view).innerHTML = libraryRows();
        libraryForm.reset();
        await api.log("Libraries", "Library registered", `${library.name} (${library.schema})`);
        toast("ok", "Library registered", "It is now available in the sign-in library selector.");
      } catch (e) { toast("err", "Could not register library", e.message); }
      finally { button.disabled = false; }
    };
    const libraryList = $("#s-library-list", view);
    libraryList.onclick = async (ev) => {
      const renameButton = ev.target.closest("[data-library-rename]");
      if (renameButton) {
        const schema = renameButton.dataset.libraryRename;
        const library = api.libraries.find((item) => item.schema === schema);
        modal({ title: "Rename library", size: "sm", body: formHtml([{ name: "library_name", label: "Library name", value: library.name, req: true, full: true, attrs: 'maxlength="80"' }]), actions: [
          { label: "Cancel" },
          { label: "Save", cls: "primary", keepOpen: true, onClick: async (m) => {
            if (!validateForm(m.body)) return false;
            try {
              const renamed = await api.renameLibrary(schema, readForm(m.body).library_name);
              libraryList.innerHTML = libraryRows();
              await api.log("Libraries", "Library renamed", `${schema} → ${renamed.name}`);
              toast("ok", "Library renamed"); m.close();
            } catch (e) { toast("err", "Could not rename library", e.message); return false; }
          } },
        ] });
        return;
      }
      const unregisterButton = ev.target.closest("[data-library-unregister]");
      if (!unregisterButton) return;
      const schema = unregisterButton.dataset.libraryUnregister;
      const library = api.libraries.find((item) => item.schema === schema);
      if (!(await confirmDialog(`Unregister ${library.name} (${schema}) from the login selector? Its schema and all records will remain unchanged. You can register it again later.`, { title: "Unregister library", okLabel: "Unregister" }))) return;
      unregisterButton.disabled = true;
      try {
        await api.unregisterLibrary(schema);
        libraryList.innerHTML = libraryRows();
        await api.log("Libraries", "Library unregistered", `${library.name} (${schema}); data retained`);
        toast("ok", "Library unregistered", "Its schema and data were kept.");
      } catch (e) { toast("err", "Could not unregister library", e.message); }
      finally { unregisterButton.disabled = false; }
    };
    const forms = view.querySelectorAll(".form");
    $("#s-save", view).onclick = async () => {
      const v = Object.assign({}, ...[...forms].map((f) => readForm(f)));
      const num = (k, min = 0, max = Infinity) => { const n = Number(v[k]); if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${k.replace(/_/g, " ")} must be between ${min} and ${max === Infinity ? "∞" : max}.`); return n; };
      try {
        if (!v.school_name) throw new Error("School name is required."); const o = { school_name: v.school_name, loan_days: num("loan_days", 1, 365), fine_grace_days: num("fine_grace_days"), student_daily_fine: num("student_daily_fine"), staff_daily_fine: num("staff_daily_fine"), monthly_reading_target: num("monthly_reading_target", 1), academic_year_start_month: num("academic_year_start_month", 1, 12), award_gold: num("award_gold", 1), award_silver: num("award_silver", 1), award_bronze: num("award_bronze", 1) };
        if (!(o.award_gold > o.award_silver && o.award_silver > o.award_bronze)) throw new Error("Award thresholds must satisfy Gold > Silver > Bronze.");
        await api.saveSettings(o); await api.log("Settings", "Settings saved", ""); const sn = document.getElementById("school-name"); if (sn) sn.textContent = api.state.schoolName; toast("ok", "Settings saved");
      } catch (e) { toast("err", "Could not save", e.message); }
    };
    $("#s-backup", view).onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true; const msg = $("#s-msg", view);
      try { const dump = { app: "School Library Manager Web", version: "2.3.0-web", created: new Date().toISOString(), tables: {} };
        for (const t of TABLES) { msg.textContent = `Reading ${t}…`; dump.tables[t] = await api.fetchAll(() => api.sb.from(t).select("*").order(PK[t]?.split(",")[0] || "id")); }
        downloadFile(`library_backup_${todayISO()}.json`, JSON.stringify(dump), "application/json"); await api.log("Backup", "Backup downloaded", Object.entries(dump.tables).map(([k, v]) => `${k}:${v.length}`).join(" ")); msg.className = "inline-info ok"; msg.textContent = `Backup downloaded on ${todayISO()} — ${Object.values(dump.tables).reduce((a, r) => a + r.length, 0)} records.`; toast("ok", "Backup downloaded");
      } catch (e) { msg.className = "inline-info bad"; msg.textContent = e.message; toast("err", "Backup failed", e.message); } finally { b.disabled = false; }
    };
    $("#s-restore", view).onclick = async () => {
      const f = await pickFile(".json,application/json"); if (!f) return;
      try {
        const dump = JSON.parse(await readText(f)); if (!dump.tables) throw new Error("This is not a School Library Manager backup file.");
        const n = Object.values(dump.tables).reduce((a, r) => a + r.length, 0);
        if (!(await confirmDialog(`Restore ${n} records from “${f.name}” (created ${dump.created || "unknown"})? Records with the same ID will be overwritten. This cannot be undone — download a backup first.`, { title: "Restore backup", okLabel: "Restore", danger: true }))) return;
        const msg = $("#s-msg", view); const errs = [];
        for (const t of TABLES) { const rows = dump.tables[t] || []; for (let i = 0; i < rows.length; i += 200) { msg.textContent = `Restoring ${t} ${i}/${rows.length}…`; const r = await api.sb.from(t).upsert(rows.slice(i, i + 200), { onConflict: PK[t] || "id" }); if (r.error) errs.push(`${t}: ${api.friendly(r.error)}`); } }
        await api.sb.rpc("restore_fix_sequences"); await api.loadSettings(); await api.log("Backup", "Backup restored", f.name);
        msg.className = "inline-info " + (errs.length ? "bad" : "ok"); msg.innerHTML = errs.length ? `Restored with ${errs.length} problem(s):<br>${errs.slice(0, 6).map(esc).join("<br>")}` : `Restored ${n} records.`; toast(errs.length ? "warn" : "ok", "Restore finished");
      } catch (e) { toast("err", "Restore failed", e.message); }
    };
    $("#s-pw", view).onclick = () => modal({ title: "Change password", size: "sm", body: formHtml([{ name: "pw", label: "New password", type: "password", req: true, full: true, hint: "At least 6 characters" }, { name: "pw2", label: "Confirm", type: "password", req: true, full: true }]), actions: [{ label: "Cancel" }, { label: "Update", cls: "primary", keepOpen: true, onClick: async (m) => { if (!validateForm(m.body)) return false; const v = readForm(m.body); if (v.pw.length < 6) { toast("warn", "Password too short"); return false; } if (v.pw !== v.pw2) { toast("warn", "Passwords do not match"); return false; } const { error } = await api.sb.auth.updateUser({ password: v.pw }); if (error) { toast("err", "Could not update", error.message); return false; } await api.log("Users", "Password changed", ""); toast("ok", "Password updated"); } }] });
    $("#s-reset", view)?.addEventListener("click", async () => { if (await confirmDialog("Erase all demo changes and restore the original sample data?", { danger: true, okLabel: "Reset" })) { (await import("../supabase-mock.js")).resetDemo(); location.hash = ""; location.reload(); } });
  },
};
