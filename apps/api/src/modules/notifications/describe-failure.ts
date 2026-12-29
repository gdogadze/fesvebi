/**
 * What may be logged about a failed email. An email server can quote the message, with its names
 * and token links, in any text it returns, so messages are never logged. Each field is logged
 * only if it has the shape of a code.
 */
const LOGGED_FIELDS = {
  /** Node.js and nodemailer, e.g. `ECONNREFUSED`. */
  code: /^[A-Z][A-Z0-9_]{0,63}$/,
  /** The SMTP command that failed, without its arguments, e.g. `RCPT TO`. */
  command: /^[A-Z][A-Z0-9 -]{0,31}$/,
  /** The SMTP reply code. */
  responseCode: /^\d{3}$/,
  /** The HTTP status and the error name of Resend. */
  status: /^\d{3}$/,
  reason: /^[a-z_]{1,64}$/,
};
const ERROR_TYPE = /^[A-Za-z]{0,60}(Error|Exception)$/;
const STACK_FRAME = /^at .+:\d+:\d+\)?$/;
const MAX_CAUSES = 3;

export type Failure = Record<string, unknown>;

export function describeFailure(error: unknown, causesLeft = MAX_CAUSES): Failure {
  if (!(error instanceof Error)) return { type: typeof error };
  const failure: Failure = { type: ERROR_TYPE.test(error.name) ? error.name : "Error" };
  for (const [name, shape] of Object.entries(LOGGED_FIELDS)) {
    const value: unknown = Reflect.get(error, name);
    if ((typeof value === "string" || typeof value === "number") && shape.test(String(value))) {
      failure[name] = value;
    }
  }
  if (error.cause !== undefined && causesLeft > 0) {
    failure.cause = describeFailure(error.cause, causesLeft - 1);
  }
  return failure;
}

/** The code locations of an error. Its stack starts with the message, which is left out. */
export function stackFrames(error: unknown): string[] {
  if (!(error instanceof Error) || !error.message || !error.stack) return [];
  const messageStart = error.stack.indexOf(`${error.message}\n`);
  if (messageStart === -1) return [];
  return error.stack
    .slice(messageStart + error.message.length)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => STACK_FRAME.test(line));
}
