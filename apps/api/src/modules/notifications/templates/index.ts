import type { ReactElement } from "react";
import { testEmail } from "./test-email";

/** All text of an email, its subject included, lives in its template. Callers pass only data. */
export interface EmailTemplate<Props> {
  subject: (props: Props) => string;
  body: (props: Props) => ReactElement;
}

export const templates = { test: testEmail };

export type TemplateName = keyof typeof templates;
export type TemplateProps<Name extends TemplateName> = Parameters<
  (typeof templates)[Name]["body"]
>[0];
