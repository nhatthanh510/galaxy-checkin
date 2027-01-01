CREATE TYPE "public"."notification_status" AS ENUM (
  'queued',
  'sent',
  'failed',
  'stubbed'
);
