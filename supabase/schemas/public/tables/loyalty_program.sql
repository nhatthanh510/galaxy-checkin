CREATE TABLE "public"."loyalty_program" (
  "id"                uuid    NOT NULL DEFAULT gen_random_uuid(),
  "name"              text    NOT NULL,
  "description"       text    NOT NULL,
  "points_per_reward" integer NOT NULL,
  CONSTRAINT "loyalty_program_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."loyalty_program"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."loyalty_program"
  ADD COLUMN "reward_type" public.reward_type NOT NULL DEFAULT 'fixed'::public.reward_type;

ALTER TABLE "public"."loyalty_program"
  ADD COLUMN "reward_value" numeric(10,2) NOT NULL DEFAULT 0;

ALTER TABLE "public"."loyalty_program"
  ADD COLUMN "reward_amount" numeric(10,2) NOT NULL DEFAULT 0;

ALTER TABLE "public"."loyalty_program"
  ADD COLUMN "active" boolean NOT NULL DEFAULT true;

ALTER TABLE "public"."loyalty_program"
  ADD COLUMN "trigger_type" public.promotion_trigger NOT NULL DEFAULT 'points'::public.promotion_trigger;

ALTER TABLE "public"."loyalty_program"
  ADD COLUMN "date_anchor" public.promotion_date_anchor;

ALTER TABLE "public"."loyalty_program"
  ADD COLUMN "window_before_days" integer NOT NULL DEFAULT 7;

ALTER TABLE "public"."loyalty_program"
  ADD COLUMN "window_after_days" integer NOT NULL DEFAULT 7;

CREATE POLICY "admin manages loyalty_program" ON "public"."loyalty_program"
  FOR ALL
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "staff reads active loyalty program" ON "public"."loyalty_program"
  FOR SELECT
  TO "authenticated"
  USING ((active = true));

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."loyalty_program" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."loyalty_program" TO "service_role";

REVOKE ALL ON TABLE "public"."loyalty_program" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."loyalty_program" TO "postgres";
