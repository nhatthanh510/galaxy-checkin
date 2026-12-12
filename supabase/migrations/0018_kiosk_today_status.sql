-- Kiosk: today's status for a returning customer ------------------------------
-- A customer who has already checked in today and types their number again
-- (usually at the front desk, to pay) now sees their points and any reward they
-- can still take, instead of a dead-end "already checked in" message.
--
-- The kiosk needs two facts it can't read directly (no table access for the
-- kiosk role on checkin / loyalty_transaction):
--   checked_in_at     — time of today's first check-in, or null if none yet
--   reward_used_today — whether a reward was already redeemed/claimed today, so
--                       the kiosk keeps the "one reward per visit" rule on a
--                       second trip to the tablet
-- "Today" starts at p_day_start, the tablet's local midnight (same boundary as
-- customer_checked_in_today / create_checkin).
--
-- Idempotent: safe to re-run.

drop function if exists public.customer_today_status(uuid, timestamptz);

create function public.customer_today_status(
  p_customer_id uuid,
  p_day_start   timestamptz
)
returns table (
  checked_in_at     timestamptz,
  reward_used_today boolean
)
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
      where t.customer_id = p_customer_id
        and t.created_at >= p_day_start
        and (t.reason like 'Redeemed: %'
             or t.reason like 'Reward: %'
             or t.reason = 'Birthday discount claimed')
    );
$$;

revoke execute on function public.customer_today_status(uuid, timestamptz) from public, anon;
grant execute on function public.customer_today_status(uuid, timestamptz) to authenticated;
