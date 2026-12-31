import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const count = z.number().int().nonnegative();

export class TickDto extends createZodDto(
  z.object({
    /** How much each step has done. */
    steps: z.object({
      roundsStarted: count,
      roundsEnded: count,
      remindersSent: count,
      pledgesExpired: count,
    }),
    errors: count,
  }),
) {}
