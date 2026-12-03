-- Per-role proposal checklist deadlines.
ALTER TABLE "Proposal" ADD COLUMN "technicalDueAt" TIMESTAMP(3);
ALTER TABLE "Proposal" ADD COLUMN "bdDueAt" TIMESTAMP(3);
ALTER TABLE "Proposal" ADD COLUMN "partnerDueAt" TIMESTAMP(3);

-- Email delivery state and reminder deduplication.
ALTER TABLE "Notification" ADD COLUMN "dedupeKey" TEXT;
ALTER TABLE "Notification" ADD COLUMN "emailAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Notification" ADD COLUMN "emailSentAt" TIMESTAMP(3);
ALTER TABLE "Notification" ADD COLUMN "emailError" TEXT;

CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");
CREATE INDEX "Notification_emailSentAt_idx" ON "Notification"("emailSentAt");
