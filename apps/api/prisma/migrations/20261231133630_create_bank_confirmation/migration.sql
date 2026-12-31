-- CreateTable
CREATE TABLE "bank_confirmation" (
    "id" TEXT NOT NULL,
    "pledgeId" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "receivedTetri" BIGINT NOT NULL,
    "bankDate" TIMESTAMP(3) NOT NULL,
    "bankTransactionRef" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "confirmedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversedAt" TIMESTAMP(3),

    CONSTRAINT "bank_confirmation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bank_confirmation_pledgeId_idx" ON "bank_confirmation"("pledgeId");

-- AddForeignKey
ALTER TABLE "bank_confirmation" ADD CONSTRAINT "bank_confirmation_pledgeId_fkey" FOREIGN KEY ("pledgeId") REFERENCES "pledge"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_confirmation" ADD CONSTRAINT "bank_confirmation_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "round"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_confirmation" ADD CONSTRAINT "bank_confirmation_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "recipient_entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_confirmation" ADD CONSTRAINT "bank_confirmation_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One transfer is confirmed once. After a correction takes the confirmation back, the same transfer
-- can be confirmed for the right pledge. Prisma cannot write the condition.
CREATE UNIQUE INDEX "bank_confirmation_recipientId_bankTransactionRef_active_key"
ON "bank_confirmation"("recipientId", "bankTransactionRef")
WHERE "reversedAt" IS NULL;
