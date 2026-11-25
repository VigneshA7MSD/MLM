# School Library Manager — Web (HTML · CSS · JS + Supabase)

A web port of the desktop **School Library Manager v2.3.0** (Python/Tkinter/SQLite).
No build step, no framework: plain ES modules, a glassmorphic responsive UI and a Supabase (PostgreSQL) backend.

## Run it in 60 seconds (demo mode)
Serve the folder with any static server and open it — no keys needed, sample data is kept in your browser:

    python3 -m http.server 8080      # then open http://localhost:8080
    # demo login:  admin@demo.school  /  demo1234

(ES modules need http://, not file://.)

## Connect Supabase (production)
1. Create a project at supabase.com.
2. **SQL Editor** → paste and run `supabase/schema.sql` (idempotent; creates tables, indexes, RLS, the public catalogue view, fine-sync function).
3. **Project Settings → API** → copy *Project URL* and the *anon / publishable* key into `js/config.js`. Never use the service_role key in the browser.
4. **Authentication → Providers → Email** enabled. (For quick start, turn off "Confirm email".)
5. Open the app and **Create account** — the first account becomes the Administrator. Later sign-ups are inactive until an Administrator approves them in *Users & Activity*.
6. Deploy the folder to any static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages, Supabase Storage…).

## Multiple libraries (separate PostgreSQL schemas)
The same app can serve any number of libraries in one Supabase project. Each library uses its own schema, so its books, members, loans, staff profiles, settings, and other application records remain separate.

1. Run the updated `supabase/schema.sql` in the `public` schema and every existing library schema. This creates the shared library registry and the admin-only library management functions.
2. Before adding a new library in the app, create and provision its schema in Supabase SQL Editor. Prepend these two lines to the complete `supabase/schema.sql` (replace `library_north` with the new schema name):

       create schema if not exists library_north;
       set search_path to library_north, public;

   Keep both lines and the entire schema script in the same query. In **Project Settings → API → Exposed schemas**, add the new schema and save.
3. Sign in as an Administrator, open **Settings & Backup → Libraries**, and register the schema with its display name. It will then appear in the sign-in library selector on this and other browsers.

Administrators can rename a library's display name or unregister it from **Settings & Backup → Libraries**. Unregistering removes only its login-selector entry; the schema and all its data remain intact. Bootstrap libraries and the currently selected library cannot be unregistered.

There is no four-library limit. Schema names must be unique lowercase PostgreSQL identifiers. The first staff account registered for each schema becomes that library's Administrator; later accounts wait for approval.

Supabase Auth itself is project-wide and requires a globally unique email address. Use a distinct Auth account/email for each library's staff; the corresponding staff profile, role, and all member records are isolated in that library's schema. The selected library is remembered in the browser, and each schema has a separate saved sign-in session.

## What was ported
| Desktop | Web |
|---|---|
| Dashboard, Advanced dashboard | Dashboard + Reading Insights (charts) |
| Book Catalogue (+ Excel import/export, labels) | Catalogue — CSV import/export, Code-128 label printing |
| Members | Members — CSV import/export |
| Issue / Return (scanner friendly) | Issue / Return with live look-ups, same rules (inactive, status, double-issue, unpaid student fines) |
| Fines & Collections | Fines — auto-accruing overdue charges (SQL function), collections, history |
| Lost & Damaged, Stock Verification | Same, incl. unscanned→Missing/Present finish |
| Classroom / Individual Reading, Timetable | Same, with timetable-driven period times |
| Student History, Reading Insights, awards | Same |
| Reports / Export, PDFs | Report + CSV; **Print → Save as PDF** from the browser |
| Users & Activity, Backup | Supabase Auth + roles, activity log, JSON backup/restore |
| v2.1 acquisitions, reservations, open catalogue | Included (`#/catalogue` is public, no sign-in) |
| v2.3 non-accessioned holdings, student lifecycle, magazines | Full screens (the desktop had data layer only) |

## Security model
* Row-Level Security on every table: only **active** staff can read/write; deleting books/members is Administrator-only; the activity log can't be deleted.
* Public catalogue reads a view that exposes no member or loan data.
* A partial unique index guarantees one open loan per copy, even with simultaneous users.

## Not ported
Windows-only features: shared-network database folder, local SQLite file/USB backup, Tk PDF engine, the Flask student portal with member passwords (can be added as Supabase Auth members later).
Data migration: export Books/Members/Loans from the desktop app (Excel/CSV) and use the Import buttons; or INSERT from the SQLite dump.

## Layout
    index.html · css/styles.css · js/app.js (shell, router, auth) · js/api.js (Supabase + rules)
    js/pages/*.js (one per screen) · js/supabase-mock.js (demo backend) · supabase/schema.sql
