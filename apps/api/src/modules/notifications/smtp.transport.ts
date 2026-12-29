import { createTransport } from "nodemailer";
import type { MailMessage, MailTransport } from "./mail-transport";

export class SmtpTransport implements MailTransport {
  private readonly transporter;

  constructor(url: string) {
    this.transporter = createTransport(url);
  }

  async send({ inlineImages, ...message }: MailMessage): Promise<void> {
    await this.transporter.sendMail({ ...message, attachments: inlineImages });
  }
}
