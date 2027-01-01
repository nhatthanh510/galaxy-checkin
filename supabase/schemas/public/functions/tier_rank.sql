CREATE OR REPLACE FUNCTION public.tier_rank (
  p_tier text
)
  RETURNS integer
  LANGUAGE sql
  IMMUTABLE
  AS $function$
  select case p_tier when 'vip' then 2 when 'regular' then 1 else 0 end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."tier_rank"(text) TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."tier_rank"(text) TO "service_role";

REVOKE ALL ON FUNCTION "public"."tier_rank"(text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."tier_rank"(text) TO "postgres";
