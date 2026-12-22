import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry-options";

Sentry.init({
  ...sentryOptions,
  // Click breadcrumbs copy labels such as aria-label, which can contain a person's name.
  integrations: [Sentry.breadcrumbsIntegration({ dom: false })],
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
