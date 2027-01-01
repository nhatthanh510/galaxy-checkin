CREATE TABLE "public"."service_group" (
  "id"     uuid    NOT NULL DEFAULT gen_random_uuid(),
  "name"   text    NOT NULL,
  "active" boolean NOT NULL DEFAULT true,
  CONSTRAINT "service_group_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."service_group"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin manages service_group" ON "public"."service_group"
  FOR ALL
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "staff reads active service groups" ON "public"."service_group"
  FOR SELECT
  TO "authenticated"
  USING ((active = true));

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."service_group" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."service_group" TO "service_role";

REVOKE ALL ON TABLE "public"."service_group" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."service_group" TO "postgres";
