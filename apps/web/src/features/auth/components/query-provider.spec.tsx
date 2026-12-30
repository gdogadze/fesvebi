// @vitest-environment jsdom
import { useMutation, useQuery } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryProvider } from "./query-provider";

const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const TWO_FACTOR_PAGE = "/operator/two-factor?callbackURL=%2Foperator%2Frounds%3Fstatus%3DREADY";

/** Fails like the generated API client. */
const failWith = (code: string, status = 403) =>
  vi.fn(() => Promise.reject(Object.assign(new Error(), { status, info: { code } })));

beforeEach(() => {
  router.replace.mockClear();
  history.replaceState(null, "", "/operator/rounds?status=READY");
});

afterEach(cleanup);

function Rounds({ load }: { load: () => Promise<unknown> }) {
  useQuery({ queryKey: ["rounds"], queryFn: load });
  return null;
}

function Approve({ send }: { send: () => Promise<unknown> }) {
  const { mutate } = useMutation({ mutationFn: send });
  return <button onClick={() => mutate()} />;
}

it("sends the operator to the 2FA page and back when a query needs it, without retries", async () => {
  const load = failWith("TWO_FACTOR_REQUIRED");
  render(<Rounds load={load} />, { wrapper: QueryProvider });

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(TWO_FACTOR_PAGE));
  expect(load).toHaveBeenCalledTimes(1);
});

it("does the same when a mutation needs it", async () => {
  render(<Approve send={failWith("TWO_FACTOR_REQUIRED")} />, { wrapper: QueryProvider });

  fireEvent.click(screen.getByRole("button"));

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(TWO_FACTOR_PAGE));
});

it("leaves other errors to the page", async () => {
  const send = failWith("FORBIDDEN");
  render(<Approve send={send} />, { wrapper: QueryProvider });

  fireEvent.click(screen.getByRole("button"));

  await waitFor(() => expect(send).toHaveBeenCalled());
  await expect(send.mock.results[0]?.value).rejects.toThrow();
  expect(router.replace).not.toHaveBeenCalled();
});

it("sends the user to the login page and back when the session has ended", async () => {
  const load = failWith("UNAUTHORIZED", 401);
  render(<Rounds load={load} />, { wrapper: QueryProvider });

  await waitFor(() =>
    expect(router.replace).toHaveBeenCalledWith(
      "/login?callbackURL=%2Foperator%2Frounds%3Fstatus%3DREADY",
    ),
  );
  expect(load).toHaveBeenCalledTimes(1);
});

it.each([
  ["does not repeat a request that the API refused", 404, 1],
  ["repeats a request that failed three times", 500, 4],
])("%s", async (_name, status, count) => {
  vi.useFakeTimers();
  const load = failWith("SOMETHING", status);
  render(<Rounds load={load} />, { wrapper: QueryProvider });

  await vi.advanceTimersByTimeAsync(60_000);

  expect(load).toHaveBeenCalledTimes(count);
  vi.useRealTimers();
});
