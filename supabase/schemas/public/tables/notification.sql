CREATE TABLE "public"."notification" (
  "id"          uuid NOT NULL DEFAULT gen_random_uuid(),
  "customer_id" uuid,
  "checkin_id"  uuid,
  CONSTRAINT "notification_checkin_id_fkey" FOREIGN KEY (checkin_id) REFERENCES public.checkin(id) ON DELETE SET NULL,
  CONSTRAINT "notification_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES public.customer(id) ON DELETE SET NULL,
  CONSTRAINT "notification_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."notification"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."notification"
  ADD COLUMN "channel" public.notification_channel NOT NULL;

ALTER TABLE "public"."notification"
  ADD COLUMN "to_address" text NOT NULL;

ALTER TABLE "public"."notification"
  ADD COLUMN "template" text NOT NULL;

ALTER TABLE "public"."notification"
  ADD COLUMN "payload" jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE "public"."notification"
  ADD COLUMN "status" public.notification_status NOT NULL DEFAULT 'stubbed'::public.notification_status;

ALTER TABLE "public"."notification"
  ADD COLUMN "created_at" timestamp WITH time zone NOT NULL DEFAULT now();

ALTER TABLE "public"."notification"
  ADD COLUMN "kind" public.notification_kind NOT NULL DEFAULT 'checkin'::public.notification_kind;

ALTER TABLE "public"."notification"
  ADD COLUMN "template_id" uuid;

ALTER TABLE "public"."notification"
  ADD CONSTRAINT "notification_template_id_fkey" FOREIGN KEY (template_id) REFERENCES public.sms_template(id) ON DELETE SET NULL;

CREATE INDEX idx_notification_created ON public.notification USING btree (created_at);

CREATE INDEX idx_notification_customer ON public.notification USING btree (customer_id);

CREATE POLICY "admin inserts notifications" ON "public"."notification"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (public.is_admin());

CREATE POLICY "admin reads notifications" ON "public"."notification"
  FOR SELECT
  TO "authenticated"
  USING (public.is_admin());

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."notification" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."notification" TO "service_role";

REVOKE ALL ON TABLE "public"."notification" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."notification" TO "postgres";
