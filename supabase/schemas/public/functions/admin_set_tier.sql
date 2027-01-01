CREATE OR REPLACE FUNCTION public.admin_set_tier (
  p_customer_id uuid,
  p_tier        text,
  p_locked      boolean
)
  RETURNS public.customer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_customer public.customer;
  v_old      text;
begin
  if not public.is_admin() then
    raise exception 'not authorized';
  end if;
  if p_tier not in ('new', 'regular', 'vip') then
    raise exception 'invalid tier: %', p_tier;
  end if;

  select * into v_customer from public.customer where id = p_customer_id for update;
  if v_customer.id is null then
    raise exception 'customer not found';
  end if;
  v_old := v_customer.tier;

  update public.customer
    set tier = p_tier, tier_locked = coalesce(p_locked, false)
    where id = p_customer_id
    returning * into v_customer;

  if p_tier <> v_old then
    insert into public.tier_change (customer_id, from_tier, to_tier, source, visits_in_window)
    values (p_customer_id, v_old, p_tier, 'manual', null);
  end if;

  return v_customer;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."admin_set_tier"(uuid, text, boolean) TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."admin_set_tier"(uuid, text, boolean) TO "service_role";

REVOKE ALL ON FUNCTION "public"."admin_set_tier"(uuid, text, boolean) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_set_tier"(uuid, text, boolean) TO "postgres";
