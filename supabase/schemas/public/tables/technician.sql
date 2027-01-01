CREATE TABLE "public"."technician" (
  "id"        uuid    NOT NULL DEFAULT gen_random_uuid(),
  "name"      text    NOT NULL,
  "active"    boolean NOT NULL DEFAULT true,
  "photo_url" text,
  CONSTRAINT "technician_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."technician"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin manages technician" ON "public"."technician"
  FOR ALL
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "staff reads active technicians" ON "public"."technician"
  FOR SELECT
  TO "authenticated"
  USING ((active = true));

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."technician" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."technician" TO "service_role";

REVOKE ALL ON TABLE "public"."technician" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."technician" TO "postgres";
