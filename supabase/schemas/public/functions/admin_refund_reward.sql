CREATE OR REPLACE FUNCTION public.admin_refund_reward (
  p_checkin_id uuid,
  p_program_id uuid,
  p_method     text,
  p_day_start  timestamp with time zone,
  p_day_end    timestamp with time zone
)
  RETURNS public.reward_refund
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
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
$function$;

GRANT EXECUTE ON FUNCTION "public"."admin_refund_reward"(uuid, uuid, text, timestamp WITH time zone, timestamp WITH time zone) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."admin_refund_reward"(uuid, uuid, text, timestamp WITH time zone, timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "public"."admin_refund_reward"(uuid, uuid, text, timestamp WITH time zone, timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_refund_reward"(uuid, uuid, text, timestamp WITH time zone, timestamp WITH time zone) TO "postgres";

REVOKE ALL ON FUNCTION "public"."admin_refund_reward"(uuid, uuid, text, timestamp WITH time zone, timestamp WITH time zone) FROM PUBLIC, "anon";
