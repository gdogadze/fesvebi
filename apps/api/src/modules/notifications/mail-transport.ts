import type { Env } from "../../common/config/env";
import { ResendTransport } from "./resend.transport";
import { SmtpTransport } from "./smtp.transport";

/** A picture shown inside the message as `<img src="cid:…">`. */
export interface InlineImage {
  cid: string;
  filename: string;
  content: Buffer;
}

export interface MailMessage {
  from: string;
  to: string;
  subject: string;
  html: string;
  inlineImages: InlineImage[];
}

export interface MailTransport {
  /** Rejects when the message was not accepted. */
  send(message: MailMessage): Promise<void>;
}

export const MAIL_TRANSPORT = Symbol("MAIL_TRANSPORT");

export function createMailTransport({ RESEND_API_KEY, SMTP_URL }: Env): MailTransport {
  if (RESEND_API_KEY) return new ResendTransport(RESEND_API_KEY);
  return new SmtpTransport(SMTP_URL as string); // parseEnv requires one of the two.
}
