// Generic list + add/edit/delete page used by most registers.
import { all, sb, run, log } from './api.js';
import { h, icon, pageHead, dataTable, searchBox, selectEl, formModal, confirmDialog, toast, friendlyError, iconBtn, downloadCSV, parseCSV, pickFile, readText, modal, card } from './ui.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function crudPage(cfg) {
  const pk = cfg.pk || 'id';
  return {
    async render(root) {
      let rows = [], q = '', filterVals = {};
      const holder = h('div');
      const reload = async () => {
        try { rows = await all(cfg.table, { order: cfg.order || pk, ascending: cfg.ascending ?? true }); } catch (e) { toast(friendlyError(e), 'err'); rows = []; }
        if (cfg.onLoad) await cfg.onLoad(rows);
        draw();
      };
      const visible = () => rows.filter((r) => {
        if (q && !(cfg.searchText ? cfg.searchText(r) : Object.values(r).join(' ')).toLowerCase().includes(q)) return false;
        return (cfg.filters || []).every((f) => !filterVals[f.label] || String(f.get(r)) === filterVals[f.label]);
      });
      const openForm = (row) => {
        const isNew = !row;
        const fields = cfg.fields(rows, row).map((f) => (!isNew && f.name === pk ? { ...f, readonly: true } : f));
        formModal({
          title: isNew ? cfg.addLabel || `Add ${cfg.noun || 'record'}` : `Edit ${cfg.noun || 'record'}`, fields, size: 'lg',
          values: isNew ? { ...(cfg.defaults ? cfg.defaults(rows) : {}) } : row, submitText: isNew ? 'Add' : 'Save changes',
          onSubmit: async (v) => {
            let vals = cfg.prepare ? await cfg.prepare(v, row, rows) : v;
            if (isNew) await run(sb.from(cfg.table).insert(vals));
            else { const patch = { ...vals }; delete patch[pk]; await run(sb.from(cfg.table).update(patch).eq(pk, row[pk])); }
            log(cfg.logCat || 'Catalogue', `${isNew ? 'Added' : 'Updated'} ${cfg.noun || cfg.table}`, `${vals[pk] ?? row?.[pk] ?? ''} ${vals.title || vals.full_name || ''}`.trim());
            toast(isNew ? 'Record added.' : 'Changes saved.'); await reload();
          },
        });
      };
      const del = async (row) => {
        if (!(await confirmDialog(`Delete this ${cfg.noun || 'record'}?\n${cfg.label ? cfg.label(row) : row[pk]}\n\nThis cannot be undone.`, { danger: true, confirmText: 'Delete' }))) return;
        try { await run(sb.from(cfg.table).delete().eq(pk, row[pk])); log(cfg.logCat || 'Catalogue', `Deleted ${cfg.noun || cfg.table}`, String(row[pk])); toast('Deleted.'); await reload(); }
        catch (e) { toast(friendlyError(e), 'err', 'Could not delete'); }
      };
      const exportCSV = () => downloadCSV(cfg.csv.name, cfg.csv.headers, visible().map(cfg.csv.row));
      const importCSV = async () => {
        const file = await pickFile('.csv,text/csv'); if (!file) return;
        const grid = parseCSV(await readText(file)); if (grid.length < 2) return toast('The file has no data rows.', 'warn');
        const heads = grid[0].map(norm), map = {};
        for (const [col, aliases] of Object.entries(cfg.importer.columns)) { const i = heads.findIndex((x) => [col, ...aliases].map(norm).includes(x)); if (i >= 0) map[col] = i; }
        const missing = cfg.importer.required.filter((c) => !(c in map));
        if (missing.length) return toast(`Missing required column(s): ${missing.join(', ')}`, 'err', 'Import stopped');
        const recs = grid.slice(1).map((r) => { const o = {}; for (const [c, i] of Object.entries(map)) o[c] = (r[i] ?? '').trim(); return cfg.importer.transform ? cfg.importer.transform(o) : o; }).filter((o) => cfg.importer.required.every((c) => o[c]));
        const existing = new Set(rows.map((r) => String(r[pk]))); const fresh = recs.filter((r) => !existing.has(String(r[pk])));
        if (!(await confirmDialog(`${recs.length} valid row(s) found.\n${fresh.length} new, ${recs.length - fresh.length} already exist (skipped).\n\nImport the new rows now?`, { confirmText: 'Import' }))) return;
        let ok = 0; const bad = [];
        for (let i = 0; i < fresh.length; i += 200) {
          const chunk = fresh.slice(i, i + 200);
          const { error } = await sb.from(cfg.table).insert(chunk);
          if (!error) ok += chunk.length;
          else for (const r of chunk) { const { error: e2 } = await sb.from(cfg.table).insert(r); if (e2) bad.push(`${r[pk]}: ${friendlyError(e2)}`); else ok++; }
        }
        log(cfg.logCat || 'Catalogue', `Imported ${cfg.table}`, `${ok} added, ${bad.length} failed`);
        toast(`${ok} imported${bad.length ? `, ${bad.length} failed` : ''}.`, bad.length ? 'warn' : 'ok', 'Import finished');
        if (bad.length) modal({ title: 'Rows that could not be imported', body: h('pre', { style: 'white-space:pre-wrap;margin:0' }, bad.slice(0, 80).join('\n')) });
        await reload();
      };
      const templateCSV = () => downloadCSV(`${cfg.table}_import_template.csv`, Object.keys(cfg.importer.columns), [cfg.importer.sample || []]);

      const draw = () => {
        holder.innerHTML = '';
        const list = visible();
        const acts = [
          cfg.extraActions?.(reload, rows),
          cfg.importer ? h('button', { class: 'btn', onClick: () => importMenu(), html: icon('upload', 17) + '<span>Import CSV</span>' }) : null,
          cfg.csv ? h('button', { class: 'btn', onClick: exportCSV, html: icon('download', 17) + '<span>Export</span>' }) : null,
          cfg.readOnly ? null : h('button', { class: 'btn primary', onClick: () => openForm(null), html: icon('plus', 17) + `<span>${cfg.addLabel || 'Add'}</span>` }),
        ];
        const toolbar = h('div', { class: 'toolbar' }, searchBox((v) => { q = v; drawTable(); }, cfg.searchPlaceholder || 'Search…').el,
          ...(cfg.filters || []).map((f) => selectEl([['', `All ${f.label.toLowerCase()}`], ...f.options(rows).map((o) => [String(o), String(o)])], filterVals[f.label] || '', (v) => { filterVals[f.label] = v; drawTable(); })));
        const tableBox = h('div', { id: 'crud-table' });
        holder.append(pageHead(cfg.title, cfg.sub, acts), cfg.top?.(rows, reload), h('section', { class: 'card glass' }, toolbar, tableBox));
        drawTable();
        function drawTable() {
          const l = visible(); tableBox.innerHTML = '';
          tableBox.append(dataTable({
            columns: cfg.columns, rows: l, pageSize: cfg.pageSize || 25, empty: rows.length ? 'No records match your search.' : `No ${cfg.noun || 'records'} yet — add the first one.`,
            actions: cfg.readOnly ? cfg.rowActions && ((r) => cfg.rowActions(r, reload)) : (r) => [...[].concat(cfg.rowActions?.(r, reload) || []), iconBtn('edit', 'Edit', () => openForm(r)), cfg.canDelete === false ? null : iconBtn('trash', 'Delete', () => del(r), 'danger-ghost')],
            onRow: cfg.readOnly ? null : (r) => openForm(r), rowClass: cfg.rowClass,
          }));
          const c = holder.querySelector('.pager-count'); if (c) c.textContent = `${l.length} of ${rows.length}`;
        }
      };
      const importMenu = () => {
        const m = modal({ title: `Import ${cfg.noun || 'records'} from CSV`, size: 'sm', body: h('div', {},
          h('p', { style: 'margin-top:0' }, 'Use a CSV file with a header row. Existing IDs are skipped, never overwritten.'),
          h('p', { style: 'color:var(--text-2)' }, 'Columns: ', Object.keys(cfg.importer.columns).join(', '), ' — required: ', cfg.importer.required.join(', '))),
          footer: [h('button', { class: 'btn', onClick: templateCSV }, 'Download template'), h('button', { class: 'btn primary', onClick: () => { m.close(); importCSV(); } }, 'Choose file…')] });
      };
      root.append(holder);
      await reload();
    },
  };
}
