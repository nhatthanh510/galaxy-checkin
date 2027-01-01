CREATE OR REPLACE FUNCTION public.tier_from_rank (
  p_rank integer
)
  RETURNS text
  LANGUAGE sql
  IMMUTABLE
  AS $function$
  select case p_rank when 2 then 'vip' when 1 then 'regular' else 'new' end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."tier_from_rank"(integer) TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."tier_from_rank"(integer) TO "service_role";

REVOKE ALL ON FUNCTION "public"."tier_from_rank"(integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."tier_from_rank"(integer) TO "postgres";
