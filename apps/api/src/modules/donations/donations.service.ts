import { randomInt } from "node:crypto";
import { IDEMPOTENCY_KEY_REUSED } from "@fesvebi/shared/idempotency";
import { generateReferenceCode, transferInstructionsOf } from "@fesvebi/shared/pledge";
import { ConflictException, Inject, Injectable } from "@nestjs/common";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import { isUniqueViolation } from "../../common/errors/is-unique-violation";
import { type DomainEvent, TransactionService } from "../../common/transaction.service";
import type { Pledge, Prisma, RecipientEntity } from "../../generated/prisma/client";
import { RoundsService } from "../rounds/rounds.service";
import { hashStatusToken, statusTokenOf } from "./status-token";

/** A taken code is rare, so several in a row mean that something else is wrong. */
const MAX_ATTEMPTS = 5;

type NewPledge = Pick<
  Pledge,
  "roundId" | "amountTetri" | "donorEmail" | "publicName" | "donorUserId" | "idempotencyKey"
>;
type PledgeWithRecipient = Pledge & { round: { recipient: RecipientEntity | null } };

interface PledgeCreated extends DomainEvent {
  name: "pledge.created";
  pledgeId: string;
  /** Holds the token, of which the database has only the hash. */
  statusUrl: string;
}

/** The pledges of donors (§9.3). A pledge is not money yet, so nothing here writes the ledger. */
@Injectable()
export class DonationsService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly transactions: TransactionService,
    private readonly rounds: RoundsService,
  ) {}

  /** A repeated key creates nothing and gets the answer of the first request. */
  async createPledge(request: NewPledge) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return this.describe(await this.findOrCreate(request));
      } catch (error) {
        // The code is taken, or a request with the same key was faster. The next attempt has a new
        // code and finds the pledge of the other request.
        if (!isUniqueViolation(error) || attempt === MAX_ATTEMPTS) throw error;
      }
    }
  }

  private findOrCreate(request: NewPledge): Promise<PledgeWithRecipient> {
    return this.transactions.run(async (tx, emitAfterCommit) => {
      const existing = await findExisting(tx, request);
      if (existing) return existing;
      const expiresAt = await this.rounds.acceptPledge(tx, emitAfterCommit, request.roundId);
      const pledge = await tx.pledge.create({
        data: {
          ...request,
          referenceCode: generateReferenceCode(randomInt),
          statusToken: hashStatusToken(this.statusTokenOf(request)),
          expiresAt,
        },
        include: { round: { include: { recipient: true } } },
      });
      emitAfterCommit<PledgeCreated>({
        name: "pledge.created",
        pledgeId: pledge.id,
        statusUrl: this.statusUrlOf(pledge),
      });
      return pledge;
    });
  }

  private describe(pledge: PledgeWithRecipient) {
    const { referenceCode, amountTetri, expiresAt, round } = pledge;
    if (!round.recipient) throw new Error("A round that takes pledges has a recipient");
    return {
      referenceCode,
      statusUrl: this.statusUrlOf(pledge),
      amountTetri,
      expiresAt: expiresAt.toISOString(),
      transferInstructions: transferInstructionsOf(round.recipient, referenceCode),
    };
  }

  private statusUrlOf(pledge: Pick<Pledge, "referenceCode" | "idempotencyKey">): string {
    const token = this.statusTokenOf(pledge);
    return `${this.env.BETTER_AUTH_URL}/pledges/${pledge.referenceCode}?t=${token}`;
  }

  private statusTokenOf({ idempotencyKey }: Pick<Pledge, "idempotencyKey">): string {
    return statusTokenOf(idempotencyKey, this.env.BETTER_AUTH_SECRET);
  }
}

async function findExisting(
  tx: Prisma.TransactionClient,
  { idempotencyKey, roundId }: NewPledge,
): Promise<PledgeWithRecipient | null> {
  const pledge = await tx.pledge.findUnique({
    where: { idempotencyKey },
    include: { round: { include: { recipient: true } } },
  });
  // Not a retry, so the donor must not get the instructions of the other round.
  if (pledge && pledge.roundId !== roundId) {
    throw new ConflictException({ code: IDEMPOTENCY_KEY_REUSED });
  }
  return pledge;
}
