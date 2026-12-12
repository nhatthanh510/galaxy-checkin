-- LOCAL DEVELOPMENT ONLY — login accounts for the Docker Supabase stack.
-- Run by `supabase start` / `supabase db reset` (config.jsonc → db.seed.sql_paths).
-- Never run against the hosted project: these are throwaway test credentials.
--
--   admin@galaxy.local / galaxy-local   (role: admin — kiosk + /admin)
--   staff@galaxy.local / galaxy-local   (role: staff — kiosk only)

do $$
declare
  v_user record;
  v_id   uuid;
begin
  for v_user in
    select * from (values
      ('admin@galaxy.local', 'admin'::public.user_role),
      ('staff@galaxy.local', 'staff'::public.user_role)
    ) as u(email, role)
  loop
    if exists (select 1 from auth.users where email = v_user.email) then
      continue;
    end if;
    v_id := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
      v_user.email, extensions.crypt('galaxy-local', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(),
      '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), v_id, v_id::text,
      jsonb_build_object('sub', v_id::text, 'email', v_user.email, 'email_verified', true),
      'email', now(), now(), now()
    );

    -- The on_auth_user_created trigger made a 'staff' profile; set the role.
    update public.profile set role = v_user.role where id = v_id;
  end loop;
end $$;
