import type { DomainEvent } from "../../common/transaction.service";

/** The title or the description of a scholarship program has changed. Both are public. */
export interface ProgramUpdated extends DomainEvent {
  name: "program.updated";
  schoolId: string;
}
