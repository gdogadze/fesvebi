import {
  inferAdditionalFields,
  magicLinkClient,
  organizationClient,
  twoFactorClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Talks to `/api/auth` of this site, which the rewrites pass to the API. */
export const authClient = createAuthClient({
  plugins: [
    magicLinkClient(),
    organizationClient(),
    twoFactorClient(),
    // Only for the types: the fields that the API adds to Better Auth's own.
    inferAdditionalFields({
      user: { platformRole: { type: ["OPERATOR"], required: false, input: false } },
      session: { twoFactorVerified: { type: "boolean", required: false, input: false } },
    }),
  ],
});
