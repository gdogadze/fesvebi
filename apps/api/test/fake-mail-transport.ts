import type { MailMessage, MailTransport } from "../src/modules/notifications/mail-transport";

/** Keeps messages in memory instead of sending them. Set `failure` to make sending fail. */
export class FakeMailTransport implements MailTransport {
  readonly sent: MailMessage[] = [];
  attempts = 0;
  failure?: Error;

  send(message: MailMessage): Promise<void> {
    this.attempts += 1;
    if (this.failure) return Promise.reject(this.failure);
    this.sent.push(message);
    return Promise.resolve();
  }
}
