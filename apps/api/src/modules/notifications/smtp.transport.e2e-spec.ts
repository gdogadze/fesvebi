import { GenericContainer, type StartedTestContainer, Wait } from "testcontainers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SmtpTransport } from "./smtp.transport";

const SMTP_PORT = 1025;
const HTTP_PORT = 8025;

describe("SmtpTransport", () => {
  let mailpit: StartedTestContainer;

  beforeAll(async () => {
    // Same image as docker-compose.yml.
    mailpit = await new GenericContainer("axllent/mailpit:v1.35.1")
      .withExposedPorts(SMTP_PORT, HTTP_PORT)
      .withWaitStrategy(Wait.forHttp("/readyz", HTTP_PORT))
      .start();
  }, 60_000);

  afterAll(() => mailpit.stop());

  it("delivers a message with its inline image to Mailpit", async () => {
    const host = mailpit.getHost();
    await new SmtpTransport(`smtp://${host}:${mailpit.getMappedPort(SMTP_PORT)}`).send({
      from: "noreply@example.com",
      to: "donor@example.com",
      subject: "სატესტო წერილი",
      html: '<p>გამარჯობა</p><img src="cid:logo">',
      inlineImages: [{ cid: "logo", filename: "logo.png", content: Buffer.from("image") }],
    });

    const response = await fetch(
      `http://${host}:${mailpit.getMappedPort(HTTP_PORT)}/api/v1/message/latest`,
    );
    expect(await response.json()).toMatchObject({
      From: { Address: "noreply@example.com" },
      To: [{ Address: "donor@example.com" }],
      Subject: "სატესტო წერილი",
      HTML: expect.stringContaining("გამარჯობა") as string,
      Inline: [{ ContentID: "logo", FileName: "logo.png" }],
    });
  });
});
