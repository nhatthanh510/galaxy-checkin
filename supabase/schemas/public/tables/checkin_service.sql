CREATE TABLE "public"."checkin_service" (
  "checkin_id" uuid NOT NULL,
  "service_id" uuid NOT NULL,
  CONSTRAINT "checkin_service_checkin_id_fkey" FOREIGN KEY (checkin_id) REFERENCES public.checkin(id) ON DELETE CASCADE,
  CONSTRAINT "checkin_service_pkey" PRIMARY KEY (checkin_id, service_id),
  CONSTRAINT "checkin_service_service_id_fkey" FOREIGN KEY (service_id) REFERENCES public.service(id) ON DELETE CASCADE
);

ALTER TABLE "public"."checkin_service"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin manages checkin_service" ON "public"."checkin_service"
  FOR ALL
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."checkin_service" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."checkin_service" TO "service_role";

REVOKE ALL ON TABLE "public"."checkin_service" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."checkin_service" TO "postgres";
