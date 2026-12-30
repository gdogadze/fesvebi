import type { DomainEvent } from "../../common/transaction.service";

/** The public data of a school has changed. */
export interface SchoolUpdated extends DomainEvent {
  name: "school.updated";
  schoolId: string;
}
