CREATE OR REPLACE FUNCTION public.touch_customer_last_visit()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
begin
  update public.customer
    set last_visit_at = greatest(coalesce(last_visit_at, new.created_at), new.created_at),
        last_visit_branch_id = case
          when last_visit_at is null or new.created_at >= last_visit_at
            then new.branch_id
          else last_visit_branch_id
        end
    where id = new.customer_id;
  return new;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."touch_customer_last_visit"() TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."touch_customer_last_visit"() TO "service_role";

REVOKE ALL ON FUNCTION "public"."touch_customer_last_visit"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."touch_customer_last_visit"() TO "postgres";
