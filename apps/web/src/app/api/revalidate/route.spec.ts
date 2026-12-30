import { revalidateTag } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));

beforeEach(() => vi.stubEnv("REVALIDATE_SECRET", "test-revalidate-secret-of-32-or-more"));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const post = (body: string, authorization?: string) =>
  POST(
    new Request("http://web.example/api/revalidate", {
      method: "POST",
      headers: authorization ? { authorization } : {},
      body,
    }),
  );
const TAGS = JSON.stringify({ tags: ["school:first", "school:second"] });

describe("POST /api/revalidate", () => {
  it("expires every tag at once", async () => {
    const response = await post(TAGS, "Bearer test-revalidate-secret-of-32-or-more");

    expect(response.status).toBe(204);
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([
      ["school:first", { expire: 0 }],
      ["school:second", { expire: 0 }],
    ]);
  });

  it.each([undefined, "Bearer wrong", "Bearer ", "test-revalidate-secret-of-32-or-more"])(
    "refuses the authorization %j",
    async (authorization) => {
      const response = await post(TAGS, authorization);

      expect(response.status).toBe(401);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, ""])("refuses everyone when its own secret is %j", async (secret) => {
    vi.stubEnv("REVALIDATE_SECRET", secret);

    expect((await post(TAGS, "Bearer ")).status).toBe(401);
    expect((await post(TAGS, "Bearer undefined")).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each(["", "[]", '{"tags":"school:first"}', '{"tags":[""]}'])(
    "refuses the body %j",
    async (body) => {
      const response = await post(body, "Bearer test-revalidate-secret-of-32-or-more");

      expect(response.status).toBe(400);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );
});
