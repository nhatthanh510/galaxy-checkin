CREATE OR REPLACE FUNCTION public.queue_notification (
  p_customer_id uuid,
  p_checkin_id  uuid,
  p_channel     public.notification_channel,
  p_to_address  text,
  p_template    text,
  p_payload     jsonb                       DEFAULT '{}'::jsonb
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_id uuid;
begin
  insert into public.notification
    (customer_id, checkin_id, channel, to_address, template, payload, status)
  values
    (p_customer_id, p_checkin_id, p_channel, p_to_address, p_template, p_payload, 'stubbed')
  returning id into v_id;
  return v_id;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."queue_notification"(uuid, uuid, public.notification_channel, text, text, jsonb) TO PUBLIC, "authenticated";

GRANT EXECUTE ON FUNCTION "public"."queue_notification"(uuid, uuid, public.notification_channel, text, text, jsonb) TO "service_role";

REVOKE ALL ON FUNCTION "public"."queue_notification"(uuid, uuid, public.notification_channel, text, text, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."queue_notification"(uuid, uuid, public.notification_channel, text, text, jsonb) TO "postgres";

REVOKE ALL ON FUNCTION "public"."queue_notification"(uuid, uuid, public.notification_channel, text, text, jsonb) FROM "anon";
