import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { Inject, Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import { PrismaService } from "../../common/prisma.service";
import { MailService } from "./mail.service";

/** Tells the admins of a school what the operator decided about its round. */
@Injectable()
export class SchoolEmailsListener {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  @OnEvent("round.transitioned")
  async onRoundTransitioned(event: {
    roundId: string;
    from: RoundStatus;
    to: RoundStatus;
  }): Promise<void> {
    // A resumed round also becomes `READY`, but it was approved before.
    const isApproved = event.from === "IN_REVIEW" && event.to === "READY";
    const isRejected = event.to === "DRAFT";
    if (!isApproved && !isRejected) return;
    const { number, reviewNote, program } = await this.prisma.round.findUniqueOrThrow({
      where: { id: event.roundId },
      select: {
        number: true,
        reviewNote: true,
        program: { select: { school: { select: { name: true, organizationId: true } } } },
      },
    });
    const { name: schoolName, organizationId } = program.school;
    const admins = await this.prisma.member.findMany({
      where: { organizationId, role: "SCHOOL_ADMIN" },
      select: { user: { select: { email: true } } },
    });
    const link = `${this.env.BETTER_AUTH_URL}/school/rounds/${event.roundId}`;
    const props = { schoolName, number, link };
    await Promise.all(
      admins.map(({ user: { email: to } }) =>
        isApproved
          ? this.mail.send({ to, template: "roundApproved", props })
          : this.mail.send({
              to,
              template: "roundRejected",
              props: { ...props, reviewNote: reviewNote ?? "" },
            }),
      ),
    );
  }
}
