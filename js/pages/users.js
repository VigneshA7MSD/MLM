import * as api from "../api.js";
import { $, esc, icon, fmtDateTime, tableHtml, badge, toast, confirmDialog, downloadCSV, todayISO, addDaysISO, debounce } from "../ui.js";
import { pageHead } from "./shared.js";
const CATS = ["Sign-in", "Circulation", "Catalogue", "Members", "Stock", "Reading", "Fines", "Settings", "Backup", "Users", "Reports", "Import"];
export default {
  subtitle: "Approve staff, set roles and review the activity log",
  async mount(view) {
    view.innerHTML = pageHead("Users & activity", "New sign-ups stay inactive until you approve them here. The activity log is append-only.") + `
      <div class="glass card"><h3>${icon("shield", 18)} Staff accounts</h3><div id="u-table"><div class="spinner"></div></div>
        ${!api.state.isDemo ? `<form id="u-add-form" class="form cols-2" style="margin-top:14px">
          <div class="field"><label for="u-add-email">Existing account email</label><input id="u-add-email" type="email" required autocomplete="email"></div>
          <div class="field"><label for="u-add-name">Staff name (optional)</label><input id="u-add-name" type="text" autocomplete="name"></div>
          <div class="field full"><button class="btn primary" type="submit">${icon("plus", 17)} Add staff to this library</button></div>
        </form>` : ""}
        <p class="muted" style="margin-bottom:0">${api.state.isDemo ? "Demo accounts are stored only in this browser." : "Staff must first create an account. Access granted here applies only to this library. To remove sign-in access entirely, delete the user in Supabase → Authentication → Users."}</p></div>
      <div class="glass card"><h3>${icon("history", 18)} Activity log</h3><div class="toolbar"><label class="muted">From <input type="date" id="a-from" value="${addDaysISO(-7)}"></label><label class="muted">To <input type="date" id="a-to" value="${todayISO()}"></label><select id="a-cat"><option value="">All categories</option>${CATS.map((c) => `<option>${c}</option>`).join("")}</select><input type="search" id="a-q" placeholder="Search…" style="width:180px"><button class="btn sm" id="a-csv">${icon("download", 15)} CSV</button></div><div id="a-table"><div class="spinner"></div></div></div>`;
    async function loadUsers() {
      try {
        const rows = api.must(await api.sb.from("profiles").select("*").order("created_at")).data; const me = api.state.profile.id;
        $("#u-table", view).innerHTML = tableHtml([{ label: "Name", title: true, render: (u) => `<b>${esc(u.full_name || u.username)}</b><br><small class="muted">${esc(u.email)}</small>` }, { label: "Role", render: (u) => `<select data-role="${u.id}" ${u.id === me ? "disabled" : ""}><option ${u.role === "Administrator" ? "selected" : ""}>Administrator</option><option ${u.role === "Librarian" ? "selected" : ""}>Librarian</option></select>` }, { label: "Status", render: (u) => u.active ? badge("Active", "ok") : badge("Pending approval", "warn") }, { label: "Created", render: (u) => fmtDateTime(u.created_at) },
          { label: "", cls: "right", render: (u) => u.id === me ? '<span class="muted">You</span>' : `<button class="btn sm ${u.active ? "" : "ok"}" data-act="${u.id}" data-on="${u.active ? 0 : 1}">${u.active ? "Deactivate" : "Approve"}</button>` }], rows, { empty: "No users." });
      } catch (e) { $("#u-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    const addForm = $("#u-add-form", view);
    if (addForm) addForm.onsubmit = async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const email = $("#u-add-email", view).value.trim();
      const fullName = $("#u-add-name", view).value.trim();
      const button = $("button[type=submit]", form);
      button.disabled = true;
      try {
        await api.addLibraryStaff(email, fullName);
        form.reset();
        await loadUsers();
        toast("ok", "Staff added", "The account is pending approval in this library.");
      } catch (error) {
        toast("err", "Could not add staff", error.message);
      } finally {
        button.disabled = false;
      }
    };
    view.addEventListener("click", async (e) => { const b = e.target.closest("[data-act]"); if (!b) return; const on = b.dataset.on === "1"; try { api.must(await api.sb.from("profiles").update({ active: on }).eq("id", b.dataset.act)); await api.log("Users", on ? "User approved" : "User deactivated", b.dataset.act); toast("ok", on ? "User approved" : "User deactivated"); loadUsers(); } catch (err) { toast("err", "Could not update", err.message); } });
    view.addEventListener("change", async (e) => { const s = e.target.closest("[data-role]"); if (!s) return; try { api.must(await api.sb.from("profiles").update({ role: s.value }).eq("id", s.dataset.role)); await api.log("Users", "Role changed", `${s.dataset.role} → ${s.value}`); toast("ok", "Role updated"); } catch (err) { toast("err", "Could not update", err.message); loadUsers(); } });
    let rows = [];
    async function loadLog() {
      try {
        const from = $("#a-from", view).value, to = $("#a-to", view).value; let q = api.sb.from("activity_log").select("*").gte("logged_at", from + "T00:00:00").lt("logged_at", addDaysISO(1, to) + "T00:00:00"); const c = $("#a-cat", view).value; if (c) q = q.eq("category", c); const t = api.safeLike($("#a-q", view).value); if (t) q = q.or(`action.ilike.%${t}%,details.ilike.%${t}%,username.ilike.%${t}%`);
        rows = api.must(await q.order("id", { ascending: false }).limit(1000)).data;
        $("#a-table", view).innerHTML = tableHtml([{ label: "When", render: (r) => fmtDateTime(r.logged_at), cls: "nowrap" }, { label: "User", key: "username" }, { label: "Category", render: (r) => badge(r.category) }, { label: "Action", title: true, key: "action" }, { label: "Details", render: (r) => esc(r.details) }], rows, { empty: "No activity in this range." });
      } catch (e) { $("#a-table", view).innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    }
    ["#a-from", "#a-to", "#a-cat"].forEach((s) => ($(s, view).onchange = loadLog)); $("#a-q", view).addEventListener("input", debounce(loadLog, 300));
    $("#a-csv", view).onclick = () => downloadCSV(`activity_${todayISO()}.csv`, ["When", "User", "Category", "Action", "Details"], rows.map((r) => [r.logged_at, r.username, r.category, r.action, r.details]));
    await Promise.all([loadUsers(), loadLog()]);
  },
};
