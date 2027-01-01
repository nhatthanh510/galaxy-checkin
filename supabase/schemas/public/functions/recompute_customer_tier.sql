CREATE OR REPLACE FUNCTION public.recompute_customer_tier (
  p_customer_id uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_window   integer;
  v_vip_min  integer;
  v_reg_min  integer;
  v_n        integer;
  v_lifetime integer;
  v_current  text;
  v_locked   boolean;
  v_next     text;
begin
  select tier_window_months, tier_vip_min_visits, tier_regular_min_visits
    into v_window, v_vip_min, v_reg_min
    from public.app_settings where id = true;
  v_window  := coalesce(v_window, 6);
  v_vip_min := coalesce(v_vip_min, 5);
  v_reg_min := coalesce(v_reg_min, 3);

  select lifetime_points, tier, tier_locked
    into v_lifetime, v_current, v_locked
    from public.customer where id = p_customer_id;
  if not found then return; end if;
  if coalesce(v_locked, false) then return; end if;  -- pinned: never auto-adjust

  select count(*) into v_n
    from public.checkin
    where customer_id = p_customer_id
      and status <> 'cancelled'
      and created_at >= now() - make_interval(months => v_window);

  v_next := public.next_tier(v_current, v_n, coalesce(v_lifetime, 0), v_vip_min, v_reg_min);

  if v_next <> v_current then
    update public.customer set tier = v_next where id = p_customer_id;
    insert into public.tier_change (customer_id, from_tier, to_tier, source, visits_in_window)
    values (p_customer_id, v_current, v_next, 'checkin', v_n);
  end if;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."recompute_customer_tier"(uuid) TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."recompute_customer_tier"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "public"."recompute_customer_tier"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."recompute_customer_tier"(uuid) TO "postgres";
