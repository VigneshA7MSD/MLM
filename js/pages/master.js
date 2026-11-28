import * as api from "../api.js";
import { $, esc, icon, toast } from "../ui.js";

export default {
  async mount(root) {
    document.title = "Master Admin · School Library Manager";
    root.innerHTML = `<div class="auth-screen"><div class="page" style="width:min(1100px,100%);margin:auto">
      <div class="row between"><div><h1>Master Admin</h1><p class="muted">Library overview and Administrator access</p></div><button class="btn" id="master-out">${icon("logout", 17)} Sign out</button></div>
      <div class="glass card"><h3>${icon("lib", 18)} Libraries</h3><div id="master-libraries"><div class="spinner"></div></div></div>
      <div class="glass card"><h3>${icon("shield", 18)} Assign a library Administrator</h3>
        <p class="muted">The account must already exist in Supabase Auth. Assigning access creates or reactivates its Administrator profile in that library only.</p>
        <form id="master-admin-form" class="form cols-2">
          <div class="field"><label for="master-schema">Library</label><select id="master-schema" required></select></div>
          <div class="field"><label for="master-email">Account email</label><input id="master-email" type="email" required autocomplete="email"></div>
          <div class="field full"><button class="btn primary" type="submit">${icon("plus", 17)} Assign Administrator</button></div>
        </form>
      </div>
    </div></div>`;

    async function load() {
      try {
        const libraries = await api.masterLibraryOverview();
        $("#master-schema", root).innerHTML = libraries.map((library) =>
          `<option value="${esc(library.schema_name)}">${esc(library.library_name)} (${esc(library.schema_name)})</option>`).join("");
        $("#master-libraries", root).innerHTML = libraries.length ? `<div class="table-wrap"><table><thead><tr>
          <th>Library</th><th>Staff</th><th>Books</th><th>Members</th><th>Administrators</th>
        </tr></thead><tbody>${libraries.map((library) => {
          const admins = (library.administrators || []).map((admin) => `<div class="row between" style="gap:8px;padding:4px 0">
            <span>${esc(admin.full_name || admin.email)}<small class="muted"> ${esc(admin.email)}${admin.active ? "" : " · inactive"}</small></span>
            <button class="btn sm ${admin.active ? "danger" : "ok"}" data-schema="${esc(library.schema_name)}" data-email="${esc(admin.email)}" data-active="${admin.active ? "0" : "1"}">${admin.active ? "Deactivate" : "Reactivate"}</button>
          </div>`).join("");
          return `<tr><td><b>${esc(library.library_name)}</b><br><code>${esc(library.schema_name)}</code></td>
            <td>${Number(library.active_staff_count)}/${Number(library.staff_count)} active</td>
            <td>${Number(library.book_count)}</td><td>${Number(library.member_count)}</td>
            <td>${admins || '<span class="muted">No Administrators</span>'}</td></tr>`;
        }).join("")}</tbody></table></div>` : '<p class="muted">No registered libraries.</p>';
      } catch (error) {
        $("#master-libraries", root).innerHTML = `<p class="muted">${esc(error.message)}</p>`;
      }
    }

    $("#master-out", root).onclick = async () => {
      await api.signOut();
      location.hash = "";
      location.reload();
    };
    $("#master-admin-form", root).onsubmit = async (event) => {
      event.preventDefault();
      const schema = $("#master-schema", root).value;
      const email = $("#master-email", root).value.trim();
      const button = $("button[type=submit]", event.currentTarget);
      button.disabled = true;
      try {
        await api.setLibraryAdmin(schema, email, true);
        $("#master-email", root).value = "";
        toast("ok", "Administrator assigned", "This account can now sign in to the selected library.");
        await load();
      } catch (error) {
        toast("err", "Could not assign Administrator", error.message);
      } finally {
        button.disabled = false;
      }
    };
    $("#master-libraries", root).addEventListener("click", async (event) => {
      const button = event.target.closest("[data-email]");
      if (!button) return;
      button.disabled = true;
      try {
        await api.setLibraryAdmin(button.dataset.schema, button.dataset.email, button.dataset.active === "1");
        toast("ok", button.dataset.active === "1" ? "Administrator reactivated" : "Administrator deactivated");
        await load();
      } catch (error) {
        toast("err", "Could not update Administrator", error.message);
        button.disabled = false;
      }
    });
    await load();
  },
};
