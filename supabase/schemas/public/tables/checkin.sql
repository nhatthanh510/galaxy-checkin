CREATE TABLE "public"."checkin" (
  "id"            uuid NOT NULL DEFAULT gen_random_uuid(),
  "customer_id"   uuid NOT NULL,
  "technician_id" uuid,
  CONSTRAINT "checkin_pkey" PRIMARY KEY (id),
  CONSTRAINT "checkin_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES public.customer(id) ON DELETE CASCADE,
  CONSTRAINT "checkin_technician_id_fkey" FOREIGN KEY (technician_id) REFERENCES public.technician(id) ON DELETE SET NULL
);

ALTER TABLE "public"."checkin"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."checkin"
  ADD COLUMN "status" public.checkin_status NOT NULL DEFAULT 'waiting'::public.checkin_status;

ALTER TABLE "public"."checkin"
  ADD COLUMN "created_at" timestamp WITH time zone NOT NULL DEFAULT now();

ALTER TABLE "public"."checkin"
  ADD COLUMN "branch_id" uuid;

ALTER TABLE "public"."checkin"
  ADD CONSTRAINT "checkin_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES public.branch(id) ON DELETE SET NULL;

CREATE INDEX idx_checkin_branch_created_at ON public.checkin USING btree (branch_id, created_at);

CREATE INDEX idx_checkin_created_at ON public.checkin USING btree (created_at);

CREATE INDEX idx_checkin_customer_created_at ON public.checkin USING btree (customer_id, created_at);

CREATE INDEX idx_checkin_status ON public.checkin USING btree (status);

CREATE TRIGGER trg_checkin_touch_last_visit
  AFTER INSERT ON public.checkin
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_customer_last_visit();

CREATE POLICY "admin manages checkin" ON "public"."checkin"
  FOR ALL
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."checkin" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."checkin" TO "service_role";

REVOKE ALL ON TABLE "public"."checkin" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."checkin" TO "postgres";
