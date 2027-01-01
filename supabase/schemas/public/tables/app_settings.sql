CREATE TABLE "public"."app_settings" (
  "id"                       boolean                  NOT NULL DEFAULT true,
  "birthday_days_before"     integer                  NOT NULL DEFAULT 7,
  "birthday_days_after"      integer                  NOT NULL DEFAULT 7,
  "updated_at"               timestamp with time zone NOT NULL DEFAULT now(),
  "birthday_percent_new"     integer                  NOT NULL DEFAULT 10,
  "birthday_percent_regular" integer                  NOT NULL DEFAULT 15,
  "birthday_percent_vip"     integer                  NOT NULL DEFAULT 20,
  "tier_window_months"       integer                  NOT NULL DEFAULT 6,
  "tier_vip_min_visits"      integer                  NOT NULL DEFAULT 0,
  "tier_regular_min_visits"  integer                  NOT NULL DEFAULT 0,
  CONSTRAINT "app_settings_birthday_percent_range"
    CHECK (birthday_percent_new BETWEEN 0 AND 100 AND birthday_percent_regular BETWEEN 0 AND 100 AND birthday_percent_vip BETWEEN 0 AND 100),
  CONSTRAINT "app_settings_pkey" PRIMARY KEY (id),
  CONSTRAINT "app_settings_singleton" CHECK ((id = true)),
  CONSTRAINT "app_settings_tier_range"
    CHECK (tier_window_months BETWEEN 1 AND 60 AND tier_vip_min_visits BETWEEN 0 AND 1000 AND tier_regular_min_visits BETWEEN 0 AND 1000)
);

ALTER TABLE "public"."app_settings"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin updates settings" ON "public"."app_settings"
  FOR UPDATE
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "authed reads settings" ON "public"."app_settings"
  FOR SELECT
  TO "authenticated"
  USING (true);

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."app_settings" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."app_settings" TO "service_role";

REVOKE ALL ON TABLE "public"."app_settings" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."app_settings" TO "postgres";
