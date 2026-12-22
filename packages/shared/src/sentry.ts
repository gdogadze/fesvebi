import { redact } from "./redact.js";

/** Sentry options of the api and the web. The SDK collects all of this data unless told not to. */
export const sentryPrivacyOptions = {
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
    stackFrameVariables: false,
  },
  beforeSend: redactEvent,
};

/** Last step before an event leaves the app: applies the same rule as the logs. */
function redactEvent<Event extends object>(event: Event): Event {
  // Internal SDK objects, some of them circular. The SDK removes them before sending.
  const { sdkProcessingMetadata, ...payload } = event as Event & {
    sdkProcessingMetadata?: unknown;
  };
  return { ...(redact(payload) as Event), sdkProcessingMetadata };
}
