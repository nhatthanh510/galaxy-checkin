CREATE OR REPLACE FUNCTION public.is_staff()
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
  select exists (select 1 from public.profile p where p.id = auth.uid());
$function$;

GRANT EXECUTE ON FUNCTION "public"."is_staff"() TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."is_staff"() TO "service_role";

REVOKE ALL ON FUNCTION "public"."is_staff"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."is_staff"() TO "postgres";
