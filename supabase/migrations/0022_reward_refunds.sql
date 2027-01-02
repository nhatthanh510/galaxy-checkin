-- Galaxy Check-In — a reward used after the visit was paid.
--
-- Rewards are normally picked on the kiosk's payment step, before the money is
-- recorded. When a customer forgot, an admin redeems it against the visit: the
-- payment stays as it was and the money given back is its own row here, so the
-- history always says why a total changed, who changed it and when.
--
-- A refund counts on the day of the VISIT (paid_at), not the day it was made.
-- Undoing one keeps the row (undone_at) and gives the reward back.
--
-- Admin-only. Rows are written only by the two functions below.
--
-- Idempotent (guarded DDL) so a partially applied `db push` can be re-run.

create table if not exists public.reward_refund (
  id uuid primary key default gen_random_uuid(),
  -- Set null (not cascade), like payment: deleting a visit or customer must not
  -- change the day's takings.
  checkin_id uuid references public.checkin (id) on delete set null,
  customer_id uuid references public.customer (id) on delete set null,
  branch_id uuid references public.branch (id) on delete set null,
  program_id uuid references public.loyalty_program (id) on delete set null,
  loyalty_transaction_id uuid references public.loyalty_transaction (id) on delete set null,
  -- What was given, as text: the program can change or be deleted later.
  label text not null,
  -- How the money was given back.
  method text not null check (method in ('cash', 'card')),
  amount_cents integer not null check (amount_cents > 0),
  paid_at timestamptz not null,
  -- What undo gives back.
  points_spent integer not null default 0,
  claimed_year integer,
  previous_claimed_year integer,
  created_by uuid default auth.uid() references public.profile (id) on delete set null,
  created_at timestamptz not null default now(),
  undone_by uuid references public.profile (id) on delete set null,
  undone_at timestamptz
);

create index if not exists reward_refund_paid_at_idx on public.reward_refund (paid_at);
-- One refund in force per visit (undone ones don't count).
create unique index if not exists reward_refund_one_per_checkin_idx
  on public.reward_refund (checkin_id) where (undone_at is null);

alter table public.reward_refund enable row level security;

drop policy if exists "admin reads reward_refund" on public.reward_refund;
create policy "admin reads reward_refund" on public.reward_refund
  for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Admin: redeem a reward against a visit that was already paid.
--
--  * p_day_start / p_day_end: the visit's local day, from the browser (the
--    database doesn't know the salon's timezone). Used for "one reward per
--    visit" and for the year of a once-a-year reward.
--  * The amount is worked out here: what is left to pay is rounded to a whole
--    dollar, .50 and up rounding up — the same rule as amountAfterReward() in
--    src/lib/reward.ts — and the difference is the refund.
-- ---------------------------------------------------------------------------
create or replace function public.admin_refund_reward(
  p_checkin_id uuid,
  p_program_id uuid,
  p_method text,
  p_day_start timestamptz,
  p_day_end timestamptz
)
returns public.reward_refund
language plpgsql
security definer
set search_path = public
as $$
declare
  v_checkin public.checkin;
  v_customer public.customer;
  v_program public.loyalty_program;
  v_refund public.reward_refund;
  v_paid integer;
  v_to_pay integer;
  v_value numeric;
  v_type public.reward_type;
  v_points integer := 0;
  v_year integer;
  v_previous_year integer;
  v_reason text;
  v_tx uuid;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can refund a reward.';
  end if;
  if p_method is null or p_method not in ('cash', 'card') then
    raise exception 'Choose cash or card.';
  end if;

  select * into v_checkin from public.checkin where id = p_checkin_id for update;
  if not found then
    raise exception 'This check-in no longer exists.';
  end if;
  if v_checkin.status = 'cancelled' then
    raise exception 'This check-in was cancelled.';
  end if;
  if p_day_start is null or p_day_end is null
     or v_checkin.created_at < p_day_start or v_checkin.created_at >= p_day_end then
    raise exception 'The day given does not match this check-in.';
  end if;

  select * into v_customer from public.customer where id = v_checkin.customer_id for update;

  select coalesce(sum(amount_cents), 0) into v_paid
    from public.payment where checkin_id = p_checkin_id;
  if v_paid = 0 then
    raise exception 'This check-in has no payment to refund.';
  end if;

  -- One reward per visit. A redeem not tied to a check-in (kiosk, or admin
  -- without a visit) belongs to the visit of the same day.
  if exists (
    select 1 from public.loyalty_transaction t
    where t.customer_id = v_customer.id
      and (t.checkin_id = p_checkin_id
           or (t.checkin_id is null and t.created_at >= p_day_start and t.created_at < p_day_end))
      and (t.reason like 'Redeemed: %'
           or t.reason like 'Reward: %'
           or t.reason = 'Birthday discount claimed')
  ) then
    raise exception 'A reward was already used on this visit.';
  end if;

  select * into v_program from public.loyalty_program where id = p_program_id and active;
  if not found then
    raise exception 'This reward is no longer active.';
  end if;

  v_type := v_program.reward_type;
  v_value := v_program.reward_value;
  if v_program.trigger_type = 'date_window' then
    -- Birthday: the percent comes from the customer's tier, not the program.
    v_type := 'percent';
    select case v_customer.tier
             when 'vip' then s.birthday_percent_vip
             when 'regular' then s.birthday_percent_regular
             else s.birthday_percent_new
           end
      into v_value from public.app_settings s limit 1;
  end if;

  if v_type = 'percent' then
    v_to_pay := round(v_paid * (100 - v_value) / 10000) * 100;
  else
    v_to_pay := round((v_paid - v_value * 100) / 100) * 100;
  end if;
  v_to_pay := least(v_paid, greatest(0, v_to_pay));
  if v_to_pay = v_paid then
    raise exception 'This reward takes nothing off this payment.';
  end if;

  if v_program.trigger_type = 'points' then
    v_points := v_program.points_per_reward;
    if v_customer.points_balance < v_points then
      raise exception 'Not enough points (has %, needs %).', v_customer.points_balance, v_points;
    end if;
    update public.customer set points_balance = points_balance - v_points
      where id = v_customer.id;
    v_reason := 'Redeemed: ' || v_program.name;
  else
    -- Once per calendar year, in the year of the visit. Midday of the local day
    -- falls in the right year whatever the timezone.
    v_year := extract(year from (p_day_start + interval '12 hours') at time zone 'UTC')::integer;
    v_previous_year := v_customer.birthday_redeemed_year;
    if v_previous_year >= v_year then
      raise exception 'This reward was already claimed for %.', v_year;
    end if;
    update public.customer set birthday_redeemed_year = v_year where id = v_customer.id;
    v_reason := 'Reward: ' || v_program.name;
  end if;

  insert into public.loyalty_transaction (customer_id, checkin_id, amount, reason)
  values (v_customer.id, p_checkin_id, -v_points, v_reason)
  returning id into v_tx;

  insert into public.reward_refund
    (checkin_id, customer_id, branch_id, program_id, loyalty_transaction_id, label, method,
     amount_cents, paid_at, points_spent, claimed_year, previous_claimed_year)
  values
    (p_checkin_id, v_customer.id, v_checkin.branch_id, v_program.id, v_tx,
     v_program.name || ' (' ||
       case when v_type = 'percent' then trim_scale(v_value) || '%' else '$' || trim_scale(v_value) end
       || ' off)',
     p_method, v_paid - v_to_pay, v_checkin.created_at, v_points, v_year, v_previous_year)
  returning * into v_refund;

  return v_refund;
end;
$$;

revoke execute on function public.admin_refund_reward(uuid, uuid, text, timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_refund_reward(uuid, uuid, text, timestamptz, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: undo a refund made by mistake. The payment total and the reward come
-- back together. Undoing twice does nothing the second time.
-- ---------------------------------------------------------------------------
create or replace function public.admin_undo_reward_refund(p_refund_id uuid)
returns public.reward_refund
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refund public.reward_refund;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can undo a refund.';
  end if;

  select * into v_refund from public.reward_refund where id = p_refund_id for update;
  if not found then
    raise exception 'This refund no longer exists.';
  end if;
  if v_refund.undone_at is not null then
    return v_refund;
  end if;

  if v_refund.customer_id is not null then
    update public.customer
      set points_balance = points_balance + v_refund.points_spent,
          birthday_redeemed_year = case
            when v_refund.claimed_year is not null and birthday_redeemed_year = v_refund.claimed_year
              then v_refund.previous_claimed_year
            else birthday_redeemed_year
          end
      where id = v_refund.customer_id;

    -- Keep the original line, reworded so it no longer counts as a reward used
    -- (the Report and the one-per-visit checks go by the start of the reason).
    update public.loyalty_transaction set reason = 'Undone: ' || reason
      where id = v_refund.loyalty_transaction_id;
    insert into public.loyalty_transaction (customer_id, checkin_id, amount, reason)
    values (v_refund.customer_id, v_refund.checkin_id, v_refund.points_spent,
            'Reward given back: ' || v_refund.label);
  end if;

  update public.reward_refund set undone_at = now(), undone_by = auth.uid()
    where id = p_refund_id
    returning * into v_refund;
  return v_refund;
end;
$$;

revoke execute on function public.admin_undo_reward_refund(uuid) from public, anon;
grant execute on function public.admin_undo_reward_refund(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- "Reward used today" (0018): a reward redeemed today against an EARLIER visit
-- is not today's reward.
-- ---------------------------------------------------------------------------
create or replace function public.customer_today_status(
  p_customer_id uuid,
  p_day_start timestamptz
)
returns table (checked_in_at timestamptz, reward_used_today boolean)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select min(c.created_at) from public.checkin c
      where c.customer_id = p_customer_id
        -- Same rule as create_checkin's once-per-day guard (any status).
        and c.created_at >= p_day_start),
    exists (
      select 1 from public.loyalty_transaction t
      left join public.checkin v on v.id = t.checkin_id
      where t.customer_id = p_customer_id
        and t.created_at >= p_day_start
        and (v.id is null or v.created_at >= p_day_start)
        and (t.reason like 'Redeemed: %'
             or t.reason like 'Reward: %'
             or t.reason = 'Birthday discount claimed')
    );
$$;
