import { Injectable } from "@nestjs/common";

/** The current time, for logic that depends on a date. Tests replace it. */
@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }
}
