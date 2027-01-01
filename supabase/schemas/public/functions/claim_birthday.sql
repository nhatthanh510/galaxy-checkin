CREATE OR REPLACE FUNCTION public.claim_birthday (
  p_customer_id uuid
)
  RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_year integer := extract(year from now())::integer;
begin
  update public.customer set birthday_redeemed_year = v_year where id = p_customer_id;
  if not found then
    raise exception 'customer not found';
  end if;

  insert into public.loyalty_transaction (customer_id, checkin_id, amount, reason)
  values (p_customer_id, null, 0, 'Birthday discount claimed');

  return v_year;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."claim_birthday"(uuid) TO PUBLIC, "authenticated";

GRANT EXECUTE ON FUNCTION "public"."claim_birthday"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "public"."claim_birthday"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_birthday"(uuid) TO "postgres";

REVOKE ALL ON FUNCTION "public"."claim_birthday"(uuid) FROM "anon";
