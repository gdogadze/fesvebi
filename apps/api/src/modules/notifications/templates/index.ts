import type { ReactElement } from "react";
import { accountExistsEmail } from "./account-exists";
import { applicationApprovedEmail } from "./application-approved";
import { applicationRejectedEmail } from "./application-rejected";
import { applicationSubmittedEmail } from "./application-submitted";
import { confirmEmailEmail } from "./confirm-email";
import { donationConfirmedEmail } from "./donation-confirmed";
import { invitationEmail } from "./invitation";
import { magicLinkEmail } from "./magic-link";
import { pledgeCreatedEmail } from "./pledge-created";
import { pledgeExpiringEmail } from "./pledge-expiring";
import { resetPasswordEmail } from "./reset-password";
import { roundApprovedEmail } from "./round-approved";
import { roundRejectedEmail } from "./round-rejected";
import { roundSubmittedEmail } from "./round-submitted";
import { testEmail } from "./test-email";

/** All text of an email, its subject included, lives in its template. Callers pass only data. */
export interface EmailTemplate<Props> {
  subject: (props: Props) => string;
  body: (props: Props) => ReactElement;
}

const definitions = {
  accountExists: accountExistsEmail,
  applicationApproved: applicationApprovedEmail,
  applicationRejected: applicationRejectedEmail,
  applicationSubmitted: applicationSubmittedEmail,
  confirmEmail: confirmEmailEmail,
  donationConfirmed: donationConfirmedEmail,
  invitation: invitationEmail,
  magicLink: magicLinkEmail,
  pledgeCreated: pledgeCreatedEmail,
  pledgeExpiring: pledgeExpiringEmail,
  resetPassword: resetPasswordEmail,
  roundApproved: roundApprovedEmail,
  roundRejected: roundRejectedEmail,
  roundSubmitted: roundSubmittedEmail,
  test: testEmail,
};

type PropsByTemplate = {
  [Name in keyof typeof definitions]: Parameters<(typeof definitions)[Name]["body"]>[0];
};
export type TemplateName = keyof PropsByTemplate;
export type TemplateProps<Name extends TemplateName> = PropsByTemplate[Name];

/** Typed per name, so that a template can be rendered without knowing which one it is. */
export const templates: { [Name in TemplateName]: EmailTemplate<TemplateProps<Name>> } =
  definitions;
