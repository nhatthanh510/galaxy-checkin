CREATE TABLE "public"."customer" (
  "id"                     uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "phone"                  text                     NOT NULL,
  "name"                   text                     NOT NULL,
  "visit_count"            integer                  NOT NULL DEFAULT 0,
  "points_balance"         integer                  NOT NULL DEFAULT 0,
  "birthday"               date,
  "birthday_redeemed_year" integer,
  "marketing_consent"      boolean                  NOT NULL DEFAULT false,
  "created_at"             timestamp with time zone NOT NULL DEFAULT now(),
  "birthday_sms_year"      integer,
  "lifetime_points"        integer                  NOT NULL DEFAULT 0,
  "last_visit_at"          timestamp with time zone,
  "last_visit_branch_id"   uuid,
  "tier"                   text                     NOT NULL DEFAULT 'new'::text,
  "tier_locked"            boolean                  NOT NULL DEFAULT false,
  "notes"                  text,
  CONSTRAINT "customer_last_visit_branch_id_fkey" FOREIGN KEY (last_visit_branch_id) REFERENCES public.branch(id) ON DELETE SET NULL,
  CONSTRAINT "customer_phone_key" UNIQUE (phone),
  CONSTRAINT "customer_pkey" PRIMARY KEY (id),
  CONSTRAINT "customer_tier_check" CHECK ((tier = ANY (ARRAY['new'::text, 'regular'::text, 'vip'::text])))
);

ALTER TABLE "public"."customer"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."customer"
  ADD CONSTRAINT "customer_notes_max_len" CHECK (((notes IS NULL) OR (char_length(notes) <= 140))) NOT VALID;

CREATE INDEX idx_customer_last_visit_at ON public.customer USING btree (last_visit_at DESC NULLS LAST);

CREATE INDEX idx_customer_phone ON public.customer USING btree (phone);

CREATE TRIGGER trg_customer_set_initial_tier
  BEFORE INSERT ON public.customer
  FOR EACH ROW
  EXECUTE FUNCTION public.set_initial_customer_tier();

CREATE POLICY "admin manages customer" ON "public"."customer"
  FOR ALL
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."customer" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."customer" TO "service_role";

REVOKE ALL ON TABLE "public"."customer" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."customer" TO "postgres";
