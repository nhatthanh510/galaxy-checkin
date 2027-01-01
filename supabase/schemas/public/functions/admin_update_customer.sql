CREATE OR REPLACE FUNCTION public.admin_update_customer (
  p_customer_id     uuid,
  p_name            text,
  p_points_balance  integer,
  p_birthday        date    DEFAULT NULL::date,
  p_lifetime_points integer DEFAULT NULL::integer,
  p_notes           text    DEFAULT NULL::text
)
  RETURNS public.customer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_customer public.customer;
  v_delta    integer;
begin
  if not public.is_admin() then
    raise exception 'not authorized';
  end if;

  select * into v_customer from public.customer where id = p_customer_id for update;
  if v_customer.id is null then
    raise exception 'customer not found';
  end if;

  v_delta := p_points_balance - v_customer.points_balance;

  update public.customer
    set name            = p_name,
        points_balance  = p_points_balance,
        birthday        = p_birthday,
        -- Only overwrite lifetime_points when a value is supplied; null leaves it.
        lifetime_points = coalesce(p_lifetime_points, customer.lifetime_points),
        -- null leaves notes as they are; '' clears them.
        notes           = case when p_notes is null then customer.notes
                               else nullif(btrim(p_notes), '') end
    where id = p_customer_id
    returning * into v_customer;

  -- Ledger only reflects points_balance movements, not lifetime edits.
  if v_delta <> 0 then
    insert into public.loyalty_transaction (customer_id, checkin_id, amount, reason)
    values (p_customer_id, null, v_delta, 'Admin adjustment');
  end if;

  return v_customer;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."admin_update_customer"(uuid, text, integer, date, integer, text) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."admin_update_customer"(uuid, text, integer, date, integer, text) TO "service_role";

REVOKE ALL ON FUNCTION "public"."admin_update_customer"(uuid, text, integer, date, integer, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_update_customer"(uuid, text, integer, date, integer, text) TO "postgres";

REVOKE ALL ON FUNCTION "public"."admin_update_customer"(uuid, text, integer, date, integer, text) FROM PUBLIC, "anon";
