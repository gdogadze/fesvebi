import { makeSignature } from "better-auth/crypto";
import type { Session } from "../src/generated/prisma/client";
import { TEST_AUTH_SECRET } from "./create-test-app";

/** The `Cookie` header of a browser that holds this session. */
export async function sessionCookie({ token }: Session): Promise<string> {
  const signature = await makeSignature(token, TEST_AUTH_SECRET);
  return `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
}
