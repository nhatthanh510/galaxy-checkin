CREATE TABLE "public"."branch" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "name"       text                     NOT NULL,
  "slug"       text                     NOT NULL,
  "active"     boolean                  NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "branch_pkey" PRIMARY KEY (id),
  CONSTRAINT "branch_slug_key" UNIQUE (slug)
);

ALTER TABLE "public"."branch"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin manages branch" ON "public"."branch"
  FOR ALL
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "anyone reads active branches" ON "public"."branch"
  FOR SELECT
  TO "anon", "authenticated"
  USING ((active = true));

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."branch" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."branch" TO "service_role";

REVOKE ALL ON TABLE "public"."branch" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."branch" TO "postgres";
