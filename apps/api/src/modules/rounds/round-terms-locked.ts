import type { DomainEvent } from "../../common/transaction.service";

/** The first pledge has frozen the terms of a round. */
export interface RoundTermsLocked extends DomainEvent {
  name: "round.termsLocked";
  roundId: string;
}
