// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/ka.json";

const EMAIL = "donor@example.com";
const PASSWORD = "test-password";
const { errors, forgotPassword, login, register, resetPassword } = messages;

let answer: () => Response;
const requests: { path: string; body: unknown }[] = [];

beforeEach(() => {
  // The auth client takes `fetch` when it is created, so every test gets a new one.
  vi.resetModules();
  answer = () => Response.json({ status: true });
  requests.length = 0;
  vi.stubGlobal("fetch", (input: string | URL | Request, init?: RequestInit) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input, location.origin);
    if (pathname.endsWith("/get-session")) return Promise.resolve(Response.json(null));
    requests.push({
      path: pathname,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
    });
    return Promise.resolve(answer());
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = (form: ReactNode) =>
  render(
    <NextIntlClientProvider locale="ka" messages={messages}>
      {form}
    </NextIntlClientProvider>,
  );

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

const link = (name: string) => screen.getByRole("link", { name }).getAttribute("href");

describe("RegisterForm", () => {
  async function submit(password: string) {
    const { RegisterForm } = await import("./register-form");
    show(<RegisterForm callbackPath="/invite/token" />);
    fill(login.email, EMAIL);
    fill(login.password, password);
    press(register.submit);
  }

  it("creates an account and says where the link was sent", async () => {
    await submit(PASSWORD);

    expect(await screen.findByText(register.sent.replace("{email}", EMAIL))).toBeTruthy();
    expect(requests).toEqual([
      {
        path: "/api/auth/sign-up/email",
        body: { name: "", email: EMAIL, password: PASSWORD, callbackURL: "/invite/token" },
      },
    ]);
    expect(link(register.signIn)).toBe("/login?callbackURL=%2Finvite%2Ftoken");
  });

  it("refuses a short password before it is sent", async () => {
    await submit("short");

    const error = await screen.findByRole("alert");
    expect(error.textContent).toBe(
      register.passwordInvalid.replace("{min}", "10").replace("{max}", "128"),
    );
    expect(requests).toEqual([]);
  });

  it("says so when it fails", async () => {
    answer = () => Response.json({}, { status: 500 });
    await submit(PASSWORD);
    expect(await screen.findByText(register.failed)).toBeTruthy();
  });
});

it("ForgotPasswordForm asks for a link that keeps the requested page", async () => {
  const { ForgotPasswordForm } = await import("./forgot-password-form");
  show(<ForgotPasswordForm callbackPath="/donor" />);

  fill(login.email, EMAIL);
  press(forgotPassword.submit);

  expect(await screen.findByText(forgotPassword.sent.replace("{email}", EMAIL))).toBeTruthy();
  expect(requests).toEqual([
    { path: "/api/auth/request-password-reset", body: { email: EMAIL, redirectTo: "/donor" } },
  ]);
});

describe("ResetPasswordForm", () => {
  async function open(token: string | undefined) {
    const { ResetPasswordForm } = await import("./reset-password-form");
    show(<ResetPasswordForm token={token} callbackPath="/donor" />);
  }

  it("saves the password and leads to the login page", async () => {
    await open("test-token");
    fill(resetPassword.password, PASSWORD);
    press(resetPassword.submit);

    expect(await screen.findByText(resetPassword.done)).toBeTruthy();
    expect(requests).toEqual([
      {
        path: "/api/auth/reset-password",
        body: { newPassword: PASSWORD, token: "test-token" },
      },
    ]);
    expect(link(resetPassword.signIn)).toBe("/login?callbackURL=%2Fdonor");
  });

  it("offers a new link when this one does not work any more", async () => {
    answer = () => Response.json({ code: "INVALID_TOKEN" }, { status: 400 });
    await open("test-token");
    fill(resetPassword.password, PASSWORD);
    press(resetPassword.submit);

    expect(await screen.findByText(errors.INVALID_TOKEN)).toBeTruthy();
    expect(link(resetPassword.newLink)).toBe("/forgot-password?callbackURL=%2Fdonor");
  });

  it("offers a new link when the address has no token", async () => {
    await open(undefined);
    expect(screen.getByText(errors.INVALID_TOKEN)).toBeTruthy();
    expect(screen.queryByLabelText(resetPassword.password)).toBeNull();
  });

  it("keeps the form after another error", async () => {
    answer = () => Response.json({}, { status: 500 });
    await open("test-token");
    fill(resetPassword.password, PASSWORD);
    press(resetPassword.submit);

    await waitFor(() => expect(screen.getByText(resetPassword.failed)).toBeTruthy());
    expect(screen.getByLabelText(resetPassword.password)).toBeTruthy();
  });
});
