ALTER TABLE "bookings" ADD COLUMN "paymentExpiresAt" timestamp (3);
UPDATE "bookings"
SET "paymentExpiresAt" = "createdAt" + INTERVAL '10 minutes'
WHERE "paymentExpiresAt" IS NULL;
ALTER TABLE "bookings" ALTER COLUMN "paymentExpiresAt" SET NOT NULL;
