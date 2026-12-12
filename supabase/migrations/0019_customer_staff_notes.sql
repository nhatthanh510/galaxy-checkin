-- Staff-only customer notes ---------------------------------------------------
-- The admin "Staff notes" field (allergies, colour preferences — never shown on
-- the kiosk) shipped in client code (commit 8561ee8) without a migration: the
-- column and RPC changes were made directly on the hosted project. A database
-- built from migrations (local Docker, a new project) therefore lacked them, and
-- saving a customer in the admin failed with "Could not find the function
-- public.admin_update_customer(... p_notes ...)".
--
-- This captures that schema so migrations are the source of truth again. It is
-- written to be safe on the hosted project, where the pieces may already exist:
-- the column/constraint are added only if missing, and the two RPCs are
-- replaced in full.
--
-- Idempotent: safe to re-run.

-- 1. customer.notes — free text, capped at 140 chars (the admin form's NOTES_MAX).
alter table public.customer add column if not exists notes text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'customer_notes_max_len'
      and conrelid = 'public.customer'::regclass
  ) then
    -- NOT VALID: enforce on new writes without failing on any existing row.
    alter table public.customer
      add constraint customer_notes_max_len
      check (notes is null or char_length(notes) <= 140) not valid;
  end if;
end $$;

-- 2. admin_update_customer gains p_notes. Drop both the 5-arg (0011) and the
--    6-arg signature (may already exist on hosted) before recreating.
drop function if exists public.admin_update_customer(uuid, text, integer, date, integer);
drop function if exists public.admin_update_customer(uuid, text, integer, date, integer, text);

create function public.admin_update_customer(
  p_customer_id     uuid,
  p_name            text,
  p_points_balance  integer,
  p_birthday        date default null,
  p_lifetime_points integer default null,
  p_notes           text default null
)
returns public.customer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer public.customer;
  v_delta    integer;
begin
  if not public.is_admin() then
    raise exception 'not authorized';
  end if;

  select * into v_customer from public.customer where id = p_customer_id for update;
  if v_customer.id is null then
    raise exception 'customer not found';
  end if;

  v_delta := p_points_balance - v_customer.points_balance;

  update public.customer
    set name            = p_name,
        points_balance  = p_points_balance,
        birthday        = p_birthday,
        -- Only overwrite lifetime_points when a value is supplied; null leaves it.
        lifetime_points = coalesce(p_lifetime_points, customer.lifetime_points),
        -- null leaves notes as they are; '' clears them.
        notes           = case when p_notes is null then customer.notes
                               else nullif(btrim(p_notes), '') end
    where id = p_customer_id
    returning * into v_customer;

  -- Ledger only reflects points_balance movements, not lifetime edits.
  if v_delta <> 0 then
    insert into public.loyalty_transaction (customer_id, checkin_id, amount, reason)
    values (p_customer_id, null, v_delta, 'Admin adjustment');
  end if;

  return v_customer;
end;
$$;

revoke all on function
  public.admin_update_customer(uuid, text, integer, date, integer, text)
  from public, anon;
grant execute on function
  public.admin_update_customer(uuid, text, integer, date, integer, text)
  to authenticated;

-- 3. import_customers also takes notes. An empty value leaves a customer's
--    existing notes untouched (the CSV may not have a notes column).
create or replace function public.import_customers(p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row        jsonb;
  v_customer_id uuid;
  v_last       timestamptz;
  v_count      integer := 0;
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_last := nullif(v_row->>'last_visited', '')::timestamptz;

    insert into public.customer as c
      (phone, name, points_balance, visit_count, lifetime_points,
       birthday, marketing_consent, last_visit_at, notes)
    values (
      v_row->>'phone',
      v_row->>'name',
      coalesce((v_row->>'points_balance')::integer, 0),
      coalesce((v_row->>'visit_count')::integer, 0),
      coalesce((v_row->>'lifetime_points')::integer, 0),
      nullif(v_row->>'birthday', '')::date,
      coalesce((v_row->>'marketing_consent')::boolean, false),
      v_last,
      left(nullif(btrim(v_row->>'notes'), ''), 140)
    )
    on conflict (phone) do update set
      name              = excluded.name,
      points_balance    = excluded.points_balance,
      visit_count       = excluded.visit_count,
      lifetime_points   = excluded.lifetime_points,
      -- Don't blank an existing birthday/consent/notes if the import omitted it.
      birthday          = coalesce(excluded.birthday, c.birthday),
      marketing_consent = excluded.marketing_consent,
      last_visit_at     = greatest(c.last_visit_at, excluded.last_visit_at),
      notes             = coalesce(excluded.notes, c.notes)
    returning c.id into v_customer_id;

    -- One synthetic completed visit at the imported timestamp, if provided and
    -- the customer doesn't already have a checkin at that instant (idempotent
    -- re-import guard).
    if v_last is not null then
      insert into public.checkin (customer_id, status, created_at)
      select v_customer_id, 'completed', v_last
      where not exists (
        select 1 from public.checkin
        where customer_id = v_customer_id and created_at = v_last
      );
    end if;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.import_customers(jsonb) from public, anon;
grant execute on function public.import_customers(jsonb) to authenticated;
