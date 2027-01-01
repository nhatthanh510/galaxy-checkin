CREATE OR REPLACE FUNCTION public.lookup_customer_by_phone (
  p_phone text
)
  RETURNS SETOF public.customer
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
  select * from public.customer where phone = p_phone limit 1;
$function$;

GRANT EXECUTE ON FUNCTION "public"."lookup_customer_by_phone"(text) TO PUBLIC, "authenticated";

GRANT EXECUTE ON FUNCTION "public"."lookup_customer_by_phone"(text) TO "service_role";

REVOKE ALL ON FUNCTION "public"."lookup_customer_by_phone"(text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."lookup_customer_by_phone"(text) TO "postgres";

REVOKE ALL ON FUNCTION "public"."lookup_customer_by_phone"(text) FROM "anon";
