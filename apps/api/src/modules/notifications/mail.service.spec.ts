import { readFileSync } from "node:fs";
import path from "node:path";
import { Test, type TestingModule } from "@nestjs/testing";
import { Logger as PinoLogger, LoggerModule } from "nestjs-pino";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeMailTransport } from "../../../test/fake-mail-transport";
import { ENV } from "../../common/config/config.module";
import { loggerOptions } from "../../common/logging/logger-options";
import { MAIL_TRANSPORT } from "./mail-transport";
import { MailService } from "./mail.service";

const LINK = "https://example.com/verify/path-s3cret?token=query-s3cret";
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

  afterEach(() => module.close());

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

  it("embeds the logo that the layout shows", async () => {
    await mail.send(email);

    const [message] = transport.sent;
    const logo = readFileSync(path.join(__dirname, "templates/logo.png"));
    expect(message?.inlineImages).toEqual([{ cid: "logo", filename: "logo.png", content: logo }]);
    expect(message?.html).toContain('src="cid:logo"');
  });

  it("logs a failure instead of throwing it", async () => {
    transport.failure = new Error("mailbox unavailable");

    await expect(mail.send(email)).resolves.toBeUndefined();

    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({
      level: 50,
      msg: "Email was not sent",
      template: "test",
      error: expect.stringContaining("mailbox unavailable") as string,
    });
  });

  it("logs the recipient only as a hash, and no link or token", async () => {
    await mail.send(email);
    transport.failure = Object.assign(
      new Error(`rejected <donor@example.com>: ${email.props.link}`),
      {
        rejected: ["donor@example.com"],
      },
    );
    await mail.send(email);

    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(JSON.parse(line)).toMatchObject({
        email: expect.stringMatching(/^email:[0-9a-f]{16}$/) as string,
      });
    }
    expect(lines.join("")).not.toMatch(/donor@example\.com|s3cret/);
  });
});
