-- CreateEnum
CREATE TYPE "RecipientType" AS ENUM ('SCHOOL', 'PARTNER');

-- CreateTable
CREATE TABLE "recipient_entity" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "type" "RecipientType" NOT NULL,
    "legalName" TEXT NOT NULL,
    "identificationCode" TEXT NOT NULL,
    "accountHolder" TEXT NOT NULL,
    "iban" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "treasuryCode" TEXT,
    "paymentPurposeTemplate" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "verifiedAt" TIMESTAMP(3),
    "verifiedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recipient_entity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "recipient_entity_schoolId_idx" ON "recipient_entity"("schoolId");

-- AddForeignKey
ALTER TABLE "recipient_entity" ADD CONSTRAINT "recipient_entity_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "school"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipient_entity" ADD CONSTRAINT "recipient_entity_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

