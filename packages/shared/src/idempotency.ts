/** Request header with a UUID that the client makes once per form. A retry sends the same one. */
export const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";

/** The error code when the header is missing. */
export const IDEMPOTENCY_KEY_REQUIRED = "IDEMPOTENCY_KEY_REQUIRED";

/** The error code when the key already belongs to an operation on another round. */
export const IDEMPOTENCY_KEY_REUSED = "IDEMPOTENCY_KEY_REUSED";
