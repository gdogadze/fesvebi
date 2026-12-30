// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useTurnstile } from "./use-turnstile";

const FAILURE = { info: { code: "TURNSTILE_FAILED" } };
const request = vi.fn((token: string) => Promise.resolve(token));

beforeEach(() => void vi.useFakeTimers());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  request.mockClear();
});

const render = () => renderHook(() => useTurnstile()).result.current;

it("waits for a token", async () => {
  const { withToken, onTokenChange } = render();
  const answer = withToken(request);

  onTokenChange("token-1");

  await expect(answer).resolves.toBe("token-1");
});

it("stops waiting when the widget fails, and works again with a later token", async () => {
  const { withToken, onTokenChange, onFailure } = render();
  const answer = withToken(request);

  onFailure();

  await expect(answer).rejects.toMatchObject(FAILURE);
  await expect(withToken(request)).rejects.toMatchObject(FAILURE);
  expect(request).not.toHaveBeenCalled();
  onTokenChange("token-1");
  await expect(withToken(request)).resolves.toBe("token-1");
});

it("does not wait for ever when a blocked script reports nothing", async () => {
  const { withToken } = render();
  const answer = expect(withToken(request)).rejects.toMatchObject(FAILURE);

  await vi.advanceTimersByTimeAsync(30_000);

  await answer;
});

it("does not count the time of the request as waiting", async () => {
  const { withToken, onTokenChange } = render();
  const first = withToken(request);
  onTokenChange("token-1");
  await first;
  await vi.advanceTimersByTimeAsync(30_000);

  const second = withToken(request);
  onTokenChange("token-2");

  await expect(second).resolves.toBe("token-2");
});
