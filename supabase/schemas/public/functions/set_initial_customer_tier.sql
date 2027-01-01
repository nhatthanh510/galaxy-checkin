CREATE OR REPLACE FUNCTION public.set_initial_customer_tier()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $function$
begin
  new.tier := public.tier_from_lifetime_points(new.lifetime_points);
  return new;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."set_initial_customer_tier"() TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."set_initial_customer_tier"() TO "service_role";

REVOKE ALL ON FUNCTION "public"."set_initial_customer_tier"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."set_initial_customer_tier"() TO "postgres";
