CREATE TABLE "public"."payment" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "checkin_id"   uuid,
  "customer_id"  uuid,
  "branch_id"    uuid,
  "method"       text                     NOT NULL,
  "amount_cents" integer                  NOT NULL,
  "paid_at"      timestamp with time zone NOT NULL DEFAULT now(),
  "note"         text,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "payment_amount_cents_check" CHECK ((amount_cents > 0)),
  CONSTRAINT "payment_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES public.branch(id) ON DELETE SET NULL,
  CONSTRAINT "payment_checkin_id_fkey" FOREIGN KEY (checkin_id) REFERENCES public.checkin(id) ON DELETE SET NULL,
  CONSTRAINT "payment_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES public.customer(id) ON DELETE SET NULL,
  CONSTRAINT "payment_method_check" CHECK ((method = ANY (ARRAY['cash'::text, 'card'::text]))),
  CONSTRAINT "payment_pkey" PRIMARY KEY (id),
  "created_by"   uuid                     DEFAULT auth.uid()
);

ALTER TABLE "public"."payment"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX payment_checkin_id_idx ON public.payment USING btree (checkin_id);

CREATE INDEX payment_paid_at_idx ON public.payment USING btree (paid_at);

CREATE POLICY "admin manages payment" ON "public"."payment"
  FOR ALL
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."payment" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."payment" TO "service_role";

REVOKE ALL ON TABLE "public"."payment" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."payment" TO "postgres";
