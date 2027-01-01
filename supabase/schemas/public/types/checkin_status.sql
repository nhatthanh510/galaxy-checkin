CREATE TYPE "public"."checkin_status" AS ENUM (
  'waiting',
  'in_service',
  'completed',
  'cancelled'
);
