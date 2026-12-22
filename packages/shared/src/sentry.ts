import type { ExhaustiveDataCollection } from "@sentry/core";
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
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    queues: false,
    // Lines of our own (public) source code.
    frameContextLines: 5,
    // A new category in an SDK update must fail the build until it is decided here.
  } satisfies ExhaustiveDataCollection,
  beforeSend: redactEvent,
  // Only errors are reported; these would bypass beforeSend.
  beforeSendLog: () => null,
  beforeSendMetric: () => null,
};

/** Last step before an event leaves the app: applies the same rule as the logs. */
function redactEvent<Event extends object>(event: Event): Event {
  // Internal SDK objects, some of them circular. The SDK removes them before sending.
  const { sdkProcessingMetadata, ...payload } = event as Event & {
    sdkProcessingMetadata?: unknown;
  };
  return { ...(redact(payload) as Event), sdkProcessingMetadata };
}
