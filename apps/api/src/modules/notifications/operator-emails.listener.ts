import { Inject, Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import { PrismaService } from "../../common/prisma.service";
import { MailService } from "./mail.service";

/** Tells the operators about what waits for them. */
@Injectable()
export class OperatorEmailsListener {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  @OnEvent("application.submitted")
  async onApplicationSubmitted(): Promise<void> {
    const operators = await this.prisma.user.findMany({
      where: { platformRole: "OPERATOR" },
      select: { email: true },
    });
    const link = `${this.env.BETTER_AUTH_URL}/operator/applications`;
    await Promise.all(
      operators.map(({ email }) =>
        this.mail.send({ to: email, template: "applicationSubmitted", props: { link } }),
      ),
    );
  }
}
