# 0001 — MVP payments: bank transfer directly to the recipient

- Status: Accepted · Date: 2026-12-21

## Context
The legal money path (school account vs. authorized partner vs. payment provider) is not yet confirmed. The expected final model is money going directly to the school, if legally possible. The platform must never hold donor money in the pilot.

## Decision
- A donor creates a **pledge** for a round and receives the recipient's bank/treasury details plus a unique reference code (e.g. `FSV-7K3Q`) to put in the transfer purpose.
- The recipient's accountant confirms each received transfer manually in the school panel (amount, bank date, bank transaction ID). Only confirmation writes to the ledger.
- Pending pledges never count toward public totals and expire after `pledgeExpiryDays`.
- Recipient and disburser are modelled as `RecipientEntity` (`SCHOOL` | `PARTNER`), so the partner path needs no schema change.
- Card payments are deferred; when a provider is confirmed it will be added behind a `PaymentProvider` adapter.
- Bank-statement CSV import is deferred.

## Consequences
+ Works with every money path under evaluation; zero platform custody; no provider contract needed for the pilot.
− Extra manual work for accountants; donors must do a bank transfer themselves; reconciliation latency.
