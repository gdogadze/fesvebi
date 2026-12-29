import { magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Talks to `/api/auth` of this site, which the rewrites pass to the API. */
export const authClient = createAuthClient({ plugins: [magicLinkClient()] });
