import { crudPage } from '../crud.js';
import { all, sb } from '../api.js';
import { h, badge, statusKind, fmtDate, todayISO, downloadCSV } from '../ui.js';

const ACTIVITIES = ['Silent Reading', 'Read Aloud', 'Guided Reading', 'Storytelling', 'Book Discussion', 'Library Orientation', 'Research'];
const PERIODS = Array.from({ length: 10 }, (_, i) => [i + 1, `Period ${i + 1}`]);
let books = {}, members = {}, memberRows = [];
const loadRefs = async () => {
  const b = await all('books', { select: 'accession_no,title' }); books = Object.fromEntries(b.map((x) => [x.accession_no, x.title]));
  memberRows = await all('members', { select: 'member_id,full_name,class_section,member_type,active' }); members = Object.fromEntries(memberRows.map((x) => [x.member_id, x]));
};
const timeFor = async (v) => {
  // Auto-fill start/end from the timetable when the user left them blank.
  if (v.start_time && v.end_time) return v;
  const wd = (new Date(v.date + 'T00:00:00').getDay() + 6) % 7; if (wd > 5) return v;
  const { data } = await sb.from('class_timetable').select('*').eq('weekday', wd).eq('period_no', Number(v.period_no)).maybeSingle();
  return data ? { ...v, start_time: v.start_time || data.start_time, end_time: v.end_time || data.end_time } : v;
};

export const classroom = {
  id: 'classroom', title: 'Classroom Reading', icon: 'read', group: 'Reading',
  ...crudPage({
    table: 'classroom_reading_sessions', noun: 'session', title: 'Classroom reading', addLabel: 'Log session', logCat: 'Reading', order: 'session_date', ascending: false,
    sub: 'Whole-class library / reading periods: who read, what, and attendance.', onLoad: loadRefs,
    searchText: (r) => [r.class_section, r.teacher_name, books[r.book_accession_no], r.activity].join(' '),
    filters: [{ label: 'Class', get: (r) => r.class_section, options: (rows) => [...new Set(rows.map((r) => r.class_section))].sort() }],
    columns: [
      { label: 'Date', render: (r) => fmtDate(r.session_date) }, { key: 'class_section', label: 'Class', render: (r) => h('b', {}, r.class_section) },
      { key: 'period_no', label: 'Period', align: 'c' }, { key: 'teacher_name', label: 'Teacher' },
      { label: 'Book', render: (r) => books[r.book_accession_no] || '—' }, { key: 'activity', label: 'Activity' },
      { label: 'Attendance', align: 'r', render: (r) => `${r.students_present}/${r.total_students}` },
    ],
    defaults: () => ({ session_date: todayISO(), period_no: 1, period_minutes: 40, activity: 'Silent Reading' }),
    fields: (rows) => [
      { name: 'session_date', label: 'Date', type: 'date', required: true }, { name: 'class_section', label: 'Class / section', required: true, suggest: () => [...rows.map((r) => r.class_section), ...memberRows.map((m) => m.class_section)] },
      { name: 'period_no', label: 'Period', type: 'select', options: PERIODS, span: 's3' }, { name: 'period_minutes', label: 'Minutes', type: 'number', min: 1, max: 240, span: 's3' },
      { name: 'start_time', label: 'Start', type: 'time', span: 's3', hint: 'Blank = from timetable' }, { name: 'end_time', label: 'End', type: 'time', span: 's3' },
      { name: 'teacher_name', label: 'Teacher' }, { name: 'book_accession_no', label: 'Book accession (optional)', nullable: true, suggest: () => Object.keys(books) },
      { name: 'total_students', label: 'Total students', type: 'number', min: 0 }, { name: 'students_present', label: 'Present', type: 'number', min: 0 },
      { name: 'activity', label: 'Activity', type: 'select', options: ACTIVITIES }, { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    prepare: async (v) => {
      if (v.book_accession_no && !books[v.book_accession_no]) throw new Error(`Book ${v.book_accession_no} is not in the catalogue.`);
      if (v.students_present > v.total_students) throw new Error('Students present cannot exceed total students.');
      const t = await timeFor({ ...v, date: v.session_date }); delete t.date; return { ...t, period_minutes: v.period_minutes || 40, total_students: v.total_students || 0, students_present: v.students_present || 0 };
    },
    csv: { name: 'classroom_reading.csv', headers: ['Date', 'Class', 'Period', 'Start', 'End', 'Teacher', 'Book', 'Activity', 'Total', 'Present', 'Notes'], row: (r) => [fmtDate(r.session_date), r.class_section, r.period_no, r.start_time, r.end_time, r.teacher_name, books[r.book_accession_no] || '', r.activity, r.total_students, r.students_present, r.notes] },
  }),
};

export const individual = {
  id: 'individual', title: 'Individual Reading', icon: 'user', group: 'Reading',
  ...crudPage({
    table: 'individual_student_reading', noun: 'reading record', title: 'Individual reading', addLabel: 'Add record', logCat: 'Reading', order: 'reading_date', ascending: false,
    sub: 'Per-student reading record: status, pages and a 1–5 comprehension score. “Completed” records count toward Books Read.', onLoad: loadRefs,
    searchText: (r) => [r.member_id, members[r.member_id]?.full_name, r.class_section, books[r.book_accession_no], r.reading_status].join(' '),
    filters: [{ label: 'Class', get: (r) => r.class_section, options: (rows) => [...new Set(rows.map((r) => r.class_section))].sort() }, { label: 'Status', get: (r) => r.reading_status, options: () => ['Completed', 'In Progress', 'Absent', 'Needs Support'] }],
    columns: [
      { label: 'Date', render: (r) => fmtDate(r.reading_date) }, { label: 'Student', render: (r) => h('div', {}, h('b', {}, members[r.member_id]?.full_name || r.member_id), h('div', {}, h('small', { style: 'color:var(--muted)' }, `${r.member_id} · ${r.class_section}`))) },
      { key: 'period_no', label: 'Period', align: 'c' }, { label: 'Book', render: (r) => books[r.book_accession_no] || '—' },
      { key: 'reading_status', label: 'Status', render: (r) => badge(r.reading_status, statusKind(r.reading_status)) },
      { key: 'pages_read', label: 'Pages' }, { label: 'Score', align: 'c', render: (r) => r.comprehension_score ?? '—' },
    ],
    defaults: () => ({ reading_date: todayISO(), period_no: 1, period_minutes: 40, activity: 'Silent Reading', reading_status: 'Completed' }),
    fields: () => [
      { name: 'reading_date', label: 'Date', type: 'date', required: true }, { name: 'period_no', label: 'Period', type: 'select', options: PERIODS },
      { name: 'member_id', label: 'Student ID', required: true, suggest: () => memberRows.filter((m) => m.member_type === 'Student').map((m) => m.member_id), hint: 'Class is filled in automatically' },
      { name: 'book_accession_no', label: 'Book accession (optional)', nullable: true, suggest: () => Object.keys(books), hint: 'Needed for “Books read” credit' },
      { name: 'reading_status', label: 'Status', type: 'select', options: ['Completed', 'In Progress', 'Absent', 'Needs Support'] }, { name: 'activity', label: 'Activity', type: 'select', options: ACTIVITIES },
      { name: 'pages_read', label: 'Pages read', placeholder: '12-40 or 28' }, { name: 'comprehension_score', label: 'Comprehension (1–5)', type: 'number', min: 1, max: 5 },
      { name: 'teacher_name', label: 'Teacher' }, { name: 'period_minutes', label: 'Minutes', type: 'number', min: 1, max: 240 },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    prepare: async (v) => {
      const m = members[v.member_id]; if (!m) throw new Error(`Member ${v.member_id} was not found.`);
      if (v.book_accession_no && !books[v.book_accession_no]) throw new Error(`Book ${v.book_accession_no} is not in the catalogue.`);
      if (v.comprehension_score != null && (v.comprehension_score < 1 || v.comprehension_score > 5)) throw new Error('Comprehension score must be 1–5.');
      const t = await timeFor({ ...v, date: v.reading_date }); delete t.date;
      return { ...t, class_section: m.class_section || 'N/A', period_minutes: v.period_minutes || 40 };
    },
    csv: { name: 'individual_reading.csv', headers: ['Date', 'Student ID', 'Student', 'Class', 'Period', 'Book', 'Status', 'Pages', 'Score', 'Activity', 'Teacher', 'Notes'], row: (r) => [fmtDate(r.reading_date), r.member_id, members[r.member_id]?.full_name || '', r.class_section, r.period_no, books[r.book_accession_no] || '', r.reading_status, r.pages_read, r.comprehension_score, r.activity, r.teacher_name, r.notes] },
  }),
};
export default classroom;
