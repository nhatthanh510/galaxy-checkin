CREATE OR REPLACE FUNCTION public.run_birthday_sms()
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_base text;
  v_key  text;
begin
  select value into v_base from public.app_secret where key = 'edge_url';
  select value into v_key  from public.app_secret where key = 'service_role_key';
  if v_base is null or v_key is null then
    raise notice 'run_birthday_sms: app_secret edge_url/service_role_key not set; skipping';
    return;
  end if;

  perform net.http_post(
    url     := v_base || '/send-birthday-sms',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'Authorization', 'Bearer ' || v_key
               ),
    body    := '{}'::jsonb
  );
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."run_birthday_sms"() TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."run_birthday_sms"() TO "service_role";

REVOKE ALL ON FUNCTION "public"."run_birthday_sms"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."run_birthday_sms"() TO "postgres";
