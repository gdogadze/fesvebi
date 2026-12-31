-- CreateIndex
CREATE INDEX "ledger_entry_pledgeId_idx" ON "ledger_entry"("pledgeId");

-- CreateIndex
CREATE INDEX "ledger_entry_relatedEntryId_idx" ON "ledger_entry"("relatedEntryId");

-- CreateIndex
CREATE INDEX "ledger_entry_idempotencyKey_prefix_idx" ON "ledger_entry"("idempotencyKey" text_pattern_ops);

-- CreateIndex
CREATE INDEX "pledge_roundId_idx" ON "pledge"("roundId");

-- CreateIndex
CREATE INDEX "pledge_donorUserId_idx" ON "pledge"("donorUserId");

-- An entry without an amount moves no money, so it can only be a mistake. No operation has ever
-- written one, and the append-only table could not be repaired afterwards.
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_amountTetri_not_zero" CHECK ("amountTetri" <> 0);
