import type { Env } from "../../common/config/env";
import type { Email } from "../notifications/mail.service";

/** How long an invitation to a school can be accepted. */
export const INVITATION_HOURS = 48;

export interface SentInvitation {
  /** Also the token in the link: whoever knows it can open the invitation. */
  id: string;
  email: string;
  organization: { name: string };
}

export function invitationEmail(
  { BETTER_AUTH_URL }: Env,
  { id, email, organization }: SentInvitation,
): Email<"invitation"> {
  return {
    to: email,
    template: "invitation",
    props: {
      link: `${BETTER_AUTH_URL}/invite/${id}`,
      schoolName: organization.name,
      validHours: INVITATION_HOURS,
    },
  };
}
