import { defineConfig } from "orval";

export default defineConfig({
  hooks: {
    input: "./openapi.json",
    output: {
      target: "./src/client.ts",
      client: "react-query",
      httpClient: "fetch",
      override: { fetch: { forceSuccessResponse: true, includeHttpResponseReturnType: false } },
    },
  },
  zod: {
    input: "./openapi.json",
    output: { target: "./src/zod.ts", client: "zod" },
  },
});
