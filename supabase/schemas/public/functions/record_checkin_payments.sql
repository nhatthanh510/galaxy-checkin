CREATE OR REPLACE FUNCTION public.record_checkin_payments (
  p_checkin_id uuid,
  p_payments   jsonb
)
  RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_checkin public.checkin%rowtype;
  v_entry jsonb;
  v_method text;
  v_amount integer;
  v_count integer := 0;
begin
  if not public.is_staff() then
    raise exception 'not_authorized';
  end if;

  if p_payments is null or jsonb_typeof(p_payments) <> 'array'
     or jsonb_array_length(p_payments) = 0 then
    return 0;
  end if;
  if jsonb_array_length(p_payments) > 10 then
    raise exception 'too_many_payments';
  end if;

  -- Lock the visit so two concurrent calls can't both pass the "no payments
  -- yet" check below.
  select * into v_checkin from public.checkin where id = p_checkin_id for update;
  if not found then
    raise exception 'checkin_not_found';
  end if;
  if v_checkin.created_at < now() - interval '1 hour' then
    raise exception 'checkin_too_old';
  end if;

  if exists (select 1 from public.payment where checkin_id = p_checkin_id) then
    return 0;
  end if;

  for v_entry in select * from jsonb_array_elements(p_payments) loop
    v_method := v_entry ->> 'method';
    v_amount := (v_entry ->> 'amount_cents')::integer;
    if v_method is null or v_method not in ('cash', 'card') then
      raise exception 'invalid_method';
    end if;
    -- Cap at $999.99 per entry: the salon never takes more for one visit.
    if v_amount is null or v_amount <= 0 or v_amount > 99999 then
      raise exception 'invalid_amount';
    end if;
    insert into public.payment (checkin_id, customer_id, branch_id, method, amount_cents)
    values (p_checkin_id, v_checkin.customer_id, v_checkin.branch_id, v_method, v_amount);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."record_checkin_payments"(uuid, jsonb) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."record_checkin_payments"(uuid, jsonb) TO "service_role";

REVOKE ALL ON FUNCTION "public"."record_checkin_payments"(uuid, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."record_checkin_payments"(uuid, jsonb) TO "postgres";

REVOKE ALL ON FUNCTION "public"."record_checkin_payments"(uuid, jsonb) FROM PUBLIC, "anon";
