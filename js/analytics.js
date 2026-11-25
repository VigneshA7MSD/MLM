// Pure functions ported from library_core.py (reading insights, competition, usage).
import { fmtISO, classKey, byClass } from './ui.js';

const first = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const addM = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const dmy = (d) => `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
export const PERIODS = ['This month', 'Last month', 'Last 3 months', 'Last 6 months', 'This academic year', 'This calendar year', 'Last 12 months', 'Custom'];

export function resolvePeriod(choice, from, to, startMonth = 4, today = new Date()) {
  const f = first(today); let s, e;
  switch (choice) {
    case 'This month': s = f; e = addM(f, 1); break;
    case 'Last month': s = addM(f, -1); e = f; break;
    case 'Last 3 months': s = addM(f, -2); e = addM(f, 1); break;
    case 'Last 6 months': s = addM(f, -5); e = addM(f, 1); break;
    case 'Last 12 months': s = addM(f, -11); e = addM(f, 1); break;
    case 'This calendar year': s = new Date(today.getFullYear(), 0, 1); e = new Date(today.getFullYear() + 1, 0, 1); break;
    case 'This academic year': { const m = Math.min(12, Math.max(1, +startMonth || 4)); const y = today.getMonth() + 1 >= m ? today.getFullYear() : today.getFullYear() - 1; s = new Date(y, m - 1, 1); e = addM(s, 12); break; }
    default: {
      if (!from || !to) throw new Error('Enter both From and To dates for a custom period.');
      s = new Date(from + 'T00:00:00'); e = new Date(to + 'T00:00:00'); e.setDate(e.getDate() + 1);
      if (e <= s) throw new Error('The To date must be on or after the From date.');
    }
  }
  const last = new Date(e); last.setDate(last.getDate() - 1);
  return { start: fmtISO(s), end: fmtISO(e), label: `${dmy(s)} to ${dmy(last)}` };
}
export const monthKeys = (start, end) => { const out = []; let d = first(new Date(start + 'T00:00:00')); const e = new Date(end + 'T00:00:00'); while (d < e) { out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); d = addM(d, 1); } return out; };
export const monthsIn = (start, end) => Math.max((new Date(end) - new Date(start)) / 864e5 / 30.44, 1 / 30.44);
export const monthLabel = (k) => new Date(k + '-01T00:00:00').toLocaleString('en-GB', { month: 'short' }) + ' ' + k.slice(2, 4);

export function buildReads(loans, indiv, memberMap) {
  const out = [];
  for (const l of loans) if (l.return_date && memberMap[l.member_id]?.member_type === 'Student' && !String(l.note || '').startsWith('Lost')) out.push({ member: l.member_id, book: l.accession_no, date: l.return_date });
  for (const r of indiv) if (r.reading_status === 'Completed' && r.book_accession_no) out.push({ member: r.member_id, book: r.book_accession_no, date: r.reading_date });
  return out;
}
const inRange = (d, s, e) => d >= s && d < e;
export function readsByStudent(reads, s, e) {
  const m = new Map();
  for (const r of reads) if (inRange(r.date, s, e)) { if (!m.has(r.member)) m.set(r.member, new Set()); m.get(r.member).add(r.book); }
  return new Map([...m].map(([k, v]) => [k, v.size]));
}
export function readsPerMonth(reads, memberMap, s, e, cls) {
  const bk = {}, rd = {};
  for (const r of reads) {
    if (!inRange(r.date, s, e)) continue; if (cls && (memberMap[r.member]?.class_section || '').trim() !== cls) continue;
    const k = r.date.slice(0, 7); (bk[k] ||= new Set()).add(`${r.member}|${r.book}`); (rd[k] ||= new Set()).add(r.member);
  }
  return monthKeys(s, e).map((k) => ({ key: k, books: bk[k]?.size || 0, readers: rd[k]?.size || 0 }));
}
const pagesOf = (t) => { const s = String(t || ''); const n = s.match(/\d+/g)?.map(Number) || []; if (n.length >= 2 && /\d+\s*[-–to]+\s*\d+/.test(s)) return Math.max(0, n[1] - n[0] + 1); return n[0] || 0; };

export function readingProgress({ members, loans, indiv, reads, s, e, cls, target }) {
  const read = readsByStudent(reads, s, e); const borrowed = {}, lastLoan = {}, sess = {};
  for (const l of loans) if (inRange(l.issue_date, s, e)) { borrowed[l.member_id] = (borrowed[l.member_id] || 0) + 1; lastLoan[l.member_id] = l.issue_date > (lastLoan[l.member_id] || '') ? l.issue_date : lastLoan[l.member_id]; }
  for (const r of indiv) if (inRange(r.reading_date, s, e)) { const x = (sess[r.member_id] ||= { n: 0, Completed: 0, 'Needs Support': 0, scores: [], pages: 0, last: '' }); x.n++; x[r.reading_status] = (x[r.reading_status] || 0) + 1; if (r.comprehension_score != null) x.scores.push(r.comprehension_score); x.pages += pagesOf(r.pages_read); if (r.reading_date > x.last) x.last = r.reading_date; }
  const tgt = Math.max(1, Math.round(target * monthsIn(s, e)));
  return members.filter((m) => m.member_type === 'Student' && m.active && (!cls || (m.class_section || '').trim() === cls)).map((m) => {
    const x = sess[m.member_id] || { n: 0, Completed: 0, 'Needs Support': 0, scores: [], pages: 0, last: '' }; const books = read.get(m.member_id) || 0; const pct = Math.round((100 * books) / tgt);
    const level = books >= tgt ? 'Target achieved' : pct >= 50 ? 'On track' : books || x.n || borrowed[m.member_id] ? 'Needs encouragement' : 'Not started';
    return { id: m.member_id, name: m.full_name, cls: (m.class_section || '').trim(), borrowed: borrowed[m.member_id] || 0, books, sessions: x.n, completed: x.Completed, support: x['Needs Support'], avg: x.scores.length ? Math.round((10 * x.scores.reduce((a, b) => a + b, 0)) / x.scores.length) / 10 : null, pages: x.pages, last: [x.last, lastLoan[m.member_id] || ''].sort().pop(), target: tgt, pct, level };
  }).sort((a, b) => byClass(a.cls, b.cls) || b.books - a.books || a.name.localeCompare(b.name));
}
export function competition({ members, indiv, reads, s, e }) {
  const read = readsByStudent(reads, s, e); const sc = {};
  const M = Object.fromEntries(members.map((m) => [m.member_id, m]));
  for (const r of indiv) if (inRange(r.reading_date, s, e) && r.comprehension_score != null && M[r.member_id]) { const c = (M[r.member_id].class_section || '').trim(); (sc[c] ||= []).push(r.comprehension_score); }
  const cl = {};
  for (const m of members) { if (m.member_type !== 'Student' || !m.active || !(m.class_section || '').trim()) continue; const c = m.class_section.trim(); const x = (cl[c] ||= { students: 0, books: 0, readers: 0 }); const n = read.get(m.member_id) || 0; x.students++; x.books += n; if (n) x.readers++; }
  const rows = Object.entries(cl).map(([cls, c]) => ({ cls, students: c.students, books: c.books, readers: c.readers, part: Math.round((100 * c.readers) / c.students), per: Math.round((100 * c.books) / c.students) / 100, avg: sc[cls] ? Math.round((10 * sc[cls].reduce((a, b) => a + b, 0)) / sc[cls].length) / 10 : null }));
  rows.sort((a, b) => b.per - a.per || b.part - a.part || b.books - a.books || byClass(a.cls, b.cls));
  let rank = 0, prev = null; const medals = { 1: 'Gold', 2: 'Silver', 3: 'Bronze' };
  rows.forEach((r, i) => { const k = `${r.per}|${r.part}|${r.books}`; if (k !== prev) { rank = i + 1; prev = k; } r.rank = rank; r.medal = r.books ? medals[rank] || '' : ''; });
  return rows;
}
export const awardFor = (n, g = 15, s = 10, b = 5) => (n >= g ? 'Gold' : n >= s ? 'Silver' : n >= b ? 'Bronze' : '');
export function topReaders({ members, indiv, reads, s, e, cls, thr }) {
  const read = readsByStudent(reads, s, e); const M = Object.fromEntries(members.filter((m) => m.member_type === 'Student' && (!cls || (m.class_section || '').trim() === cls)).map((m) => [m.member_id, m]));
  const ses = {}, sc = {}; for (const r of indiv) if (inRange(r.reading_date, s, e)) { ses[r.member_id] = (ses[r.member_id] || 0) + 1; if (r.comprehension_score != null) (sc[r.member_id] ||= []).push(r.comprehension_score); }
  const rows = [...read].filter(([id, n]) => M[id] && n > 0).map(([id, n]) => ({ id, name: M[id].full_name, cls: (M[id].class_section || '').trim(), books: n, sessions: ses[id] || 0, avg: sc[id] ? Math.round((10 * sc[id].reduce((a, b) => a + b, 0)) / sc[id].length) / 10 : null, award: awardFor(n, ...thr) }));
  rows.sort((a, b) => b.books - a.books || (b.avg || 0) - (a.avg || 0) || a.name.localeCompare(b.name));
  let rank = 0, prev = null; rows.forEach((r, i) => { if (r.books !== prev) { rank = i + 1; prev = r.books; } r.rank = rank; });
  return rows;
}
export function classUsage({ members, loans, books, s, e, today }) {
  const B = Object.fromEntries(books.map((b) => [b.accession_no, b])); const M = Object.fromEntries(members.map((m) => [m.member_id, m]));
  const studs = {}; for (const m of members) if (m.member_type === 'Student' && m.active && (m.class_section || '').trim()) studs[m.class_section.trim()] = (studs[m.class_section.trim()] || 0) + 1;
  const use = {}, cur = {}, cat = {};
  for (const l of loans) { const m = M[l.member_id]; if (!m || m.member_type !== 'Student') continue; const c = (m.class_section || '').trim(); if (!c) continue;
    if (inRange(l.issue_date, s, e)) { const u = (use[c] ||= { loans: 0, b: new Set(), t: new Set() }); u.loans++; u.b.add(l.member_id); u.t.add((B[l.accession_no]?.title || '').toLowerCase()); const k = B[l.accession_no]?.category || 'Uncategorised'; ((cat[c] ||= {})[k] = (cat[c][k] || 0) + 1); }
    if (!l.return_date) { const x = (cur[c] ||= { n: 0, od: 0 }); x.n++; if (l.due_date < today) x.od++; } }
  return [...new Set([...Object.keys(studs), ...Object.keys(use)])].sort(byClass).map((c) => { const u = use[c]; const n = studs[c] || 0; return { cls: c, students: n, loans: u?.loans || 0, borrowers: u?.b.size || 0, titles: u?.t.size || 0, pct: n ? Math.round((100 * (u?.b.size || 0)) / n) : 0, per: n ? Math.round((100 * (u?.loans || 0)) / n) / 100 : 0, current: cur[c]?.n || 0, overdue: cur[c]?.od || 0, top: cat[c] ? Object.entries(cat[c]).sort((a, b) => b[1] - a[1])[0][0] : '—' }; });
}
export { classKey, byClass };
