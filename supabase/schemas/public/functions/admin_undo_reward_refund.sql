CREATE OR REPLACE FUNCTION public.admin_undo_reward_refund (
  p_refund_id uuid
)
  RETURNS public.reward_refund
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_refund public.reward_refund;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can undo a refund.';
  end if;

  select * into v_refund from public.reward_refund where id = p_refund_id for update;
  if not found then
    raise exception 'This refund no longer exists.';
  end if;
  if v_refund.undone_at is not null then
    return v_refund;
  end if;

  if v_refund.customer_id is not null then
    update public.customer
      set points_balance = points_balance + v_refund.points_spent,
          birthday_redeemed_year = case
            when v_refund.claimed_year is not null and birthday_redeemed_year = v_refund.claimed_year
              then v_refund.previous_claimed_year
            else birthday_redeemed_year
          end
      where id = v_refund.customer_id;

    -- Keep the original line, reworded so it no longer counts as a reward used
    -- (the Report and the one-per-visit checks go by the start of the reason).
    update public.loyalty_transaction set reason = 'Undone: ' || reason
      where id = v_refund.loyalty_transaction_id;
    insert into public.loyalty_transaction (customer_id, checkin_id, amount, reason)
    values (v_refund.customer_id, v_refund.checkin_id, v_refund.points_spent,
            'Reward given back: ' || v_refund.label);
  end if;

  update public.reward_refund set undone_at = now(), undone_by = auth.uid()
    where id = p_refund_id
    returning * into v_refund;
  return v_refund;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."admin_undo_reward_refund"(uuid) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."admin_undo_reward_refund"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "public"."admin_undo_reward_refund"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_undo_reward_refund"(uuid) TO "postgres";

REVOKE ALL ON FUNCTION "public"."admin_undo_reward_refund"(uuid) FROM PUBLIC, "anon";
