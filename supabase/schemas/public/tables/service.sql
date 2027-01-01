CREATE TABLE "public"."service" (
  "id"               uuid          NOT NULL DEFAULT gen_random_uuid(),
  "name"             text          NOT NULL,
  "category"         text          NOT NULL,
  "group_id"         uuid,
  "price"            numeric(10,2) NOT NULL DEFAULT 0,
  "duration_minutes" integer       NOT NULL DEFAULT 0,
  "active"           boolean       NOT NULL DEFAULT true,
  CONSTRAINT "service_pkey" PRIMARY KEY (id),
  CONSTRAINT "service_group_id_fkey" FOREIGN KEY (group_id) REFERENCES public.service_group(id) ON DELETE SET NULL
);

ALTER TABLE "public"."service"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin manages service" ON "public"."service"
  FOR ALL
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "staff reads active services" ON "public"."service"
  FOR SELECT
  TO "authenticated"
  USING ((active = true));

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."service" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."service" TO "service_role";

REVOKE ALL ON TABLE "public"."service" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."service" TO "postgres";
