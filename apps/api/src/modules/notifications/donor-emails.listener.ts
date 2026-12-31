import { transferDeadline, type TransferInstructions } from "@fesvebi/shared/pledge";
import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { PrismaService } from "../../common/prisma.service";
import { MailService } from "./mail.service";

/** Tells donors how to transfer the money and what happens with it. */
@Injectable()
export class DonorEmailsListener {
  constructor(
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
    const { donorEmail, amountTetri, expiresAt, round } =
      await this.prisma.pledge.findUniqueOrThrow({
        where: { id: pledgeId },
        include: { round: true },
      });
    const { fundraisingEndsAt } = round;
    if (!fundraisingEndsAt) throw new Error("The round has incomplete terms");
    await this.mail.send({
      to: donorEmail,
      template: "pledgeCreated",
      props: {
        amountTetri,
        instructions,
        deadline: transferDeadline(expiresAt, fundraisingEndsAt),
        statusUrl,
      },
    });
  }
}
