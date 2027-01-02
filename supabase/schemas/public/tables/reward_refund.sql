CREATE TABLE "public"."reward_refund" (
  "id"                     uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "checkin_id"             uuid,
  "customer_id"            uuid,
  "branch_id"              uuid,
  "program_id"             uuid,
  "loyalty_transaction_id" uuid,
  "label"                  text                     NOT NULL,
  "method"                 text                     NOT NULL,
  "amount_cents"           integer                  NOT NULL,
  "paid_at"                timestamp with time zone NOT NULL,
  "points_spent"           integer                  NOT NULL DEFAULT 0,
  "claimed_year"           integer,
  "previous_claimed_year"  integer,
  "created_by"             uuid                     DEFAULT auth.uid(),
  "created_at"             timestamp with time zone NOT NULL DEFAULT now(),
  "undone_by"              uuid,
  "undone_at"              timestamp with time zone,
  CONSTRAINT "reward_refund_amount_cents_check" CHECK ((amount_cents > 0)),
  CONSTRAINT "reward_refund_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES public.branch(id) ON DELETE SET NULL,
  CONSTRAINT "reward_refund_checkin_id_fkey" FOREIGN KEY (checkin_id) REFERENCES public.checkin(id) ON DELETE SET NULL,
  CONSTRAINT "reward_refund_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.profile(id) ON DELETE SET NULL,
  CONSTRAINT "reward_refund_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES public.customer(id) ON DELETE SET NULL,
  CONSTRAINT "reward_refund_loyalty_transaction_id_fkey" FOREIGN KEY (loyalty_transaction_id) REFERENCES public.loyalty_transaction(id) ON DELETE SET NULL,
  CONSTRAINT "reward_refund_method_check" CHECK ((method = ANY (ARRAY['cash'::text, 'card'::text]))),
  CONSTRAINT "reward_refund_pkey" PRIMARY KEY (id),
  CONSTRAINT "reward_refund_program_id_fkey" FOREIGN KEY (program_id) REFERENCES public.loyalty_program(id) ON DELETE SET NULL,
  CONSTRAINT "reward_refund_undone_by_fkey" FOREIGN KEY (undone_by) REFERENCES public.profile(id) ON DELETE SET NULL
);

ALTER TABLE "public"."reward_refund"
  ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX reward_refund_one_per_checkin_idx ON public.reward_refund USING btree (checkin_id)
  WHERE (undone_at IS NULL);

CREATE INDEX reward_refund_paid_at_idx ON public.reward_refund USING btree (paid_at);

CREATE POLICY "admin reads reward_refund" ON "public"."reward_refund"
  FOR SELECT
  TO "authenticated"
  USING (public.is_admin());

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."reward_refund" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."reward_refund" TO "service_role";

REVOKE ALL ON TABLE "public"."reward_refund" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."reward_refund" TO "postgres";
