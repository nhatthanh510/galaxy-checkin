CREATE TABLE "public"."app_secret" (
  "key"   text NOT NULL,
  "value" text NOT NULL,
  CONSTRAINT "app_secret_pkey" PRIMARY KEY (key)
);

ALTER TABLE "public"."app_secret"
  ENABLE ROW LEVEL SECURITY;

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."app_secret" TO "anon", "authenticated";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."app_secret" TO "service_role";

REVOKE ALL ON TABLE "public"."app_secret" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."app_secret" TO "postgres";
