import { existsSync } from "node:fs";
import path from "node:path";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { parseEnv } from "./src/env";

// Local development shares one .env with the API; deployed environments set real variables.
const localEnv = path.join(import.meta.dirname, "../../.env");
if (existsSync(localEnv)) process.loadEnvFile(localEnv);

// Next.js loads this file on dev, build and start, so invalid env stops all three.
const env = parseEnv(process.env);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The browser only talks to the web origin, which keeps the session cookie first-party.
  rewrites: () =>
    Promise.resolve([{ source: "/api/:path*", destination: `${env.API_INTERNAL_URL}/api/:path*` }]),
};

export default withSentryConfig(createNextIntlPlugin()(nextConfig), {
  silent: true,
  telemetry: false,
  // Uploading source maps needs an auth token; not set up yet.
  sourcemaps: { disable: true },
});
