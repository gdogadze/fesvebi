import type { RoundStatus } from "@fesvebi/shared/rounds/status";
import { Inject, Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import { PrismaService } from "../../common/prisma.service";
import { type Email, MailService } from "./mail.service";
import type { TemplateName } from "./templates";

/** Tells the operators about what waits for them. */
@Injectable()
export class OperatorEmailsListener {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  @OnEvent("application.submitted")
  onApplicationSubmitted(): Promise<void> {
    const link = `${this.env.BETTER_AUTH_URL}/operator/applications`;
    return this.tellAll({ template: "applicationSubmitted", props: { link } });
  }

  @OnEvent("round.transitioned")
  async onRoundTransitioned({ roundId, to }: { roundId: string; to: RoundStatus }): Promise<void> {
    if (to !== "IN_REVIEW") return;
    const { number, program } = await this.prisma.round.findUniqueOrThrow({
      where: { id: roundId },
      select: { number: true, program: { select: { school: { select: { name: true } } } } },
    });
    const link = `${this.env.BETTER_AUTH_URL}/operator/rounds`;
    await this.tellAll({
      template: "roundSubmitted",
      props: { schoolName: program.school.name, number, link },
    });
  }

  private async tellAll<Name extends TemplateName>(email: Omit<Email<Name>, "to">): Promise<void> {
    const operators = await this.prisma.user.findMany({
      where: { platformRole: "OPERATOR" },
      select: { email: true },
    });
    await Promise.all(operators.map(({ email: to }) => this.mail.send({ ...email, to })));
  }
}
