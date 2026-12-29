import request, { type Response } from "supertest";
import type { TestApp } from "./create-test-app";

/** The path of the newest sign-in link, as the web origin's rewrites pass it to the API. */
export function lastMagicLink({ mail }: TestApp): string {
  const href = /href="([^"]+\/magic-link\/verify[^"]+)"/.exec(mail.sent.at(-1)?.html ?? "")?.[1];
  if (!href) throw new Error("No sign-in link was sent");
  const { pathname, search } = new URL(href.replaceAll("&amp;", "&"));
  return pathname + search;
}

/** Signs in with a magic link. The response of the link sets the session cookie. */
export async function signIn(test: TestApp, email: string): Promise<Response> {
  const server = test.app.getHttpServer();
  await request(server).post("/api/auth/sign-in/magic-link").send({ email }).expect(200);
  return request(server).get(lastMagicLink(test)).expect(302);
}

/** What the browser sends back after `response`: the cookies without their attributes. */
export function cookieHeader(response: Response): string {
  return setCookies(response)
    .map((cookie) => cookie.split(";", 1)[0])
    .join("; ");
}

export function setCookies({ headers }: Response): string[] {
  return (headers["set-cookie"] as unknown as string[] | undefined) ?? [];
}
