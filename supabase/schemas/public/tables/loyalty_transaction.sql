CREATE TABLE "public"."loyalty_transaction" (
  "id"          uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "customer_id" uuid                     NOT NULL,
  "checkin_id"  uuid,
  "amount"      integer                  NOT NULL,
  "reason"      text                     NOT NULL,
  "created_at"  timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "loyalty_transaction_checkin_id_fkey" FOREIGN KEY (checkin_id) REFERENCES public.checkin(id) ON DELETE SET NULL,
  CONSTRAINT "loyalty_transaction_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES public.customer(id) ON DELETE CASCADE,
  CONSTRAINT "loyalty_transaction_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."loyalty_transaction"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin manages loyalty_transaction" ON "public"."loyalty_transaction"
  FOR ALL
  TO "authenticated"
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."loyalty_transaction" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."loyalty_transaction" TO "service_role";

REVOKE ALL ON TABLE "public"."loyalty_transaction" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."loyalty_transaction" TO "postgres";
