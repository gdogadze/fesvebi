import { transferDeadline, type TransferInstructions } from "@fesvebi/shared/pledge";
import { Inject, Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import { PrismaService } from "../../common/prisma.service";
import { MailService } from "./mail.service";

/** Tells donors how to transfer the money and what happens with it. */
@Injectable()
export class DonorEmailsListener {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /**
   * The link comes with the event, because the database has only the hash of its token. So do the
   * instructions, because the bank details in the database can be newer and not verified.
   */
  @OnEvent("pledge.created")
  async onPledgeCreated({
    pledgeId,
    statusUrl,
    instructions,
  }: {
    pledgeId: string;
    statusUrl: string;
    instructions: TransferInstructions;
  }): Promise<void> {
    const { donorEmail, referenceCode, amountTetri, deadline } =
      await this.findForTransfer(pledgeId);
    await this.mail.send({
      to: donorEmail,
      template: "pledgeCreated",
      props: { referenceCode, amountTetri, instructions, deadline, statusUrl },
    });
  }

  /** Without the link of the donor: the database has only the hash of its token. */
  @OnEvent("pledge.expiring")
  async onPledgeExpiring({
    pledgeId,
    instructions,
  }: {
    pledgeId: string;
    instructions: TransferInstructions;
  }): Promise<void> {
    const { donorEmail, referenceCode, amountTetri, deadline } =
      await this.findForTransfer(pledgeId);
    await this.mail.send({
      to: donorEmail,
      template: "pledgeExpiring",
      props: { referenceCode, amountTetri, instructions, deadline },
    });
  }

  /** The database has only the hash of the donor's token, so the link goes to the public page. */
  @OnEvent("donation.confirmed")
  async onDonationConfirmed({
    roundId,
    pledgeId,
    receivedTetri,
  }: {
    roundId: string;
    pledgeId: string;
    receivedTetri: bigint;
  }): Promise<void> {
    const { donorEmail, referenceCode } = await this.prisma.pledge.findUniqueOrThrow({
      where: { id: pledgeId },
    });
    const roundUrl = `${this.env.BETTER_AUTH_URL}/rounds/${roundId}`;
    await this.mail.send({
      to: donorEmail,
      template: "donationConfirmed",
      props: { referenceCode, receivedTetri, roundUrl },
    });
  }

  /** The pledge with the last moment for its transfer. */
  private async findForTransfer(pledgeId: string) {
    const { round, ...pledge } = await this.prisma.pledge.findUniqueOrThrow({
      where: { id: pledgeId },
      include: { round: true },
    });
    const { fundraisingEndsAt } = round;
    if (!fundraisingEndsAt) throw new Error("The round has incomplete terms");
    return { ...pledge, deadline: transferDeadline(pledge.expiresAt, fundraisingEndsAt) };
  }
}
