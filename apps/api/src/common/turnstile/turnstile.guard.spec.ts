import { type ExecutionContext, ForbiddenException, Logger } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../config/env";
import { TurnstileGuard } from "./turnstile.guard";
import { TurnstileService } from "./turnstile.service";

const SECRET = "test-secret-key";
const TOKEN = "test-token";

function contextWith(token: string | undefined): ExecutionContext {
  const request = { get: (name: string) => (name === "X-Turnstile-Token" ? token : undefined) };
  return { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
}

describe("TurnstileGuard", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const logError = vi.spyOn(Logger.prototype, "error");
  const guard = new TurnstileGuard(new TurnstileService({ TURNSTILE_SECRET_KEY: SECRET } as Env));

  async function expectRefusal(token: string | undefined) {
    const refusal = await guard.canActivate(contextWith(token)).catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(ForbiddenException);
    expect((refusal as ForbiddenException).getResponse()).toEqual({ code: "TURNSTILE_FAILED" });
  }

  function expectLogWithoutSecrets() {
    expect(logError).toHaveBeenCalledOnce();
    const logged = JSON.stringify(logError.mock.calls, (_key, value: unknown) =>
      value instanceof Error ? { message: value.message, stack: value.stack } : value,
    );
    expect(logged).not.toContain(SECRET);
    expect(logged).not.toContain(TOKEN);
  }

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    logError.mockImplementation(() => {});
  });

  afterEach(() => {
    fetchMock.mockReset();
    logError.mockReset();
    vi.unstubAllGlobals();
  });

  it("lets a request with a valid token through", async () => {
    fetchMock.mockResolvedValue(Response.json({ success: true, "error-codes": [] }));

    await expect(guard.canActivate(contextWith(TOKEN))).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(init?.body as string)).toEqual({ secret: SECRET, response: TOKEN });
  });

  it.each([undefined, ""])(
    "refuses a missing token without asking Cloudflare (%j)",
    async (token) => {
      await expectRefusal(token);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each(["invalid-input-response", "timeout-or-duplicate"])(
    "refuses a token that Cloudflare rejects with %s",
    async (code) => {
      fetchMock.mockResolvedValue(Response.json({ success: false, "error-codes": [code] }));

      await expectRefusal(TOKEN);
      expect(logError).not.toHaveBeenCalled();
    },
  );

  it("refuses and reports a wrong secret key", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ success: false, "error-codes": ["invalid-input-secret"] }, { status: 400 }),
    );

    await expectRefusal(TOKEN);
    expectLogWithoutSecrets();
    expect(JSON.stringify(logError.mock.calls)).toContain("invalid-input-secret");
  });

  it.each<[string, () => Promise<Response>]>([
    ["cannot be reached", () => Promise.reject(new TypeError("fetch failed"))],
    ["does not answer in time", () => Promise.reject(new DOMException("Timeout", "TimeoutError"))],
    [
      "answers without JSON",
      () => Promise.resolve(new Response("<h1>Bad gateway</h1>", { status: 502 })),
    ],
    ["answers with an unknown body", () => Promise.resolve(Response.json({ success: "true" }))],
  ])("refuses the request when Cloudflare %s", async (_name, answer) => {
    fetchMock.mockImplementation(answer);

    await expectRefusal(TOKEN);
    expectLogWithoutSecrets();
  });
});
