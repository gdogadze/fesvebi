/** The error code of a request to Better Auth, or `null` when it succeeded. */
export async function failureOf(
  request: Promise<{ error: { code?: string } | null }>,
): Promise<string | null> {
  try {
    const { error } = await request;
    return error && (error.code ?? "UNKNOWN_ERROR");
  } catch {
    return "NETWORK_ERROR";
  }
}
