import { inspect } from "node:util";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { render } from "react-email";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import { MAIL_TRANSPORT, type MailMessage, type MailTransport } from "./mail-transport";
import { type EmailTemplate, type TemplateName, type TemplateProps, templates } from "./templates";
import { logo } from "./templates/logo";

export interface Email<Name extends TemplateName> {
  to: string;
  template: Name;
  props: TemplateProps<Name>;
}

/** An email server can quote the message in its answer, and a link can carry a token in its path. */
function describeWithoutLinks(error: unknown): string {
  return inspect(error).replace(/https?:\/\/[^\s"'<>]+/gi, "[LINK]");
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
   * only logged. The logger replaces the recipient with a hash. Props are never logged, because
   * they can hold tokens and links with tokens.
   */
  async send<Name extends TemplateName>(email: Email<Name>): Promise<void> {
    const { to, template } = email;
    try {
      await this.transport.send(await this.compose(email));
      this.logger.log({ email: to, template }, "Email sent");
    } catch (error) {
      this.logger.error(
        { error: describeWithoutLinks(error), email: to, template },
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
