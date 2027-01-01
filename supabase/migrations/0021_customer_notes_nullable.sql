-- customer.notes is optional everywhere ----------------------------------------
-- 0019 defines `notes text` (nullable), and its functions rely on that:
-- admin_update_customer clears notes with nullif(btrim(p_notes), '') and
-- import_customers inserts null when the CSV has no notes.
--
-- The hosted project got an earlier, hand-applied version of that work: the
-- column as `text NOT NULL DEFAULT ''`, which 0019's "add column if not exists"
-- leaves as it is. With 0019's functions in place, clearing a customer's notes
-- or importing a customer without notes would be rejected there. This brings
-- the column in line with the migrations; on a database built from the
-- migrations every statement is a no-op.
--
-- Idempotent: safe to re-run.

alter table public.customer alter column notes drop not null;
alter table public.customer alter column notes drop default;

-- "No notes" is stored as null (what the functions write), not ''.
update public.customer set notes = null where notes is not null and btrim(notes) = '';
