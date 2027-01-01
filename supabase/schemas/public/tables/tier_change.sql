CREATE TABLE "public"."tier_change" (
  "id"               uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "customer_id"      uuid                     NOT NULL,
  "from_tier"        text                     NOT NULL,
  "to_tier"          text                     NOT NULL,
  "source"           text                     NOT NULL,
  "visits_in_window" integer,
  "created_at"       timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "tier_change_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES public.customer(id) ON DELETE CASCADE,
  CONSTRAINT "tier_change_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."tier_change"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_tier_change_created_at ON public.tier_change USING btree (created_at DESC);

CREATE INDEX idx_tier_change_customer ON public.tier_change USING btree (customer_id);

CREATE POLICY "admin reads tier changes" ON "public"."tier_change"
  FOR SELECT
  TO "authenticated"
  USING (public.is_admin());

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."tier_change" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."tier_change" TO "service_role";

REVOKE ALL ON TABLE "public"."tier_change" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."tier_change" TO "postgres";
