SELECT cron.schedule_in_database('daily-birthday-sms', '0 9 * * *', 'select public.run_birthday_sms()', 'postgres', NULL, true);

SELECT cron.schedule_in_database('monthly-tier-review', '0 10 1 * *', 'select public.run_tier_review()', 'postgres', NULL, true);
