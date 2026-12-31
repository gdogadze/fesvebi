import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import DonatePage from "./page";

const API = "http://api.example";
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));

beforeEach(() => vi.stubEnv("API_INTERNAL_URL", API));

afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
});

afterAll(() => server.close());

it("is not found when the round does not exist or is not public", async () => {
  server.use(
    http.get(`${API}/api/v1/rounds/:id`, () =>
      HttpResponse.json({ code: "ROUND_NOT_FOUND" }, { status: 404 }),
    ),
  );

  await expect(
    DonatePage({ params: Promise.resolve({ roundId: "testround" }) }),
  ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
});
