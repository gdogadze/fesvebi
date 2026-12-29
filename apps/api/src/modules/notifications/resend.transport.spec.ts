import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ResendTransport } from "./resend.transport";

const message = {
  from: "noreply@example.com",
  to: "donor@example.com",
  subject: "Subject",
  html: "<p>Body</p>",
  inlineImages: [{ cid: "logo", filename: "logo.png", content: Buffer.from("image") }],
};

describe("ResendTransport", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("posts the message to the Resend API", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: "1" }));

    await new ResendTransport("key").send(message);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init).toMatchObject({ method: "POST", headers: { Authorization: "Bearer key" } });
    expect(JSON.parse(init?.body as string)).toEqual({
      from: "noreply@example.com",
      to: "donor@example.com",
      subject: "Subject",
      html: "<p>Body</p>",
      attachments: [
        {
          filename: "logo.png",
          content: Buffer.from("image").toString("base64"),
          content_id: "logo",
        },
      ],
    });
  });

  it("fails with the status and the error name when Resend rejects the message", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ name: "validation_error", message: "Domain not verified" }, { status: 403 }),
    );

    await expect(new ResendTransport("key").send(message)).rejects.toMatchObject({
      status: 403,
      reason: "validation_error",
    });
  });

  it("fails with the status when the answer is not JSON", async () => {
    fetchMock.mockResolvedValue(new Response("<h1>Bad gateway</h1>", { status: 502 }));

    await expect(new ResendTransport("key").send(message)).rejects.toMatchObject({
      status: 502,
      reason: undefined,
    });
  });
});
