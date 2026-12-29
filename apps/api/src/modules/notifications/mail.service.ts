import { Inject, Injectable, Logger } from "@nestjs/common";
import { render } from "react-email";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import { describeFailure, stackFrames } from "./describe-failure";
import { MAIL_TRANSPORT, type MailMessage, type MailTransport } from "./mail-transport";
import { type EmailTemplate, type TemplateName, type TemplateProps, templates } from "./templates";
import { logo } from "./templates/logo";

export interface Email<Name extends TemplateName> {
  to: string;
  template: Name;
  props: TemplateProps<Name>;
}

/** The only way to send an email. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
  ) {}

  /**
   * Never rejects: a lost email must not undo or fail the operation it reports, so a failure is
   * only logged. The logger replaces the recipient with a hash. Props and error messages are never
   * logged, because they can hold names, tokens and links with tokens.
   */
  async send<Name extends TemplateName>(email: Email<Name>): Promise<void> {
    const recipient = { email: email.to, template: email.template };
    let stage = "render";
    try {
      const message = await this.compose(email);
      stage = "send";
      await this.transport.send(message);
      this.logger.log(recipient, "Email sent");
    } catch (error) {
      this.logger.error(
        {
          ...recipient,
          stage,
          error: describeFailure(error),
          // A template fails because of our own code, so its location is needed to fix it.
          ...(stage === "render" && { stack: stackFrames(error) }),
        },
        "Email was not sent",
      );
    }
  }

  private async compose<Name extends TemplateName>({
    to,
    template,
    props,
  }: Email<Name>): Promise<MailMessage> {
    const { subject, body }: EmailTemplate<TemplateProps<Name>> = templates[template];
    return {
      from: this.env.EMAIL_FROM,
      to,
      subject: subject(props),
      html: await render(body(props)),
      inlineImages: [logo],
    };
  }
}
