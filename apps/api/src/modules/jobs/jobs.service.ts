import { ROUND_TRANSITION_NOT_ALLOWED } from "@fesvebi/shared/rounds/transitions";
import { Injectable, Logger } from "@nestjs/common";
import * as Sentry from "@sentry/nestjs";
import { toProblem } from "../../common/errors/to-problem";
import { PledgeExpiryService } from "../donations/pledge-expiry.service";
import { type ScheduledStatus, RoundsService } from "../rounds/rounds.service";
import type { TickDto } from "./dto/tick.dto";

interface Step {
  name: keyof TickDto["steps"];
  run: () => Promise<{ done: number; errors: number }>;
}

/** The work that the scheduled workflow starts. Running it again or twice at once is safe. */
@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);
  private readonly steps: readonly Step[] = [
    { name: "roundsStarted", run: () => this.moveDueRounds("FUNDRAISING") },
    { name: "roundsEnded", run: () => this.moveDueRounds("DISBURSING") },
    // Before the expiry, so that a late tick does not remind of a pledge that it then ends.
    { name: "remindersSent", run: () => allDone(this.pledges.sendExpiryReminders()) },
    { name: "pledgesExpired", run: () => allDone(this.pledges.expirePledges()) },
  ];

  constructor(
    private readonly rounds: RoundsService,
    private readonly pledges: PledgeExpiryService,
  ) {}

  /** Runs every step, also after one that failed. */
  async tick(): Promise<TickDto> {
    const result: TickDto = {
      steps: { roundsStarted: 0, roundsEnded: 0, remindersSent: 0, pledgesExpired: 0 },
      errors: 0,
    };
    for (const { name, run } of this.steps) {
      try {
        const { done, errors } = await run();
        result.steps[name] = done;
        result.errors += errors;
      } catch (error) {
        this.report(error, { step: name });
        result.errors += 1;
      }
    }
    return result;
  }

  /** Every round has its own transaction, so one that fails does not stop the others. */
  private async moveDueRounds(to: ScheduledStatus) {
    let done = 0;
    let errors = 0;
    for (const roundId of await this.rounds.listDue(to)) {
      try {
        await this.rounds.transition(
          roundId,
          { to },
          { role: "SYSTEM" },
          { actorId: null, action: "round.transition" },
        );
        done += 1;
      } catch (error) {
        // A user or another tick moved the round after it was listed.
        if (toProblem(error).code === ROUND_TRANSITION_NOT_ALLOWED) continue;
        this.report(error, { roundId, to });
        errors += 1;
      }
    }
    return { done, errors };
  }

  private report(error: unknown, details: Record<string, string>): void {
    this.logger.error({ ...details, err: error }, "A scheduled job failed");
    Sentry.captureException(error, { extra: details });
  }
}

/** For a step that either succeeds or throws. */
async function allDone(count: Promise<number>) {
  return { done: await count, errors: 0 };
}
