CREATE OR REPLACE FUNCTION public.import_customers (
  p_rows jsonb
)
  RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_row        jsonb;
  v_customer_id uuid;
  v_last       timestamptz;
  v_count      integer := 0;
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_last := nullif(v_row->>'last_visited', '')::timestamptz;

    insert into public.customer as c
      (phone, name, points_balance, visit_count, lifetime_points,
       birthday, marketing_consent, last_visit_at, notes)
    values (
      v_row->>'phone',
      v_row->>'name',
      coalesce((v_row->>'points_balance')::integer, 0),
      coalesce((v_row->>'visit_count')::integer, 0),
      coalesce((v_row->>'lifetime_points')::integer, 0),
      nullif(v_row->>'birthday', '')::date,
      coalesce((v_row->>'marketing_consent')::boolean, false),
      v_last,
      left(nullif(btrim(v_row->>'notes'), ''), 140)
    )
    on conflict (phone) do update set
      name              = excluded.name,
      points_balance    = excluded.points_balance,
      visit_count       = excluded.visit_count,
      lifetime_points   = excluded.lifetime_points,
      -- Don't blank an existing birthday/consent/notes if the import omitted it.
      birthday          = coalesce(excluded.birthday, c.birthday),
      marketing_consent = excluded.marketing_consent,
      last_visit_at     = greatest(c.last_visit_at, excluded.last_visit_at),
      notes             = coalesce(excluded.notes, c.notes)
    returning c.id into v_customer_id;

    -- One synthetic completed visit at the imported timestamp, if provided and
    -- the customer doesn't already have a checkin at that instant (idempotent
    -- re-import guard).
    if v_last is not null then
      insert into public.checkin (customer_id, status, created_at)
      select v_customer_id, 'completed', v_last
      where not exists (
        select 1 from public.checkin
        where customer_id = v_customer_id and created_at = v_last
      );
    end if;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."import_customers"(jsonb) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."import_customers"(jsonb) TO "service_role";

REVOKE ALL ON FUNCTION "public"."import_customers"(jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."import_customers"(jsonb) TO "postgres";

REVOKE ALL ON FUNCTION "public"."import_customers"(jsonb) FROM PUBLIC, "anon";
