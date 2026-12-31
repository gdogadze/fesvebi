-- CreateEnum
CREATE TYPE "LedgerType" AS ENUM ('DONATION_CONFIRMED', 'CARRYOVER_OUT', 'CARRYOVER_IN', 'DISBURSEMENT', 'TAX_WITHHELD', 'FEE', 'REFUND', 'CORRECTION');

-- CreateEnum
CREATE TYPE "FundOrigin" AS ENUM ('NEW', 'CARRIED');

-- CreateTable
CREATE TABLE "ledger_entry" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "type" "LedgerType" NOT NULL,
    "origin" "FundOrigin" NOT NULL,
    "amountTetri" BIGINT NOT NULL,
    "pledgeId" TEXT,
    "disbursementId" TEXT,
    "refundId" TEXT,
    "feeRecordId" TEXT,
    "relatedEntryId" TEXT,
    "sourceRoundId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "evidenceFileId" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "ledger_entry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entry_idempotencyKey_key" ON "ledger_entry"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ledger_entry_roundId_origin_idx" ON "ledger_entry"("roundId", "origin");

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "round"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_relatedEntryId_fkey" FOREIGN KEY ("relatedEntryId") REFERENCES "ledger_entry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_sourceRoundId_fkey" FOREIGN KEY ("sourceRoundId") REFERENCES "round"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_evidenceFileId_fkey" FOREIGN KEY ("evidenceFileId") REFERENCES "file_object"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A confirmed movement of money is never changed: a mistake is fixed with a CORRECTION entry.
-- The function comes from the migration of audit_log.
CREATE TRIGGER "ledger_entry_forbid_update_delete"
BEFORE UPDATE OR DELETE ON "ledger_entry"
FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- TRUNCATE does not fire row triggers.
CREATE TRIGGER "ledger_entry_forbid_truncate"
BEFORE TRUNCATE ON "ledger_entry"
FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();
