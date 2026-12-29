import type { MailMessage, MailTransport } from "./mail-transport";

const RESEND_URL = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;

/** Leaves out the message of the answer, because it can quote the email. */
export class ResendError extends Error {
  override readonly name = "ResendError";

  constructor(
    readonly status: number,
    /** Resend's name of the error, e.g. `validation_error`. */
    readonly reason: unknown,
  ) {
    super("Resend rejected the email");
  }
}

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
      throw new ResendError(response.status, await errorName(response));
    }
  }
}

async function errorName(response: Response): Promise<unknown> {
  const body: unknown = await response.json().catch(() => undefined);
  return (Object(body) as { name?: unknown }).name;
}
