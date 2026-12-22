import { createHash, randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { redact } from "@fesvebi/shared/redact";
import type { Options } from "pino-http";

const REQUEST_ID_HEADER = "x-request-id";
const SAFE_REQUEST_ID = /^[\w-]{1,64}$/;

/** Keeps the caller's request ID when it is safe to log, otherwise creates one. */
function requestId(req: IncomingMessage, res: ServerResponse): string {
  const received = req.headers[REQUEST_ID_HEADER];
  const id =
    typeof received === "string" && SAFE_REQUEST_ID.test(received) ? received : randomUUID();
  res.setHeader(REQUEST_ID_HEADER, id);
  return id;
}

/** Same email → same hash, so log lines can be correlated without revealing the address. */
function hashEmail(email: string): string {
  const normalized = email.trim().replace(/%40/, "@").toLowerCase();
  return `email:${createHash("sha256").update(normalized).digest("hex").slice(0, 16)}`;
}

const MAX_LOGGED_PATH = 512;

/** Query strings can carry tokens and personal data, so only the path is logged. */
function serializeRequest(req: { method: string; url: string }) {
  return { method: req.method, path: req.url.split("?", 1)[0]?.slice(0, MAX_LOGGED_PATH) };
}

export const loggerOptions: Options = {
  genReqId: requestId,
  quietReqLogger: true,
  customAttributeKeys: { reqId: "requestId" },
  serializers: {
    req: serializeRequest,
    res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
  },
  hooks: {
    // pino's `redact` option matches fixed paths only. Redacting the finished line covers
    // nested fields, messages and stack traces too.
    streamWrite: (line) => `${JSON.stringify(redact(JSON.parse(line), hashEmail))}\n`,
  },
};
