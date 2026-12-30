import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import type { DomainEvent } from "../../common/transaction.service";

/** A round has moved to another status. */
export interface RoundTransitioned extends DomainEvent {
  name: "round.transitioned";
  roundId: string;
  from: RoundStatus;
  to: RoundStatus;
}
