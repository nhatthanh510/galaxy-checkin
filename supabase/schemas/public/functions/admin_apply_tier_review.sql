CREATE OR REPLACE FUNCTION public.admin_apply_tier_review (
  p_ids uuid[]
)
  RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_window  integer;
  v_vip_min integer;
  v_reg_min integer;
  v_changed integer;
begin
  if not public.is_admin() then
    raise exception 'not authorized';
  end if;
  if p_ids is null or array_length(p_ids, 1) is null then
    return 0;
  end if;

  select tier_window_months, tier_vip_min_visits, tier_regular_min_visits
    into v_window, v_vip_min, v_reg_min
    from public.app_settings where id = true;
  v_window  := coalesce(v_window, 6);
  v_vip_min := coalesce(v_vip_min, 5);
  v_reg_min := coalesce(v_reg_min, 3);

  with counts as (
    select c.id, c.tier as current_tier, coalesce(c.lifetime_points, 0) as lifetime,
           count(*) filter (
             where ck.id is not null
               and ck.status <> 'cancelled'
               and ck.created_at >= now() - make_interval(months => v_window)
           ) as n
    from public.customer c
    left join public.checkin ck on ck.customer_id = c.id
    where c.id = any(p_ids) and not coalesce(c.tier_locked, false)
    group by c.id
  ),
  updated as (
    update public.customer cust
      set tier = public.next_tier(counts.current_tier, counts.n::integer,
                                  counts.lifetime, v_vip_min, v_reg_min)
      from counts
      where counts.id = cust.id
        and cust.tier <> public.next_tier(counts.current_tier, counts.n::integer,
                                          counts.lifetime, v_vip_min, v_reg_min)
      returning cust.id as customer_id, counts.current_tier as from_tier,
                cust.tier as to_tier, counts.n as n
  ),
  logged as (
    insert into public.tier_change (customer_id, from_tier, to_tier, source, visits_in_window)
    select customer_id, from_tier, to_tier, 'review', n from updated
    returning 1
  )
  select count(*) into v_changed from logged;
  return v_changed;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."admin_apply_tier_review"(uuid[]) TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."admin_apply_tier_review"(uuid[]) TO "service_role";

REVOKE ALL ON FUNCTION "public"."admin_apply_tier_review"(uuid[]) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_apply_tier_review"(uuid[]) TO "postgres";
