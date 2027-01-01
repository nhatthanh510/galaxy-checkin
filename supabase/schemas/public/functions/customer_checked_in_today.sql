CREATE OR REPLACE FUNCTION public.customer_checked_in_today (
  p_customer_id uuid,
  p_day_start   timestamp with time zone
)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
  select exists (
    select 1 from public.checkin
    where customer_id = p_customer_id
      and created_at >= p_day_start
  );
$function$;

GRANT EXECUTE ON FUNCTION "public"."customer_checked_in_today"(uuid, timestamp WITH time zone) TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."customer_checked_in_today"(uuid, timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "public"."customer_checked_in_today"(uuid, timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."customer_checked_in_today"(uuid, timestamp WITH time zone) TO "postgres";
