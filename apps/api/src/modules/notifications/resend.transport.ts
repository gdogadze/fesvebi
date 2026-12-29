import type { MailMessage, MailTransport } from "./mail-transport";

const RESEND_URL = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;

/** Sends over HTTP, because Render's free plan blocks outgoing SMTP ports. */
export class ResendTransport implements MailTransport {
  constructor(private readonly apiKey: string) {}

  async send({ inlineImages, ...message }: MailMessage): Promise<void> {
    const attachments = inlineImages.map(({ cid, filename, content }) => ({
      filename,
      content: content.toString("base64"),
      content_id: cid,
    }));
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...message, attachments }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Resend answered ${response.status}: ${await response.text()}`);
    }
  }
}
