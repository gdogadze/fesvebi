import { readFileSync } from "node:fs";
import path from "node:path";
import { Test, type TestingModule } from "@nestjs/testing";
import { Logger as PinoLogger, LoggerModule } from "nestjs-pino";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeMailTransport } from "../../../test/fake-mail-transport";
import { ENV } from "../../common/config/config.module";
import { loggerOptions } from "../../common/logging/logger-options";
import { MAIL_TRANSPORT } from "./mail-transport";
import { MailService } from "./mail.service";
import { ResendTransport } from "./resend.transport";
import { templates } from "./templates";

const LINK = "https://example.com/verify/path-s3cret?token=query-s3cret";
const SENSITIVE = /donor@example\.com|s3cret/i;
const LOGGED_EMAIL = {
  email: expect.stringMatching(/^email:[0-9a-f]{16}$/) as string,
  template: "test",
};

/** Ways in which an email server can repeat parts of the message in its answer. */
const QUOTED_TEXTS = [
  ["a link", LINK],
  ["a link without a scheme", "blocked example.com/verify/s3cret"],
  ["a link with escaped slashes", String.raw`{"url":"https:\/\/example.com\/verify\/s3cret"}`],
  ["a percent-encoded link", "https%3A%2F%2Fexample.com%2Fverify%2Fs3cret"],
  ["a link wrapped across lines", "https://example.com/ver=\r\nify/s3cret"],
  ["a name", "550 Hello Test S3cret, your donation"],
  ["an address", "donor@example.com refused"],
] as const;

const email = { to: "donor@example.com", template: "test", props: { link: LINK } } as const;

describe("MailService", () => {
  const lines: string[] = [];
  let transport: FakeMailTransport;
  let module: TestingModule;
  let mail: MailService;

  beforeEach(async () => {
    lines.length = 0;
    transport = new FakeMailTransport();
    module = await Test.createTestingModule({
      imports: [
        LoggerModule.forRoot({
          pinoHttp: [loggerOptions, { write: (line: string) => void lines.push(line) }],
        }),
      ],
      providers: [
        MailService,
        { provide: ENV, useValue: { EMAIL_FROM: "noreply@example.com" } },
        { provide: MAIL_TRANSPORT, useValue: transport },
      ],
    }).compile();
    module.useLogger(module.get(PinoLogger));
    mail = module.get(MailService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await module.close();
  });

  function loggedLine(): Record<string, unknown> {
    expect(lines).toHaveLength(1);
    return JSON.parse(lines[0] ?? "") as Record<string, unknown>;
  }

  it("renders the template inside the Georgian base layout", async () => {
    await mail.send(email);

    expect(transport.sent).toHaveLength(1);
    const [message] = transport.sent;
    expect(message).toMatchObject({
      from: "noreply@example.com",
      to: "donor@example.com",
      subject: "სატესტო წერილი",
    });
    expect(new Set(message?.html.match(/lang="\w+"/g))).toEqual(new Set(['lang="ka"']));
    expect(message?.html).toContain("ელფოსტის გაგზავნა მუშაობს");
    expect(message?.html).toContain(`href="${LINK}"`);
    expect(message?.html).toContain("ფესვები თანხას არ ინახავს");
  });

  it("keeps the lines of a review note without the help of a style", async () => {
    const props = { schoolName: "სატესტო სკოლა", reviewNote: "პირველი\nმეორე\r\n\nმესამე" };

    await mail.send({ to: "contact@example.com", template: "applicationRejected", props });

    const html = transport.sent[0]?.html.replaceAll("<!-- -->", "");
    expect(html).toMatch(/პირველი<br\s*\/?>მეორე<br\s*\/?><br\s*\/?>მესამე/);
  });

  it("embeds the logo that the layout shows", async () => {
    await mail.send(email);

    const [message] = transport.sent;
    const logo = readFileSync(path.join(__dirname, "templates/logo.png"));
    expect(message?.inlineImages).toEqual([{ cid: "logo", filename: "logo.png", content: logo }]);
    expect(message?.html).toContain('src="cid:logo"');
  });

  it("loads nothing from the network when the email is opened", async () => {
    await mail.send(email);

    const html = transport.sent[0]?.html ?? "";
    const sources = [...html.matchAll(/\ssrc="([^"]*)"/g)].map(([, source]) => source);
    expect(sources).toEqual(["cid:logo"]);
    expect(html).not.toMatch(
      /<(link|script|iframe|object|embed|video|audio)\b|url\(|@import|srcset=|background=/i,
    );
  });

  it("logs the recipient of a sent email only as a hash, and no props", async () => {
    await mail.send(email);

    expect(loggedLine()).toMatchObject({ level: 30, msg: "Email sent", ...LOGGED_EMAIL });
    expect(lines.join("")).not.toMatch(SENSITIVE);
  });

  describe("when the email cannot be sent", () => {
    it("logs the failure instead of throwing it", async () => {
      transport.failure = new Error("mailbox unavailable");

      await expect(mail.send(email)).resolves.toBeUndefined();

      expect(loggedLine()).toMatchObject({
        level: 50,
        msg: "Email was not sent",
        stage: "send",
        error: { type: "Error" },
        ...LOGGED_EMAIL,
      });
    });

    it.each(QUOTED_TEXTS)("does not log %s that the server quoted", async (_name, text) => {
      transport.failure = Object.assign(new Error(text, { cause: new Error(text) }), {
        code: text,
        command: text,
        response: text,
        reason: text,
        name: text,
      });
      await mail.send(email);

      expect(loggedLine().error).toEqual({ type: "Error", cause: { type: "Error" } });
      expect(lines.join("")).not.toMatch(SENSITIVE);
    });

    it("logs only the code, the reply code and the command of an SMTP failure", async () => {
      // The fields nodemailer sets when a server refuses a recipient.
      transport.failure = Object.assign(new Error(`Recipient command failed: 550 ${LINK}`), {
        code: "EENVELOPE",
        command: "RCPT TO",
        response: `550 <donor@example.com> refused: ${LINK}`,
        responseCode: 550,
        recipient: "donor@example.com",
        rejected: ["donor@example.com"],
      });
      await mail.send(email);

      expect(loggedLine().error).toEqual({
        type: "Error",
        code: "EENVELOPE",
        command: "RCPT TO",
        responseCode: 550,
      });
    });

    it("logs only the status and the error name of a Resend failure", async () => {
      const fetchMock = vi.spyOn(globalThis, "fetch");
      const resend = new MailService(module.get(ENV), new ResendTransport("key"));

      fetchMock.mockResolvedValueOnce(
        Response.json({ name: "validation_error", message: `Bad link ${LINK}` }, { status: 422 }),
      );
      await resend.send(email);
      expect(loggedLine().error).toEqual({
        type: "ResendError",
        status: 422,
        reason: "validation_error",
      });

      lines.length = 0;
      fetchMock.mockResolvedValueOnce(Response.json({ name: LINK }, { status: 500 }));
      await resend.send(email);
      expect(loggedLine().error).toEqual({ type: "ResendError", status: 500 });
    });

    it("keeps the cause of a network failure and the type of a timeout", async () => {
      const refused = Object.assign(new Error(LINK), { code: "ECONNREFUSED" });
      transport.failure = new TypeError(LINK, { cause: refused });
      await mail.send(email);
      expect(loggedLine().error).toEqual({
        type: "TypeError",
        cause: { type: "Error", code: "ECONNREFUSED" },
      });

      lines.length = 0;
      transport.failure = new DOMException(LINK, "TimeoutError");
      await mail.send(email);
      expect(loggedLine().error).toEqual({ type: "TimeoutError" });
    });

    it("survives an error that is its own cause", async () => {
      const failure = new Error("loop");
      failure.cause = failure;
      transport.failure = failure;

      await expect(mail.send(email)).resolves.toBeUndefined();
      expect(lines).toHaveLength(1);
    });

    it("logs where a template failed, without the message", async () => {
      vi.spyOn(templates.test, "body").mockImplementation(() => {
        throw new TypeError(`cannot render ${LINK}\n    at ${LINK}:1:2`);
      });
      await mail.send(email);

      const line = loggedLine();
      expect(line).toMatchObject({ stage: "render", error: { type: "TypeError" } });
      expect(line.stack).toContainEqual(expect.stringMatching(/^at .*mail\.service/));
      expect(lines.join("")).not.toMatch(SENSITIVE);
      expect(transport.attempts).toBe(0);
    });
  });
});
