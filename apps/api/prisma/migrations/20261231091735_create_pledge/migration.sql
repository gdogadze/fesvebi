-- CreateEnum
CREATE TYPE "PledgeStatus" AS ENUM ('PENDING', 'CONFIRMED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('BANK_TRANSFER');

-- CreateTable
CREATE TABLE "pledge" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "referenceCode" TEXT NOT NULL,
    "amountTetri" BIGINT NOT NULL,
    "method" "PaymentMethod" NOT NULL DEFAULT 'BANK_TRANSFER',
    "donorUserId" TEXT,
    "donorEmail" TEXT NOT NULL,
    "publicName" TEXT,
    "status" "PledgeStatus" NOT NULL DEFAULT 'PENDING',
    "statusToken" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "expiryReminderSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pledge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pledge_referenceCode_key" ON "pledge"("referenceCode");

-- CreateIndex
CREATE UNIQUE INDEX "pledge_statusToken_key" ON "pledge"("statusToken");

-- CreateIndex
CREATE UNIQUE INDEX "pledge_idempotencyKey_key" ON "pledge"("idempotencyKey");

-- AddForeignKey
ALTER TABLE "pledge" ADD CONSTRAINT "pledge_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "round"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pledge" ADD CONSTRAINT "pledge_donorUserId_fkey" FOREIGN KEY ("donorUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_pledgeId_fkey" FOREIGN KEY ("pledgeId") REFERENCES "pledge"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
