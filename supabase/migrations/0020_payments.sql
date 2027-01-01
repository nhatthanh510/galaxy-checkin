-- Galaxy Check-In — payments (cash / card takings).
--
-- One row per payment entry. The kiosk adds entries as a step of the check-in
-- flow (amount + cash or card; a split payment is two rows), linked to that
-- visit. Admins read the totals and add / fix / delete entries afterwards —
-- including payments with no check-in (checkin_id null) for a customer who
-- never checked in.
--
-- Staff can WRITE a visit's payments through record_checkin_payments() but can
-- never read the table: takings are admin-only.
--
-- Idempotent (guarded DDL) so a partially applied `db push` can be re-run.

create table if not exists public.payment (
  id uuid primary key default gen_random_uuid(),
  -- Null for an admin entry with no check-in. Set null (not cascade) so deleting
  -- a visit or customer never silently removes money from the day's takings.
  checkin_id uuid references public.checkin (id) on delete set null,
  customer_id uuid references public.customer (id) on delete set null,
  branch_id uuid references public.branch (id) on delete set null,
  method text not null check (method in ('cash', 'card')),
  -- Integer cents: no float rounding when summing a day.
  amount_cents integer not null check (amount_cents > 0),
  -- When the money was taken. The kiosk uses now(); an admin back-filling a
  -- past day sets it explicitly. Day totals bucket on this, in local time.
  paid_at timestamptz not null default now(),
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists payment_paid_at_idx on public.payment (paid_at);
create index if not exists payment_checkin_id_idx on public.payment (checkin_id);

alter table public.payment enable row level security;

-- Admin-only table. No staff policy on purpose: staff must not see takings, and
-- the kiosk writes only through the SECURITY DEFINER function below.
drop policy if exists "admin manages payment" on public.payment;
create policy "admin manages payment" on public.payment
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Kiosk: record the payments of a just-created check-in.
--
-- p_payments: [{"method": "cash"|"card", "amount_cents": 4550}, ...]
-- Returns the number of rows written.
--
--  * Any logged-in staff/admin may call it (the kiosk runs signed in).
--  * customer / branch are copied from the check-in, not trusted from the caller.
--  * Only a check-in made in the last hour is accepted — this is the tail of the
--    kiosk flow, not a way for staff to edit history (admins fix mistakes).
--  * If the check-in already has payments it writes nothing and returns 0, so a
--    retry after a lost response can't double-count.
-- ---------------------------------------------------------------------------
drop function if exists public.record_checkin_payments(uuid, jsonb);

create function public.record_checkin_payments(p_checkin_id uuid, p_payments jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_checkin public.checkin%rowtype;
  v_entry jsonb;
  v_method text;
  v_amount integer;
  v_count integer := 0;
begin
  if not public.is_staff() then
    raise exception 'not_authorized';
  end if;

  if p_payments is null or jsonb_typeof(p_payments) <> 'array'
     or jsonb_array_length(p_payments) = 0 then
    return 0;
  end if;
  if jsonb_array_length(p_payments) > 10 then
    raise exception 'too_many_payments';
  end if;

  -- Lock the visit so two concurrent calls can't both pass the "no payments
  -- yet" check below.
  select * into v_checkin from public.checkin where id = p_checkin_id for update;
  if not found then
    raise exception 'checkin_not_found';
  end if;
  if v_checkin.created_at < now() - interval '1 hour' then
    raise exception 'checkin_too_old';
  end if;

  if exists (select 1 from public.payment where checkin_id = p_checkin_id) then
    return 0;
  end if;

  for v_entry in select * from jsonb_array_elements(p_payments) loop
    v_method := v_entry ->> 'method';
    v_amount := (v_entry ->> 'amount_cents')::integer;
    if v_method is null or v_method not in ('cash', 'card') then
      raise exception 'invalid_method';
    end if;
    -- Cap at $999.99 per entry: the salon never takes more for one visit.
    if v_amount is null or v_amount <= 0 or v_amount > 99999 then
      raise exception 'invalid_amount';
    end if;
    insert into public.payment (checkin_id, customer_id, branch_id, method, amount_cents)
    values (p_checkin_id, v_checkin.customer_id, v_checkin.branch_id, v_method, v_amount);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke execute on function public.record_checkin_payments(uuid, jsonb) from public, anon;
grant execute on function public.record_checkin_payments(uuid, jsonb) to authenticated;
