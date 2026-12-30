// @vitest-environment jsdom
import { useMutation, useQuery } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OperatorQueryProvider } from "./operator-query-provider";

const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const TWO_FACTOR_PAGE = "/operator/two-factor?callbackURL=%2Foperator%2Frounds%3Fstatus%3DREADY";

/** Fails like the generated API client. */
const failWith = (code: string) =>
  vi.fn(() => Promise.reject(Object.assign(new Error(), { status: 403, info: { code } })));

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
  render(<Rounds load={load} />, { wrapper: OperatorQueryProvider });

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(TWO_FACTOR_PAGE));
  expect(load).toHaveBeenCalledTimes(1);
});

it("does the same when a mutation needs it", async () => {
  render(<Approve send={failWith("TWO_FACTOR_REQUIRED")} />, { wrapper: OperatorQueryProvider });

  fireEvent.click(screen.getByRole("button"));

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(TWO_FACTOR_PAGE));
});

it("leaves other errors to the page", async () => {
  const send = failWith("FORBIDDEN");
  render(<Approve send={send} />, { wrapper: OperatorQueryProvider });

  fireEvent.click(screen.getByRole("button"));

  await waitFor(() => expect(send).toHaveBeenCalled());
  await expect(send.mock.results[0]?.value).rejects.toThrow();
  expect(router.replace).not.toHaveBeenCalled();
});
