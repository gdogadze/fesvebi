import { Injectable, NotFoundException } from "@nestjs/common";
import { newestFirst, toPage } from "../../common/pagination";
import { PrismaService } from "../../common/prisma.service";
import { type LedgerRequest, LedgerService } from "../ledger/ledger.service";
import { CONFIRMATION, describeConfirmation } from "./describe-confirmation";
import type { ConfirmDonationDto, SchoolPledgesQueryDto } from "./dto/pledge.dto";

/** What the accountant of a school does with its pledges (§9.4). */
@Injectable()
export class SchoolPledgesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
  ) {}

  /** The newest pledge first. */
  async list(schoolId: string, roundId: string, query: SchoolPledgesQueryDto) {
    const { status, code, ...page } = query;
    const ownRound = { id: roundId, program: { schoolId } };
    if (!(await this.prisma.round.findFirst({ where: ownRound }))) throw new NotFoundException();
    const rows = await this.prisma.pledge.findMany({
      where: {
        round: ownRound,
        // A code is searched in all statuses: an expired pledge can still be confirmed.
        status: status ?? (code ? undefined : "PENDING"),
        referenceCode: code ? { contains: code } : undefined,
      },
      include: CONFIRMATION,
      ...newestFirst(page),
    });
    const received = await this.ledger.getReceivedByPledge(rows.map(({ id }) => id));
    return toPage(rows, page.limit, (pledge) => ({
      id: pledge.id,
      referenceCode: pledge.referenceCode,
      amountTetri: pledge.amountTetri,
      status: pledge.status,
      donorEmail: pledge.donorEmail,
      createdAt: pledge.createdAt.toISOString(),
      expiresAt: pledge.expiresAt.toISOString(),
      confirmation: describeConfirmation(pledge, received),
    }));
  }

  /** `LedgerService` has the rules and the transaction. */
  async confirm(
    schoolId: string,
    pledgeId: string,
    transfer: ConfirmDonationDto,
    request: Omit<LedgerRequest, "roundId">,
  ) {
    const pledge = await this.prisma.pledge.findFirst({
      where: { id: pledgeId, round: { program: { schoolId } } },
      select: { roundId: true },
    });
    if (!pledge) throw new NotFoundException();
    const { amountTetri, occurredAt } = await this.ledger.confirmDonation(
      { ...request, roundId: pledge.roundId },
      { ...transfer, pledgeId },
    );
    return { pledgeId, receivedTetri: amountTetri, bankDate: occurredAt };
  }
}
