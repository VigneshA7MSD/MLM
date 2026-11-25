// Generic list + add/edit/delete page used by catalogue, members and every register.
import { store } from "../store.js";
import { $, $$, esc, html, icon, modal, toast, errMsg, confirmBox, formHTML, readForm, validateForm, tableHTML, toCSV, download, debounce, pickFile, readSpreadsheet, todayISO } from "../ui.js";
import { logActivity, isAdmin } from "../logic.js";

export const changed = () => window.dispatchEvent(new Event("slm:changed"));

/**
 * cfg: { id, table, key, title, subtitle, columns, fields, searchKeys, order, addLabel, noun,
 *        decorate(rows) -> rows, canDelete(), beforeSave(values, editing), afterSave(), toolbar(ctx) -> html,
 *        rowActions(r) -> html, onToolbar(root, reload), importer, csvName, logCategory, rowClass, filterFn, extraFilters }
 */
export async function renderCrud(ctx, cfg) {
  const { root } = ctx;
  const canDelete = cfg.canDelete ? cfg.canDelete() : true;
  root.insertAdjacentHTML("beforeend", `
    <div class="page-head"><div><h2>${esc(cfg.title)}</h2>${cfg.subtitle ? `<p>${esc(cfg.subtitle)}</p>` : ""}</div>
      <div class="toolbar no-print">${cfg.addLabel === false ? "" : `<button class="btn primary" id="c-add">${icon("plus", 18)} ${esc(cfg.addLabel || "Add " + (cfg.noun || "record"))}</button>`}</div></div>
    ${cfg.summary ? '<div class="kpis" id="c-sum"></div>' : ""}
    <section class="glass card"><div class="card-h"><div class="toolbar grow">
      <div class="searchbox"><span>${icon("search", 18)}</span><input id="c-q" type="search" placeholder="Search ${esc((cfg.noun || "records") + "s")}…" aria-label="Search"></div>
      ${cfg.extraFilters ? cfg.extraFilters() : ""}
      <span class="muted" id="c-count"></span></div>
      <div class="toolbar no-print">${cfg.toolbar ? cfg.toolbar() : ""}
        <button class="btn" id="c-csv" title="Export the current list to CSV">${icon("download", 18)} Export CSV</button></div></div>
      <div id="c-table"></div></section>`);
  let all = [], shown = [];

  const reload = async () => {
    all = await store.list(cfg.table, { order: cfg.order || [[cfg.key, true]] });
    if (cfg.decorate) all = await cfg.decorate(all);
    if (cfg.summary) $("#c-sum", root).innerHTML = cfg.summary(all);
    draw();
  };
  const draw = () => {
    const q = $("#c-q", root).value.trim().toLowerCase();
    shown = all.filter((r) => (!q || (cfg.searchKeys || cfg.columns.map((c) => c.key)).some((k) => String(r[k] ?? "").toLowerCase().includes(q))) && (!cfg.filterFn || cfg.filterFn(r, root)));
    $("#c-count", root).textContent = `${shown.length} of ${all.length}`;
    const view = shown.slice(0, 400);
    $("#c-table", root).innerHTML = tableHTML(cfg.columns, view, {
      empty: q ? "No matches for your search." : `No ${(cfg.noun || "record")}s yet.`, rowKey: (r) => r[cfg.key], rowClass: cfg.rowClass,
      actions: (r) => `${cfg.rowActions ? cfg.rowActions(r) : ""}<button class="icon-btn sm" data-edit aria-label="Edit">${icon("edit", 16)}</button>${canDelete ? `<button class="icon-btn sm" data-del aria-label="Delete">${icon("trash", 16)}</button>` : ""}`,
    }) + (shown.length > 400 ? `<p class="muted" style="margin-top:10px">Showing the first 400 matches — refine your search to see others.</p>` : "");
    $$("tbody tr", root).forEach((tr) => {
      const rec = view[+tr.dataset.i];
      tr.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b?.dataset.del !== undefined) return remove(rec); if (b && b.dataset.edit === undefined) return cfg.onRowAction?.(e, rec, reload); edit(rec); });
    });
  };

  const edit = (rec) => {
    const editing = !!rec; const fields = typeof cfg.fields === "function" ? cfg.fields(rec) : cfg.fields;
    const body = html(`<div>${formHTML(fields.map((f) => ({ ...f, readonly: f.readonly || (editing && f.lockOnEdit) })), rec ? cfg.toForm?.(rec) || rec : cfg.defaults?.() || {})}</div>`);
    const form = $("form", body); form.addEventListener("submit", (e) => e.preventDefault());
    modal({ title: editing ? `Edit ${cfg.noun || "record"}` : cfg.addLabel || `Add ${cfg.noun || "record"}`, body, size: cfg.size || "md", actions: [
      { label: "Cancel" },
      { label: editing ? "Save changes" : "Save", kind: "primary", onClick: async () => {
        try { validateForm(form, fields); } catch (e) { toast(e.message, "warn"); return false; }
        let v = readForm(form, fields); if (cfg.fromForm) v = cfg.fromForm(v, rec);
        for (const f of fields) if (f.lockOnEdit && editing) v[f.name] = rec[f.name];
        if (cfg.beforeSave) { const r = await cfg.beforeSave(v, rec); if (r === false) return false; if (r) v = r; }
        if (editing) await store.update(cfg.table, { [cfg.key]: rec[cfg.key] }, v); else await store.insert(cfg.table, v);
        await logActivity(cfg.logCategory || "Catalogue", editing ? `${cfg.noun} updated` : `${cfg.noun} added`, `${v[cfg.key] ?? v[fields[0].name] ?? ""} • ${v.title ?? v.full_name ?? ""}`);
        toast(editing ? "Changes saved." : `${cap(cfg.noun)} added.`); await cfg.afterSave?.(v, rec); changed(); await reload();
      } },
    ] });
  };
  const remove = async (rec) => {
    if (cfg.beforeDelete) { const msg = await cfg.beforeDelete(rec); if (msg) return toast(msg, "warn", 5000); }
    if (!(await confirmBox(`Permanently delete ${cfg.noun} “${rec[cfg.labelKey || cfg.key]}”? This cannot be undone.`, { okLabel: "Delete" }))) return;
    try { await store.remove(cfg.table, { [cfg.key]: rec[cfg.key] }); await logActivity(cfg.logCategory || "Catalogue", `${cfg.noun} deleted`, String(rec[cfg.key])); toast(`${cap(cfg.noun)} deleted.`); changed(); await reload(); }
    catch (e) { toast(errMsg(e), "err", 5000); }
  };

  $("#c-add", root)?.addEventListener("click", () => edit(null));
  $("#c-q", root).addEventListener("input", debounce(draw, 120));
  root.addEventListener("change", (e) => { if (e.target.matches("[data-filter]")) draw(); });
  $("#c-csv", root).onclick = () => { if (!shown.length) return toast("Nothing to export.", "warn"); download(`${cfg.csvName || cfg.table}_${todayISO()}.csv`, toCSV(cfg.columns.map((c) => ({ ...c, csv: c.csv || (c.text ? c.text : undefined) })), shown)); };
  cfg.onToolbar?.(root, reload, { edit, all: () => all });
  await reload();
  return { reload, edit };
}
const cap = (s = "") => s.charAt(0).toUpperCase() + s.slice(1);

// --------------------------------------------------------------- CSV / Excel importer
/**
 * spec: { table, key, label, columns: [{field, aliases:[], required, transform(v)}], defaults, template }
 */
export async function importSpreadsheet(spec, onDone) {
  const file = await pickFile(".csv,.xlsx,.xls"); if (!file) return;
  let rows; try { rows = await readSpreadsheet(file); } catch (e) { return toast(errMsg(e), "err", 6000); }
  if (rows.length < 2) return toast("The file has no data rows.", "warn");
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  const head = rows[0].map(norm); const idx = {};
  for (const c of spec.columns) { const names = [c.field, ...(c.aliases || [])].map(norm); const i = head.findIndex((h) => names.includes(h)); if (i >= 0) idx[c.field] = i; }
  const missing = spec.columns.filter((c) => c.required && idx[c.field] === undefined).map((c) => c.field);
  if (missing.length) return toast(`Missing required column(s): ${missing.join(", ")}`, "err", 7000);
  const existing = new Set((await store.list(spec.table, { select: spec.key })).map((r) => String(r[spec.key])));
  const parsed = [], bad = []; const seen = new Set();
  rows.slice(1).forEach((r, n) => {
    const o = {}; for (const c of spec.columns) if (idx[c.field] !== undefined) { let v = String(r[idx[c.field]] ?? "").trim(); if (c.transform) v = c.transform(v); if (v !== "" && v != null) o[c.field] = v; }
    const miss = spec.columns.find((c) => c.required && (o[c.field] === undefined || o[c.field] === ""));
    if (miss) return bad.push(`Row ${n + 2}: ${miss.field} is empty`);
    const k = String(o[spec.key]); if (seen.has(k)) return bad.push(`Row ${n + 2}: duplicate ${spec.key} ${k} in file`); seen.add(k); parsed.push(o);
  });
  const nNew = parsed.filter((o) => !existing.has(String(o[spec.key]))).length, nUpd = parsed.length - nNew;
  modal({ title: `Import ${spec.label}`, size: "sm", body: `<div class="stack"><div class="kv"><dt>File</dt><dd>${esc(file.name)}</dd><dt>New records</dt><dd><b>${nNew}</b></dd><dt>Existing (will be updated)</dt><dd><b>${nUpd}</b></dd><dt>Skipped</dt><dd><b>${bad.length}</b></dd></div>
    <p class="muted" style="font-size:.85rem">Existing records are matched on <b>${esc(spec.key)}</b>. Only non-empty cells overwrite stored values; blank cells keep what is already saved.</p>
    ${bad.length ? `<details><summary>Show skipped rows</summary><ul style="font-size:.82rem;max-height:160px;overflow:auto">${bad.slice(0, 80).map((b) => `<li>${esc(b)}</li>`).join("")}</ul></details>` : ""}</div>`,
    actions: [{ label: "Cancel" }, { label: `Import ${parsed.length} rows`, kind: "primary", onClick: async () => {
      if (!parsed.length) return false;
      const rowsOut = parsed.map((o) => ({ ...(spec.defaults || {}), ...(existing.has(String(o[spec.key])) ? {} : {}), ...o }));
      // insert new rows with defaults; update existing rows with only the supplied fields
      const fresh = rowsOut.filter((o) => !existing.has(String(o[spec.key]))), upd = parsed.filter((o) => existing.has(String(o[spec.key])));
      for (let i = 0; i < fresh.length; i += 200) await store.insert(spec.table, fresh.slice(i, i + 200));
      for (const o of upd) { const { [spec.key]: k, ...patch } = o; if (Object.keys(patch).length) await store.update(spec.table, { [spec.key]: k }, patch); }
      await logActivity("Import", `${spec.label} imported`, `${file.name}: ${nNew} new, ${nUpd} updated, ${bad.length} skipped`);
      toast(`Imported ${nNew} new and updated ${nUpd} ${spec.label}.`); changed(); onDone?.();
    } }] });
}
export function downloadTemplate(spec) {
  download(`${spec.table}_import_template.csv`, "﻿" + spec.columns.map((c) => c.field).join(",") + "\r\n" + (spec.template || ""));
}
export { isAdmin };
