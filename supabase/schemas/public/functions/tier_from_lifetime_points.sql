CREATE OR REPLACE FUNCTION public.tier_from_lifetime_points (
  p_lifetime integer
)
  RETURNS text
  LANGUAGE sql
  IMMUTABLE
  AS $function$
  select case
    when coalesce(p_lifetime, 0) < 5  then 'new'
    when coalesce(p_lifetime, 0) < 20 then 'regular'
    else 'vip'
  end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."tier_from_lifetime_points"(integer) TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."tier_from_lifetime_points"(integer) TO "service_role";

REVOKE ALL ON FUNCTION "public"."tier_from_lifetime_points"(integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."tier_from_lifetime_points"(integer) TO "postgres";
