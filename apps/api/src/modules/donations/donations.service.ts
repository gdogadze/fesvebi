import { randomInt } from "node:crypto";
import { IDEMPOTENCY_KEY_REUSED } from "@fesvebi/shared/idempotency";
import {
  generateReferenceCode,
  PLEDGE_NOT_FOUND,
  transferBlockOf,
  type TransferInstructions,
  transferInstructionsOf,
} from "@fesvebi/shared/pledge";
import { RECIPIENT_NOT_VERIFIED } from "@fesvebi/shared/recipient";
import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { Clock } from "../../common/clock";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import { isUniqueViolation } from "../../common/errors/is-unique-violation";
import { newestFirst, toPage } from "../../common/pagination";
import { PrismaService } from "../../common/prisma.service";
import { type DomainEvent, TransactionService } from "../../common/transaction.service";
import type { Pledge, Prisma } from "../../generated/prisma/client";
import { LedgerService } from "../ledger/ledger.service";
import { RoundsService } from "../rounds/rounds.service";
import type { MyPledgesQueryDto } from "./dto/pledge.dto";
import { CONFIRMATION, describeConfirmation } from "./describe-confirmation";
import { hashStatusToken, isStatusToken, statusTokenOf } from "./status-token";

/** A taken code is rare, so several in a row mean that something else is wrong. */
const MAX_ATTEMPTS = 5;

/** The round and the school as the donor sees them. */
const WITH_ROUND = {
  round: { include: { recipient: true, program: { include: { school: true } } } },
} satisfies Prisma.PledgeInclude;
type PledgeWithRound = Prisma.PledgeGetPayload<{ include: typeof WITH_ROUND }>;

type NewPledge = Pick<
  Pledge,
  "roundId" | "amountTetri" | "donorEmail" | "publicName" | "donorUserId" | "idempotencyKey"
>;
interface PledgeWithInstructions {
  pledge: Pledge;
  instructions: TransferInstructions;
}

interface PledgeCreated extends DomainEvent {
  name: "pledge.created";
  pledgeId: string;
  /** Holds the token, of which the database has only the hash. */
  statusUrl: string;
  /** The verified bank details. By the time of the email the school can have changed them. */
  instructions: TransferInstructions;
}

/** The pledges of donors (§9.3). A pledge is not money yet, so nothing here writes the ledger. */
@Injectable()
export class DonationsService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionService,
    private readonly rounds: RoundsService,
    private readonly ledger: LedgerService,
    private readonly clock: Clock,
  ) {}

  /**
   * A repeated key creates nothing and gets the answer of the first request, but never bank details
   * that are not verified now.
   */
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

  /** For the link of the donor. A wrong token gets the same answer as a code that nobody has. */
  async findByToken(referenceCode: string, token: string) {
    // Without the round, whose queries would make the answer for an existing code slower.
    const found = await this.prisma.pledge.findUnique({
      where: { referenceCode },
      select: { statusToken: true },
    });
    if (!found || !isStatusToken(token, found.statusToken)) {
      throw new NotFoundException({ code: PLEDGE_NOT_FOUND });
    }
    const pledge = await this.prisma.pledge.findUniqueOrThrow({
      where: { referenceCode },
      include: { ...WITH_ROUND, ...CONFIRMATION },
    });
    const confirmation = describeConfirmation(
      pledge,
      await this.ledger.getReceivedByPledge([pledge.id]),
    );
    const { fundraisingEndsAt, recipient } = pledge.round;
    const described = describeForDonor(pledge);
    const isPending = pledge.status === "PENDING";
    const transferBlock = isPending ? transferBlockOf(pledge, this.clock.now()) : null;
    return {
      ...described,
      round: {
        ...described.round,
        fundraisingEndsAt,
        recipient: recipient && { legalName: recipient.legalName, type: recipient.type },
      },
      transferInstructions:
        isPending && !transferBlock && recipient
          ? transferInstructionsOf(recipient, referenceCode)
          : null,
      transferBlock,
      // Not the ID of the transfer: only the accountant needs it.
      confirmation: confirmation && {
        receivedTetri: confirmation.receivedTetri,
        bankDate: confirmation.bankDate,
      },
    };
  }

  /** The newest pledge first. */
  async listOfDonor(donorUserId: string, page: MyPledgesQueryDto) {
    const rows = await this.prisma.pledge.findMany({
      where: { donorUserId },
      include: WITH_ROUND,
      ...newestFirst(page),
    });
    const received = await this.ledger.getReceivedByPledge(rows.map(({ id }) => id));
    return toPage(rows, page.limit, (pledge) => ({
      ...describeForDonor(pledge),
      statusUrl: this.statusUrlOf(pledge),
      // A donation that was taken back completely has entries too, but waits for its transfer.
      receivedTetri: pledge.status === "CONFIRMED" ? (received.get(pledge.id) ?? null) : null,
    }));
  }

  /** Call it only when the user has proved that the address is theirs. */
  async attachGuestPledges(donorUserId: string, email: string): Promise<void> {
    await this.prisma.pledge.updateMany({
      where: { donorEmail: email.toLowerCase(), donorUserId: null },
      data: { donorUserId },
    });
  }

  private findOrCreate(request: NewPledge): Promise<PledgeWithInstructions> {
    return this.transactions.run(async (tx, emitAfterCommit) => {
      const existing = await findExisting(tx, request);
      if (existing) return existing;
      const { expiresAt, recipient } = await this.rounds.acceptPledge(
        tx,
        emitAfterCommit,
        request.roundId,
      );
      const pledge = await tx.pledge.create({
        data: {
          ...request,
          referenceCode: generateReferenceCode(randomInt),
          statusToken: hashStatusToken(this.statusTokenOf(request)),
          expiresAt,
        },
      });
      const instructions = transferInstructionsOf(recipient, pledge.referenceCode);
      emitAfterCommit<PledgeCreated>({
        name: "pledge.created",
        pledgeId: pledge.id,
        statusUrl: this.statusUrlOf(pledge),
        instructions,
      });
      return { pledge, instructions };
    });
  }

  private describe({ pledge, instructions }: PledgeWithInstructions) {
    const { referenceCode, amountTetri, expiresAt } = pledge;
    return {
      referenceCode,
      statusUrl: this.statusUrlOf(pledge),
      amountTetri,
      expiresAt: expiresAt.toISOString(),
      transferInstructions: instructions,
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

function describeForDonor({ round, ...pledge }: PledgeWithRound) {
  const { referenceCode, status, amountTetri, expiresAt, createdAt } = pledge;
  const { program } = round;
  return {
    referenceCode,
    status,
    amountTetri,
    expiresAt: expiresAt.toISOString(),
    createdAt: createdAt.toISOString(),
    round: { id: round.id, number: round.number, program: { title: program.title } },
    school: { name: program.school.name, slug: program.school.slug },
  };
}

async function findExisting(
  tx: Prisma.TransactionClient,
  { idempotencyKey, roundId }: NewPledge,
): Promise<PledgeWithInstructions | null> {
  const existing = await tx.pledge.findUnique({
    where: { idempotencyKey },
    include: { round: { include: { recipient: true } } },
  });
  if (!existing) return null;
  const { round, ...pledge } = existing;
  // Not a retry, so the donor must not get the instructions of the other round.
  if (pledge.roundId !== roundId) throw new ConflictException({ code: IDEMPOTENCY_KEY_REUSED });
  if (!round.recipient?.verifiedAt) throw new ConflictException({ code: RECIPIENT_NOT_VERIFIED });
  return {
    pledge,
    instructions: transferInstructionsOf(round.recipient, pledge.referenceCode),
  };
}
