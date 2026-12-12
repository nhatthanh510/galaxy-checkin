-- LOCAL ONLY: a year of sample activity for testing the admin Report.
--
-- Loaded by `yarn db:reset` (supabase/config.jsonc) and re-runnable at any time
-- with `yarn db:seed:report`: every run first deletes the previous sample data,
-- then builds a fresh year that ends now (nothing is dated in the future, like
-- real data: run it again later in the day for a fuller Today).
--
-- Everything it creates is tagged so it can't be mistaken for real data:
--   customers  name "Sample …", phone 0499 000 001 – 0499 000 180
--   branches   "Sample City", "Sample Beach", "Sample Mall"
-- Remove it with `yarn db:seed:report:clear`.
--
-- Needs the loyalty programs and services from seed.sql. The hosted project
-- never loads seed files.

-- Clear the previous run (check-ins, picked services and points history go
-- with the customers).
delete from customer where phone like '0499%' and name like 'Sample %';
delete from branch where name in ('Sample City', 'Sample Beach', 'Sample Mall');

insert into branch (name, slug, active)
values ('Sample City', 'sample-city', true),
       ('Sample Beach', 'sample-beach', true),
       ('Sample Mall', 'sample-mall', true);

do $$
declare
  tz constant text := 'Australia/Hobart';
  today date := (now() at time zone tz)::date;
  branches uuid[] := array(select id from branch where name like 'Sample %' order by name);
  svcs uuid[] := array(select id from service where active order by name);
  first_names text[] := array['Linh','Mai','Anh','Thu','Hoa','Lan','Ngoc','Trang','Vy','Kim',
    'Emma','Olivia','Chloe','Mia','Grace','Sophie','Ava','Ruby','Zoe','Ella',
    'Jack','Noah','Liam','Leo','Sam','Ben','Tom','Max','Ivy','Lily'];
  last_names text[] := array['Nguyen','Tran','Le','Pham','Hoang','Vo','Smith','Jones','Brown','Wilson',
    'Taylor','Martin','Lee','White','King','Walker','Hall','Young','Wright','Scott'];
  i int; cust uuid; home uuid; br uuid; ck uuid; ok boolean;
  first_day date; stop_day date; d date; gap int; hr int; ts timestamptz;
  pts int; visits int; bday date; claimed_year int;
begin
  perform setseed(0.2026);

  for i in 1..180 loop
    -- First visit somewhere in the last year (more of them early on); about a
    -- third stop coming at some point; each visits every 1-6 weeks.
    first_day := today - (365 * sqrt(random()))::int;
    stop_day := case when random() < 0.35
                     then first_day + (random() * (today - first_day))::int
                     else today end;
    gap := 7 + (random() * 35)::int;
    bday := case when random() < 0.6
                 then make_date(1970 + (random() * 35)::int, 1 + floor(random() * 12)::int,
                                1 + floor(random() * 28)::int) end;
    home := branches[1 + floor(random() * 3)::int];

    insert into customer (phone, name, birthday, marketing_consent,
                          points_balance, lifetime_points, visit_count)
    values ('0499' || lpad(i::text, 6, '0'),
            'Sample ' || first_names[1 + floor(random() * 30)::int] || ' '
                      || last_names[1 + floor(random() * 20)::int],
            bday, random() < 0.7, 0, 0, 0)
    returning id into cust;

    pts := 0; visits := 0; claimed_year := null;
    d := first_day;
    while d <= stop_day loop
      br := case when random() < 0.85 then home else branches[1 + floor(random() * 3)::int] end;
      -- 9am-7pm, busiest around lunch and mid-afternoon; Fri/Sat run later.
      hr := 9 + least(10, floor((random() + random() + random()) * 3.3)::int)
              + case when extract(isodow from d) in (5, 6) and random() < 0.3 then 1 else 0 end;
      ts := (d + make_time(least(hr, 20), floor(random() * 60)::int, 0)) at time zone tz;
      exit when ts > now();  -- like real data, nothing in the future
      ok := random() >= 0.02;  -- ~2% cancelled

      insert into checkin (customer_id, status, created_at, branch_id)
      values (cust, case when ok then 'completed' else 'cancelled' end::checkin_status, ts, br)
      returning id into ck;

      if ok then
        visits := visits + 1;
        pts := pts + 1;
        insert into checkin_service (checkin_id, service_id)
          select ck, s from unnest(svcs) s order by random()
          limit (case when random() < 0.12 then 0 when random() < 0.65 then 1
                      when random() < 0.9 then 2 else 3 end);
        insert into loyalty_transaction (customer_id, checkin_id, amount, reason, created_at)
          values (cust, ck, 1, 'Earned at check-in', ts);

        -- Sometimes redeem once they can (one reward per visit).
        if pts >= 20 and random() < 0.35 then
          pts := pts - 20;
          insert into loyalty_transaction (customer_id, amount, reason, created_at)
            values (cust, -20, 'Redeemed: Big Spender', ts + interval '4 minutes');
        elsif pts >= 10 and random() < 0.45 then
          pts := pts - 10;
          insert into loyalty_transaction (customer_id, amount, reason, created_at)
            values (cust, -10, 'Redeemed: 10 Point', ts + interval '4 minutes');
        elsif bday is not null and extract(month from d) = extract(month from bday)
              and claimed_year is distinct from extract(year from d)::int and random() < 0.6 then
          claimed_year := extract(year from d)::int;
          insert into loyalty_transaction (customer_id, amount, reason, created_at)
            values (cust, 0, 'Birthday discount claimed', ts + interval '4 minutes');
        end if;
      end if;

      d := d + greatest(3, gap + ((random() - 0.5) * gap * 0.6)::int);
    end loop;

    -- Make sure today and yesterday each get a normal-looking full day: a few
    -- of the customers still coming in also visit on those days.
    foreach d in array array[today - 1, today] loop
      if stop_day = today and first_day < d and random() < 0.06
         and not exists (select 1 from checkin k where k.customer_id = cust
                         and (k.created_at at time zone tz)::date = d) then
        hr := 9 + least(10, floor((random() + random() + random()) * 3.3)::int);
        ts := (d + make_time(hr, floor(random() * 60)::int, 0)) at time zone tz;
        continue when ts > now();
        insert into checkin (customer_id, status, created_at, branch_id)
        values (cust, 'completed', ts, home) returning id into ck;
        insert into checkin_service (checkin_id, service_id)
          select ck, s from unnest(svcs) s order by random() limit 1 + floor(random() * 2)::int;
        insert into loyalty_transaction (customer_id, checkin_id, amount, reason, created_at)
          values (cust, ck, 1, 'Earned at check-in', ts);
        visits := visits + 1;
        pts := pts + 1;
      end if;
    end loop;

    update customer set
      points_balance = pts,
      lifetime_points = visits,
      visit_count = visits,
      birthday_redeemed_year = claimed_year,
      tier = case when visits >= 20 then 'vip' when visits >= 5 then 'regular' else 'new' end,
      last_visit_at = (select max(created_at) from checkin
                       where customer_id = cust and status = 'completed'),
      last_visit_branch_id = (select branch_id from checkin
                              where customer_id = cust and status = 'completed'
                              order by created_at desc limit 1)
    where id = cust;
  end loop;
end $$;
