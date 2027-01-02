CREATE OR REPLACE FUNCTION public.customer_today_status (
  p_customer_id uuid,
  p_day_start   timestamp with time zone
)
  RETURNS TABLE (
    checked_in_at     timestamp with time zone,
    reward_used_today boolean
  )
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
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
$function$;

GRANT EXECUTE ON FUNCTION "public"."customer_today_status"(uuid, timestamp WITH time zone) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."customer_today_status"(uuid, timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "public"."customer_today_status"(uuid, timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."customer_today_status"(uuid, timestamp WITH time zone) TO "postgres";

REVOKE ALL ON FUNCTION "public"."customer_today_status"(uuid, timestamp WITH time zone) FROM PUBLIC, "anon";
