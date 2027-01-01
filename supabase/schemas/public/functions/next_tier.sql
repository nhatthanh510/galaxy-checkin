CREATE OR REPLACE FUNCTION public.next_tier (
  p_current  text,
  p_n        integer,
  p_lifetime integer,
  p_vip_min  integer,
  p_reg_min  integer
)
  RETURNS text
  LANGUAGE plpgsql
  IMMUTABLE
  AS $function$
declare
  v_allowed_rank integer;
  v_earned_rank  integer;
  v_target_rank  integer;
  v_current_rank integer;
begin
  -- Activity gate: how high recent visits let the customer stand.
  if    p_n >= p_vip_min then v_allowed_rank := 2;
  elsif p_n >= p_reg_min then v_allowed_rank := 1;
  else                        v_allowed_rank := 0;
  end if;

  -- Earned ceiling: activity can't push a customer above what points earned.
  v_earned_rank  := public.tier_rank(public.tier_from_lifetime_points(p_lifetime));
  v_target_rank  := least(v_allowed_rank, v_earned_rank);
  v_current_rank := public.tier_rank(p_current);

  -- Step ONE level toward target (down for decay, up for recovery).
  if    v_current_rank > v_target_rank then v_current_rank := v_current_rank - 1;
  elsif v_current_rank < v_target_rank then v_current_rank := v_current_rank + 1;
  end if;

  return public.tier_from_rank(v_current_rank);
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."next_tier"(text, integer, integer, integer, integer) TO PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."next_tier"(text, integer, integer, integer, integer) TO "service_role";

REVOKE ALL ON FUNCTION "public"."next_tier"(text, integer, integer, integer, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."next_tier"(text, integer, integer, integer, integer) TO "postgres";
