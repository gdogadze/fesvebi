import { z } from "zod";

/** What the login form sends to get a sign-in link. */
export const magicLinkRequestSchema = z.object({ email: z.email() });
