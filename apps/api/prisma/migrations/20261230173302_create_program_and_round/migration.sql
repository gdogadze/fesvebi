-- CreateEnum
CREATE TYPE "RoundStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'READY', 'FUNDRAISING', 'DISBURSING', 'CLOSED', 'SUSPENDED', 'CANCELLED');

-- CreateTable
CREATE TABLE "scholarship_program" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "scholarship_program_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "round" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "status" "RoundStatus" NOT NULL DEFAULT 'DRAFT',
    "statusBeforeSuspend" "RoundStatus",
    "statusReason" TEXT,
    "goalTetri" BIGINT,
    "minScholarshipNetTetri" BIGINT,
    "selectionCriteria" TEXT,
    "eligibleGroup" TEXT,
    "allocationRule" TEXT,
    "taxNote" TEXT,
    "refundPolicy" TEXT,
    "feePolicy" TEXT,
    "fundraisingStartsAt" TIMESTAMP(3),
    "fundraisingEndsAt" TIMESTAMP(3),
    "disbursementDeadline" TIMESTAMP(3),
    "carryoverDeadline" TIMESTAMP(3),
    "pledgeExpiryDays" INTEGER NOT NULL DEFAULT 14,
    "recipientId" TEXT,
    "disburserId" TEXT,
    "termsLockedAt" TIMESTAMP(3),
    "previousRoundId" TEXT,
    "reviewNote" TEXT,

    CONSTRAINT "round_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "scholarship_program_schoolId_slug_key" ON "scholarship_program"("schoolId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "round_previousRoundId_key" ON "round"("previousRoundId");

-- CreateIndex
CREATE UNIQUE INDEX "round_programId_number_key" ON "round"("programId", "number");

-- AddForeignKey
ALTER TABLE "scholarship_program" ADD CONSTRAINT "scholarship_program_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "school"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round" ADD CONSTRAINT "round_programId_fkey" FOREIGN KEY ("programId") REFERENCES "scholarship_program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round" ADD CONSTRAINT "round_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "recipient_entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round" ADD CONSTRAINT "round_disburserId_fkey" FOREIGN KEY ("disburserId") REFERENCES "recipient_entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round" ADD CONSTRAINT "round_previousRoundId_fkey" FOREIGN KEY ("previousRoundId") REFERENCES "round"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
