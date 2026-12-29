import { z } from "zod";

/** `https://example.com`: no path and no trailing slash, so that a path can be appended to it. */
export const originSchema = z
  .url({ protocol: /^https?$/ })
  .regex(/^[^/]+:\/\/[^/?#@\s]+$/, "must be an origin without a path");
