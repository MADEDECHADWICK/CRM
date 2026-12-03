-- BD lead qualification review and five-day password invites.
CREATE TYPE "BdQualificationStatus" AS ENUM ('PENDING', 'GO', 'NO_GO');

ALTER TABLE "Opportunity"
  ADD COLUMN "bdQualificationStatus" "BdQualificationStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "bdQualificationChecklist" JSONB,
  ADD COLUMN "bdQualificationNotes" TEXT,
  ADD COLUMN "bdQualificationReviewedAt" TIMESTAMP(3),
  ADD COLUMN "bdQualificationReviewedById" TEXT;

ALTER TABLE "Opportunity"
  ADD CONSTRAINT "Opportunity_bdQualificationReviewedById_fkey"
  FOREIGN KEY ("bdQualificationReviewedById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "User"
  ADD COLUMN "inviteTokenHash" TEXT,
  ADD COLUMN "inviteExpiresAt" TIMESTAMP(3),
  ADD COLUMN "inviteSentAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "User_inviteTokenHash_key" ON "User"("inviteTokenHash");
