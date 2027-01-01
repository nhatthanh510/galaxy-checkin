CREATE TABLE "public"."sms_template" (
  "id"   uuid NOT NULL DEFAULT gen_random_uuid(),
  "name" text NOT NULL,
  "body" text NOT NULL,
  CONSTRAINT "sms_template_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."sms_template"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."sms_template"
  ADD COLUMN "kind" public.notification_kind NOT NULL DEFAULT 'marketing'::public.notification_kind;

ALTER TABLE "public"."sms_template"
  ADD COLUMN "created_at" timestamp WITH time zone NOT NULL DEFAULT now();

ALTER TABLE "public"."sms_template"
  ADD COLUMN "updated_at" timestamp WITH time zone NOT NULL DEFAULT now();

CREATE INDEX idx_sms_template_kind ON public.sms_template USING btree (kind);

CREATE POLICY "admin manages sms templates" ON "public"."sms_template"
  FOR ALL
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."sms_template" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."sms_template" TO "service_role";

REVOKE ALL ON TABLE "public"."sms_template" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."sms_template" TO "postgres";
