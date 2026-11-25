-- =====================================================================
-- School Library Manager Web  ·  Supabase / PostgreSQL schema
-- Port of the desktop SQLite schema (v2.3.0) + Supabase Auth + RLS.
-- Run this whole file once in:  Supabase Dashboard → SQL Editor → New query
-- It is idempotent: safe to run again.
-- To provision another library, prepend:
--   create schema if not exists library_name;
--   set search_path to library_name, public;
-- then run this file as one query. Add that schema under Supabase API → Exposed schemas.
-- =====================================================================

-- ---------- Settings ----------------------------------------------------
create table if not exists settings (
  key   text primary key,
  value text not null default ''
);

-- ---------- Staff accounts (linked to Supabase Auth) ---------------------
create table if not exists profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null default '',
  username   text not null default '',
  full_name  text not null default '',
  role       text not null default 'Librarian' check (role in ('Administrator','Librarian')),
  active     boolean not null default false,
  created_at timestamptz not null default now(),
  last_login timestamptz
);

-- A small public directory lets every browser discover registered libraries.
create table if not exists public.library_registry (
  schema_name text primary key check (schema_name ~ '^[a-z][a-z0-9_]{0,62}$'),
  name        text not null,
  created_at  timestamptz not null default now()
);
alter table public.library_registry enable row level security;
drop policy if exists library_registry_read on public.library_registry;
create policy library_registry_read on public.library_registry for select to anon, authenticated using (true);
grant usage on schema public to anon, authenticated;
grant select on public.library_registry to anon, authenticated;

create or replace function is_staff() returns boolean
language plpgsql stable security definer as $$
declare result boolean;
begin
  execute pg_catalog.format('select exists(select 1 from %I.profiles where id = auth.uid() and active)', pg_catalog.current_schema())
    into result;
  return result;
end $$;

create or replace function is_admin() returns boolean
language plpgsql stable security definer as $$
declare result boolean;
begin
  execute pg_catalog.format('select exists(select 1 from %I.profiles where id = auth.uid() and active and role = ''Administrator'')', pg_catalog.current_schema())
    into result;
  return result;
end $$;

create or replace function register_library(p_name text, p_schema_name text) returns void
language plpgsql security definer as $$
declare
  library_name text := btrim(coalesce(p_name, ''));
  target_schema text := btrim(coalesce(p_schema_name, ''));
  is_library_admin boolean;
begin
  execute pg_catalog.format(
    'select exists(select 1 from %I.profiles where id = auth.uid() and active and role = ''Administrator'')',
    pg_catalog.current_schema()) into is_library_admin;
  if not is_library_admin then raise exception 'Only an active Administrator can register a library'; end if;
  if length(library_name) not between 1 and 80 then
    raise exception 'Library name must be between 1 and 80 characters';
  end if;
  if target_schema !~ '^[a-z][a-z0-9_]{0,62}$'
     or target_schema in ('auth','extensions','information_schema','pg_catalog','storage')
     or target_schema = pg_catalog.current_schema() then
    raise exception 'Choose a different, valid library schema name';
  end if;
  if not exists (select 1 from pg_catalog.pg_namespace where nspname = target_schema) then
    raise exception 'Create and provision the schema before registering it';
  end if;
  if pg_catalog.to_regclass(pg_catalog.format('%I.profiles', target_schema)) is null
     or pg_catalog.to_regclass(pg_catalog.format('%I.books', target_schema)) is null
     or pg_catalog.to_regclass(pg_catalog.format('%I.members', target_schema)) is null
     or pg_catalog.to_regclass(pg_catalog.format('%I.public_catalogue', target_schema)) is null
     or pg_catalog.to_regprocedure(pg_catalog.format('%I.ensure_library_profile()', target_schema)) is null then
    raise exception 'The schema is not fully provisioned; run supabase/schema.sql for this library first';
  end if;
  if exists (select 1 from public.library_registry where schema_name = target_schema) then
    raise exception 'That library schema is already registered';
  end if;
  insert into public.library_registry(name, schema_name) values (library_name, target_schema);
end $$;
revoke all on function register_library(text, text) from public;
revoke all on function register_library(text, text) from anon;
grant execute on function register_library(text, text) to authenticated;

create or replace function rename_library(p_schema_name text, p_name text) returns void
language plpgsql security definer as $$
declare
  target_schema text := btrim(coalesce(p_schema_name, ''));
  library_name text := btrim(coalesce(p_name, ''));
  is_library_admin boolean;
begin
  execute pg_catalog.format(
    'select exists(select 1 from %I.profiles where id = auth.uid() and active and role = ''Administrator'')',
    pg_catalog.current_schema()) into is_library_admin;
  if not is_library_admin then raise exception 'Only an active Administrator can rename a library'; end if;
  if length(library_name) not between 1 and 80 then
    raise exception 'Library name must be between 1 and 80 characters';
  end if;
  if target_schema !~ '^[a-z][a-z0-9_]{0,62}$'
     or target_schema in ('auth','extensions','information_schema','pg_catalog','storage') then
    raise exception 'Invalid library schema name';
  end if;
  if not exists (select 1 from pg_catalog.pg_namespace where nspname = target_schema)
     or pg_catalog.to_regclass(pg_catalog.format('%I.profiles', target_schema)) is null
     or pg_catalog.to_regclass(pg_catalog.format('%I.books', target_schema)) is null
     or pg_catalog.to_regclass(pg_catalog.format('%I.members', target_schema)) is null
     or pg_catalog.to_regclass(pg_catalog.format('%I.public_catalogue', target_schema)) is null
     or pg_catalog.to_regprocedure(pg_catalog.format('%I.ensure_library_profile()', target_schema)) is null then
    raise exception 'The library schema is not fully provisioned';
  end if;
  insert into public.library_registry(name, schema_name) values (library_name, target_schema)
    on conflict (schema_name) do update set name = excluded.name;
end $$;
revoke all on function rename_library(text, text) from public;
revoke all on function rename_library(text, text) from anon;
grant execute on function rename_library(text, text) to authenticated;

create or replace function unregister_library(p_schema_name text) returns void
language plpgsql security definer as $$
declare
  target_schema text := btrim(coalesce(p_schema_name, ''));
  is_library_admin boolean;
  removed_schema text;
begin
  execute pg_catalog.format(
    'select exists(select 1 from %I.profiles where id = auth.uid() and active and role = ''Administrator'')',
    pg_catalog.current_schema()) into is_library_admin;
  if not is_library_admin then raise exception 'Only an active Administrator can unregister a library'; end if;
  if target_schema !~ '^[a-z][a-z0-9_]{0,62}$' or target_schema in ('public','auth','extensions','information_schema','pg_catalog','storage')
     or target_schema = pg_catalog.current_schema() then
    raise exception 'Switch to another library before unregistering this schema';
  end if;
  delete from public.library_registry where schema_name = target_schema
    returning schema_name into removed_schema;
  if removed_schema is null then raise exception 'That library is not registered'; end if;
end $$;
revoke all on function unregister_library(text) from public;
revoke all on function unregister_library(text) from anon;
grant execute on function unregister_library(text) to authenticated;

-- Bootstrap one isolated staff profile after authentication in the selected library.
create or replace function ensure_library_profile() returns void
language plpgsql security definer as $$
declare
  library_schema text := pg_catalog.current_schema();
  user_email text;
  user_metadata jsonb;
  already_exists boolean;
  first_user boolean;
begin
  if auth.uid() is null then raise exception 'Sign in before creating a library profile'; end if;
  select email, raw_user_meta_data into user_email, user_metadata
    from auth.users where id = auth.uid();
  if coalesce(user_metadata->>'library_schema','') <> library_schema then
    raise exception 'This account was registered for a different library';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('library-profile:' || library_schema));
  execute pg_catalog.format('select exists(select 1 from %I.profiles where id = $1)', library_schema)
    into already_exists using auth.uid();
  if already_exists then return; end if;
  execute pg_catalog.format('select count(*) = 0 from %I.profiles', library_schema) into first_user;
  execute pg_catalog.format(
    'insert into %I.profiles(id, email, username, full_name, role, active)
     values ($1, $2, $3, $4, $5, $6)', library_schema)
    using auth.uid(), coalesce(user_email, ''),
      split_part(coalesce(user_email, ''), '@', 1),
      coalesce(user_metadata->>'full_name', ''),
      case when first_user then 'Administrator' else 'Librarian' end,
      first_user;
end $$;
grant execute on function ensure_library_profile() to authenticated;
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists handle_new_user();

-- ---------- Core catalogue ----------------------------------------------
create table if not exists books (
  accession_no     text primary key,
  barcode          text unique,
  title            text not null,
  subtitle         text not null default '',
  author           text default '',
  publisher        text default '',
  publication_year text default '',
  isbn             text default '',
  category         text default '',
  language         text default 'English',
  shelf_location   text default '',
  price            numeric(12,2) default 0,
  currency_code    text not null default 'INR',
  status           text not null default 'Present' check (status in ('Present','Missing','Lost','Damaged')),
  created_at       date not null default current_date
);
create index if not exists idx_books_title on books (lower(title));
create index if not exists idx_books_isbn on books (isbn);
create index if not exists idx_books_status on books (status);

create table if not exists members (
  member_id      text primary key,
  full_name      text not null,
  member_type    text not null check (member_type in ('Student','Staff')),
  class_section  text default '',
  phone          text default '',
  email          text default '',
  active         boolean not null default true,
  student_status text not null default 'Student',
  academic_year  text not null default '',
  created_at     date not null default current_date
);
create index if not exists idx_members_name on members (lower(full_name));
create index if not exists idx_members_class on members (class_section);

create table if not exists loans (
  id           bigint generated by default as identity primary key,
  accession_no text not null references books(accession_no) on update cascade,
  member_id    text not null references members(member_id) on update cascade,
  issue_date   date not null,
  due_date     date not null,
  return_date  date,
  note         text default '',
  issued_by    text not null default '',
  returned_by  text not null default '',
  issued_at    timestamptz,
  returned_at  timestamptz,
  check (due_date >= issue_date)
);
-- A copy can only have ONE open loan (database-level double-issue protection).
create unique index if not exists uq_loans_one_open on loans (accession_no) where return_date is null;
create index if not exists idx_loans_due on loans (return_date, due_date);
create index if not exists idx_loans_issue on loans (issue_date);
create index if not exists idx_loans_member on loans (member_id, issue_date);

-- ---------- Fines ---------------------------------------------------------
create table if not exists fine_charges (
  id          bigint generated by default as identity primary key,
  member_id   text not null references members(member_id) on update cascade,
  loan_id     bigint references loans(id) on delete set null,
  charge_type text not null check (charge_type in ('Overdue','Lost book','Damaged book','Other')),
  amount      numeric(12,2) not null check (amount >= 0),
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0),
  description text not null default '',
  created_at  timestamptz not null default now()
);
create unique index if not exists uq_fine_overdue_loan on fine_charges (loan_id)
  where charge_type = 'Overdue' and loan_id is not null;

create table if not exists fine_payments (
  id             bigint generated by default as identity primary key,
  charge_id      bigint not null references fine_charges(id) on delete cascade,
  amount         numeric(12,2) not null check (amount > 0),
  payment_date   date not null default current_date,
  payment_method text not null default 'Cash',
  receipt_note   text not null default ''
);

-- Reconciles one accrued overdue charge per loan (same rules as the desktop app).
create or replace function sync_overdue_charges(p_member text default null) returns void
language plpgsql as $$
declare
  grace  int     := coalesce((select nullif(value,'')::int     from settings where key='fine_grace_days'),0);
  s_rate numeric := coalesce((select nullif(value,'')::numeric from settings where key='student_daily_fine'),0);
  t_rate numeric := coalesce((select nullif(value,'')::numeric from settings where key='staff_daily_fine'),0);
begin
  insert into fine_charges(member_id, loan_id, charge_type, amount, description)
  select l.member_id, l.id, 'Overdue',
         round(greatest(0,(coalesce(l.return_date,current_date) - l.due_date) - grace)
               * case when m.member_type='Student' then s_rate else t_rate end, 2),
         'Overdue loan #' || l.id
    from loans l join members m on m.member_id = l.member_id
   where (p_member is null or l.member_id = p_member)
     and ((l.return_date is null and l.due_date < current_date) or l.return_date > l.due_date)
     and round(greatest(0,(coalesce(l.return_date,current_date) - l.due_date) - grace)
               * case when m.member_type='Student' then s_rate else t_rate end, 2) > 0
  on conflict (loan_id) where charge_type='Overdue' and loan_id is not null
  do update set amount = greatest(fine_charges.paid_amount, excluded.amount)
     where fine_charges.amount is distinct from greatest(fine_charges.paid_amount, excluded.amount);
end $$;

-- ---------- Stock verification ---------------------------------------------
create table if not exists stock_audits (
  id          bigint generated by default as identity primary key,
  audit_name  text not null,
  started_at  timestamptz not null default now(),
  finished_at timestamptz
);
create table if not exists stock_audit_scans (
  id           bigint generated by default as identity primary key,
  audit_id     bigint not null references stock_audits(id) on delete cascade,
  accession_no text not null,
  scanned_at   timestamptz not null default now(),
  unique (audit_id, accession_no)
);

-- ---------- Reading programme ---------------------------------------------
create table if not exists classroom_reading_sessions (
  id                bigint generated by default as identity primary key,
  session_date      date not null,
  class_section     text not null,
  period_no         int  not null check (period_no between 1 and 10),
  period_minutes    int  not null default 40 check (period_minutes between 1 and 240),
  start_time        text not null default '',
  end_time          text not null default '',
  teacher_name      text not null default '',
  book_accession_no text references books(accession_no) on update cascade on delete set null,
  total_students    int  not null default 0 check (total_students >= 0),
  students_present  int  not null default 0 check (students_present >= 0),
  activity          text not null default 'Silent Reading',
  notes             text default '',
  created_at        timestamptz not null default now()
);
create index if not exists idx_crs_date on classroom_reading_sessions (session_date);

create table if not exists individual_student_reading (
  id                  bigint generated by default as identity primary key,
  reading_date        date not null,
  class_section       text not null,
  period_no           int  not null check (period_no between 1 and 10),
  period_minutes      int  not null default 40 check (period_minutes between 1 and 240),
  start_time          text not null default '',
  end_time            text not null default '',
  teacher_name        text not null default '',
  member_id           text not null references members(member_id) on update cascade on delete restrict,
  book_accession_no   text references books(accession_no) on update cascade on delete set null,
  activity            text not null default 'Silent Reading',
  reading_status      text not null default 'Completed' check (reading_status in ('Completed','In Progress','Absent','Needs Support')),
  pages_read          text default '',
  comprehension_score int check (comprehension_score between 1 and 5),
  notes               text default '',
  created_at          timestamptz not null default now(),
  unique (reading_date, period_no, member_id)
);
create index if not exists idx_isr_date on individual_student_reading (reading_date);
create index if not exists idx_isr_member on individual_student_reading (member_id, reading_date);

create table if not exists class_timetable (
  weekday       int not null check (weekday between 0 and 5),
  period_no     int not null check (period_no between 1 and 10),
  period_name   text not null default '',
  start_time    text not null default '',
  end_time      text not null default '',
  is_break      boolean not null default false,
  class_section text not null default '',
  primary key (weekday, period_no)
);

-- ---------- Activity log -----------------------------------------------------
create table if not exists activity_log (
  id        bigint generated by default as identity primary key,
  logged_at timestamptz not null default now(),
  username  text not null default '',
  computer  text not null default 'web',
  category  text not null default '',
  action    text not null,
  details   text not null default ''
);
create index if not exists idx_activity_time on activity_log (logged_at desc);

-- ---------- v2.1 acquisitions + reservations --------------------------------
create table if not exists book_acquisitions (
  id            bigint generated by default as identity primary key,
  purchase_date date not null,
  supplier      text not null default '',
  invoice_no    text not null default '',
  title         text not null,
  author        text not null default '',
  isbn          text not null default '',
  quantity      int  not null check (quantity > 0),
  unit_cost     numeric(12,2) not null default 0 check (unit_cost >= 0),
  currency_code text not null default 'INR',
  notes         text not null default '',
  created_at    timestamptz not null default now()
);
create index if not exists idx_acq_date on book_acquisitions (purchase_date);

create table if not exists book_reservations (
  id           bigint generated by default as identity primary key,
  member_id    text not null references members(member_id) on update cascade,
  accession_no text not null references books(accession_no) on update cascade,
  requested_at timestamptz not null default now(),
  status       text not null default 'Pending' check (status in ('Pending','Ready','Fulfilled','Cancelled','Expired')),
  updated_at   timestamptz not null default now(),
  unique (member_id, accession_no, status)
);
create index if not exists idx_res_status on book_reservations (status, requested_at);

-- ---------- v2.3 registers ----------------------------------------------------
create table if not exists non_accessioned_holdings (
  id               bigint generated by default as identity primary key,
  register_no      text not null unique,
  title            text not null,
  holding_type     text not null check (holding_type in ('Gift Book','Specimen Copy','Reference Book')),
  author           text not null default '',
  publisher        text not null default '',
  publication_year text not null default '',
  isbn             text not null default '',
  classification_no text not null default '',
  shelf_location   text not null default '',
  quantity         int  not null default 1 check (quantity > 0),
  donor_supplier   text not null default '',
  received_date    text not null default '',
  remarks          text not null default '',
  status           text not null default 'Available',
  created_at       timestamptz not null default now()
);

create table if not exists student_status_history (
  id            bigint generated by default as identity primary key,
  member_id     text not null references members(member_id) on update cascade,
  event_type    text not null check (event_type in ('Student','Promotion','Drop Out','Completed')),
  academic_year text not null default '',
  from_class    text not null default '',
  to_class      text not null default '',
  event_date    text not null default '',
  remarks       text not null default '',
  recorded_at   timestamptz not null default now()
);
create index if not exists idx_ssh_member on student_status_history (member_id, event_date, id);

create table if not exists magazine_subscriptions (
  id               bigint generated by default as identity primary key,
  serial_no        text not null unique,
  title            text not null,
  publication_type text not null default 'Magazine',
  publisher        text not null default '',
  supplier         text not null default '',
  frequency        text not null check (frequency in ('Daily','Weekly','Fortnightly','Biweekly','Monthly','Quarterly','Half-yearly','Annually','Yearly','Irregular','Custom')),
  custom_frequency text not null default '',
  language         text not null default '',
  subscription_no  text not null default '',
  cost             numeric(12,2) not null default 0 check (cost >= 0),
  currency_code    text not null default 'INR',
  start_date       text not null default '',
  end_date         text not null default '',
  renewal_due      text not null default '',
  delivery_address text not null default '',
  contact_person   text not null default '',
  phone            text not null default '',
  email            text not null default '',
  status           text not null default 'Active',
  notes            text not null default '',
  created_at       timestamptz not null default now()
);
create index if not exists idx_mag_renewal on magazine_subscriptions (renewal_due, status);

create table if not exists magazine_receipts (
  id              bigint generated by default as identity primary key,
  subscription_id bigint not null references magazine_subscriptions(id) on delete cascade,
  issue_serial    text not null,
  issue_date      text not null default '',
  received_date   text not null default '',
  quantity        int  not null default 1,
  remarks         text not null default '',
  unique (subscription_id, issue_serial)
);

-- ---------- Row Level Security ---------------------------------------------------
-- Every table is locked down. Only ACTIVE staff (profiles.active = true) can use data.
do $$
declare t text;
begin
  foreach t in array array['settings','books','members','loans','fine_charges','fine_payments',
    'stock_audits','stock_audit_scans','classroom_reading_sessions','individual_student_reading',
    'class_timetable','activity_log','book_acquisitions','book_reservations',
    'non_accessioned_holdings','student_status_history','magazine_subscriptions','magazine_receipts']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists staff_select on %I', t);
    execute format('drop policy if exists staff_insert on %I', t);
    execute format('drop policy if exists staff_update on %I', t);
    execute format('drop policy if exists staff_delete on %I', t);
    execute format('create policy staff_select on %I for select to authenticated using (is_staff())', t);
    execute format('create policy staff_insert on %I for insert to authenticated with check (is_staff())', t);
    execute format('create policy staff_update on %I for update to authenticated using (is_staff()) with check (is_staff())', t);
    if t in ('books','members','activity_log') then
      -- destructive operations on core records are administrator-only (activity log is never deletable)
      if t <> 'activity_log' then
        execute format('create policy staff_delete on %I for delete to authenticated using (is_admin())', t);
      end if;
    else
      execute format('create policy staff_delete on %I for delete to authenticated using (is_staff())', t);
    end if;
  end loop;
end $$;

alter table profiles enable row level security;
drop policy if exists profiles_self_select on profiles;
drop policy if exists profiles_admin_all on profiles;
drop policy if exists profiles_admin_delete on profiles;
create policy profiles_self_select on profiles for select to authenticated
  using (id = auth.uid() or is_admin());
create policy profiles_admin_all on profiles for update to authenticated
  using (is_admin()) with check (is_admin());
create policy profiles_admin_delete on profiles for delete to authenticated using (is_admin() and id <> auth.uid());

-- ---------- Public catalogue (no sign-in needed) -----------------------------------
-- A read-only view exposing only non-sensitive columns. No member or loan data leaks.
create or replace view public_catalogue as
select b.accession_no, b.title, b.subtitle, b.author, b.publisher, b.publication_year,
       b.category, b.language, b.shelf_location, b.status,
       (b.status = 'Present' and not exists
         (select 1 from loans l where l.accession_no = b.accession_no and l.return_date is null)) as available
  from books b;
grant select on public_catalogue to anon, authenticated;

create or replace function public_school_name() returns text
language plpgsql stable security definer as $$
declare result text;
begin
  execute pg_catalog.format(
    'select coalesce((select value from %I.settings where key = ''school_name''), ''School Library'')',
    pg_catalog.current_schema()) into result;
  return result;
end $$;
grant execute on function public_school_name() to anon, authenticated;

-- After restoring a JSON backup (explicit ids), advance every identity sequence.
create or replace function restore_fix_sequences() returns void
language plpgsql security definer as $$
declare t text; library_schema text := pg_catalog.current_schema();
begin
  if not is_admin() then raise exception 'Administrators only'; end if;
  foreach t in array array['loans','fine_charges','fine_payments','stock_audits','stock_audit_scans','classroom_reading_sessions',
    'individual_student_reading','activity_log','book_acquisitions','book_reservations','non_accessioned_holdings',
    'student_status_history','magazine_subscriptions','magazine_receipts']
  loop
    execute pg_catalog.format(
      'select pg_catalog.setval(pg_catalog.pg_get_serial_sequence(%L, ''id''),
       greatest(coalesce((select max(id) from %I.%I),0),1),
       (select count(*) > 0 from %I.%I))',
      library_schema || '.' || t, library_schema, t, library_schema, t);
  end loop;
end $$;

-- ---------- Defaults ------------------------------------------------------------------
insert into settings(key,value) values
 ('school_name','School Library'),('loan_days','14'),('student_daily_fine','0'),('staff_daily_fine','0'),
 ('fine_grace_days','0'),('monthly_reading_target','2'),('award_gold','15'),('award_silver','10'),
 ('award_bronze','5'),('academic_year_start_month','4'),('schema_version','2.3.0-web')
on conflict (key) do nothing;

insert into class_timetable(weekday, period_no, period_name)
select d, p, 'Period ' || p from generate_series(0,5) d cross join generate_series(1,10) p
on conflict do nothing;

-- PostgREST only exposes explicitly granted schemas. RLS still controls row access.
do $$
declare s text := pg_catalog.current_schema();
begin
  execute pg_catalog.format('grant usage on schema %I to anon, authenticated', s);
  execute pg_catalog.format('grant all on all tables in schema %I to anon, authenticated', s);
  execute pg_catalog.format('grant all on all sequences in schema %I to anon, authenticated', s);
  execute pg_catalog.format('alter default privileges in schema %I grant all on tables to anon, authenticated', s);
  execute pg_catalog.format('alter default privileges in schema %I grant all on sequences to anon, authenticated', s);
end $$;

-- Done.  Next: Authentication → Providers → Email (enable), then open the web app and
-- create the first account for each configured schema — it becomes that library's Administrator.
