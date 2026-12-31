# 0004 — Append-only ledger in integer tetri

- Status: Accepted · Date: 2026-12-21

## Decision
- All money is `bigint` tetri (1 GEL = 100 tetri); JSON transports it as a string. No floats or decimals.
- `ledger_entry` is append-only (DB trigger blocks UPDATE/DELETE). Mistakes are fixed with `CORRECTION` entries referencing the original, created only by an operator with a mandatory reason and an audit entry.
- Entry types: `DONATION_CONFIRMED`, `CARRYOVER_OUT/IN`, `DISBURSEMENT`, `TAX_WITHHELD`, `FEE`, `REFUND`, `CORRECTION`. Amounts are signed.
- Every entry has a fund `origin` (`NEW` | `CARRIED`); carried funds can never be carried again; disbursements spend `CARRIED` first.
- Every write has a unique `idempotencyKey` (from the `Idempotency-Key` header). Bank confirmations are also unique per `(recipientId, bankTransactionRef)`, except those that a correction fully reversed; they stay in the table, marked as reversed.
- Only `LedgerService` writes entries, inside a transaction that locks the round row and enforces non-negative balances per origin.
- Balances and public reports are computed from entries; a snapshot is frozen when a round closes.
- Refunds are planned pro-rata (largest-remainder rounding) and only hit the ledger when completed with evidence.

## Consequences
+ Satisfies PRD "exactly one status", "no double counting", "zero unexplained difference"; full history.
− Slightly more complex reads.
− One operator can correct an entry alone. The accountant reports the mistake outside the platform; the reason, the audit log and the unchanged original make every correction traceable.
