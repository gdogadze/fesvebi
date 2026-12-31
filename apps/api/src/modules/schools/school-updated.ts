import type { DomainEvent } from "../../common/transaction.service";

/** The public data of a school or of its bank details has changed, or the operator has verified them. */
export interface SchoolUpdated extends DomainEvent {
  name: "school.updated";
  schoolId: string;
}
