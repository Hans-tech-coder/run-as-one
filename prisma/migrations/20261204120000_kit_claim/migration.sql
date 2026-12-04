-- AlterTable
ALTER TABLE "Registration" ADD COLUMN     "kitCode" TEXT NOT NULL DEFAULT upper(substr(replace((gen_random_uuid())::text, '-'::text, ''::text), 1, 12));

-- AlterTable
ALTER TABLE "Runner" ADD COLUMN     "kitClaimId" TEXT,
ADD COLUMN     "kitClaimedAt" TIMESTAMP(3),
ADD COLUMN     "kitClaimedBy" TEXT;

-- CreateTable
CREATE TABLE "KitClaim" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "runnerId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deviceId" TEXT NOT NULL,
    "staffId" TEXT,
    "staffName" TEXT NOT NULL,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,

    CONSTRAINT "KitClaim_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KitClaim_eventId_outcome_idx" ON "KitClaim"("eventId", "outcome");

-- CreateIndex
CREATE INDEX "KitClaim_runnerId_idx" ON "KitClaim"("runnerId");

-- CreateIndex
CREATE UNIQUE INDEX "Registration_kitCode_key" ON "Registration"("kitCode");

-- AddForeignKey
ALTER TABLE "KitClaim" ADD CONSTRAINT "KitClaim_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitClaim" ADD CONSTRAINT "KitClaim_runnerId_fkey" FOREIGN KEY ("runnerId") REFERENCES "Runner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

