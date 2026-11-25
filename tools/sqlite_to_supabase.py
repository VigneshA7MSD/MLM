#!/usr/bin/env python3
"""Convert an existing School Library Manager SQLite database into a Supabase import script.

Usage:
    python sqlite_to_supabase.py  path/to/school_library.db  [output.sql]

Then run supabase/schema.sql in the Supabase SQL editor first, and afterwards paste/run the
generated output (default: import_data.sql).  The database file is opened read-only.

Staff accounts (users) and the activity log are NOT copied: passwords are hashed differently in
Supabase Auth.  Create staff in Supabase (Authentication -> Users) and add them in the app
(Users & Activity).  Portal passwords are also not copied; re-issue portal codes in the app.
"""
import sqlite3
import sys
from pathlib import Path

# (table, columns to copy, boolean columns, identity table?)
TABLES = [
    ("settings", ["key", "value"], [], False),
    ("books", ["accession_no", "barcode", "title", "subtitle", "author", "publisher", "publication_year", "isbn",
               "category", "language", "shelf_location", "price", "currency_code", "status", "created_at"], [], False),
    ("members", ["member_id", "full_name", "member_type", "class_section", "phone", "email", "active",
                 "student_status", "academic_year", "created_at"], ["active"], False),
    ("loans", ["id", "accession_no", "member_id", "issue_date", "due_date", "return_date", "note", "issued_by",
               "returned_by", "issued_at", "returned_at"], [], True),
    ("fine_charges", ["id", "member_id", "loan_id", "charge_type", "amount", "paid_amount", "description", "created_at"], [], True),
    ("fine_payments", ["id", "charge_id", "amount", "payment_date", "payment_method", "receipt_note"], [], True),
    ("stock_audits", ["id", "audit_name", "started_at", "finished_at"], [], True),
    ("stock_audit_scans", ["id", "audit_id", "accession_no", "scanned_at"], [], True),
    ("classroom_reading_sessions", ["id", "session_date", "class_section", "period_no", "period_minutes", "start_time",
                                    "end_time", "teacher_name", "book_accession_no", "total_students", "students_present",
                                    "activity", "notes", "created_at"], [], True),
    ("individual_student_reading", ["id", "reading_date", "class_section", "period_no", "period_minutes", "start_time",
                                    "end_time", "teacher_name", "member_id", "book_accession_no", "activity",
                                    "reading_status", "pages_read", "comprehension_score", "notes", "created_at"], [], True),
    ("class_timetable", ["weekday", "period_no", "period_name", "start_time", "end_time", "is_break", "class_section"], ["is_break"], False),
    ("book_acquisitions", ["id", "purchase_date", "supplier", "invoice_no", "title", "author", "isbn", "quantity",
                           "unit_cost", "currency_code", "notes", "created_at"], [], True),
    ("book_reservations", ["id", "member_id", "accession_no", "requested_at", "status", "updated_at"], [], True),
    ("non_accessioned_holdings", ["id", "register_no", "title", "holding_type", "author", "publisher", "publication_year",
                                  "isbn", "classification_no", "shelf_location", "quantity", "donor_supplier",
                                  "received_date", "remarks", "status", "created_at"], [], True),
    ("student_status_history", ["id", "member_id", "event_type", "academic_year", "from_class", "to_class",
                                "event_date", "remarks", "recorded_at"], [], True),
    ("magazine_subscriptions", ["id", "serial_no", "title", "publication_type", "publisher", "supplier", "frequency",
                                "custom_frequency", "language", "subscription_no", "cost", "currency_code", "start_date",
                                "end_date", "renewal_due", "delivery_address", "contact_person", "phone", "email",
                                "status", "notes", "created_at"], [], True),
    ("magazine_receipts", ["id", "subscription_id", "issue_serial", "issue_date", "received_date", "quantity", "remarks"], [], True),
]
# Columns that are Postgres `date` and must be NULL (not '') when empty.
DATE_COLS = {"loans": ["return_date"], "books": ["created_at"], "members": ["created_at"]}
TS_COLS = {"loans": ["issued_at", "returned_at"], "stock_audits": ["finished_at"]}


def lit(v, is_bool=False):
    if v is None:
        return "NULL"
    if is_bool:
        return "true" if int(v) else "false"
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, bytes):
        v = v.decode("utf-8", "replace")
    return "'" + str(v).replace("'", "''") + "'"


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "import_data.sql")
    con = sqlite3.connect(f"file:{src.resolve()}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    existing = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    lines = ["-- Generated by sqlite_to_supabase.py", "begin;"]
    totals = {}
    for table, cols, bools, identity in TABLES:
        if table not in existing:
            continue
        have = {r[1] for r in con.execute(f"PRAGMA table_info({table})")}
        use = [c for c in cols if c in have]
        rows = con.execute(f"SELECT {', '.join(use)} FROM {table}").fetchall()
        totals[table] = len(rows)
        if not rows:
            continue
        for i in range(0, len(rows), 200):
            chunk = rows[i:i + 200]
            values = []
            for r in chunk:
                vals = []
                for c in use:
                    v = r[c]
                    if v == "" and (c in DATE_COLS.get(table, []) or c in TS_COLS.get(table, [])):
                        v = None
                    vals.append(lit(v, c in bools))
                values.append("(" + ", ".join(vals) + ")")
            lines.append(f"insert into public.{table} ({', '.join(use)}) values\n  " + ",\n  ".join(values) +
                         "\non conflict do nothing;")
        if identity:
            lines.append(f"select setval(pg_get_serial_sequence('public.{table}','id'), coalesce((select max(id) from public.{table}),1));")
    lines.append("commit;")
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote {out}")
    for t, n in totals.items():
        print(f"  {t:32s} {n:>7d} rows")


if __name__ == "__main__":
    main()
