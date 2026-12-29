import type { INestApplication } from "@nestjs/common";
import type { ExpressAdapter } from "@nestjs/platform-express";
import { SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { createOpenApiDocument } from "./common/openapi";

const API_PREFIX = "api/v1";

/** HTTP setup shared by the server and the tests. */
export function configureApp(app: INestApplication): void {
  // Requests arrive through Vercel and Render, so the socket address is a proxy's. Render does not
  // document how many proxies it adds, so `request.ip` is the first X-Forwarded-For address, which
  // Vercel sets itself. A caller that skips Vercel can forge it: it is a hint, never a proof.
  (app.getHttpAdapter() as ExpressAdapter).set("trust proxy", true);
  app.use(helmet());
  // Platform health checks call the API directly, not through the web origin. Better Auth has its
  // own prefix.
  app.setGlobalPrefix(API_PREFIX, { exclude: ["health", "api/auth/*path"] });
  app.enableShutdownHooks();
  SwaggerModule.setup(API_PREFIX, app, () => createOpenApiDocument(app), {
    ui: false,
    raw: ["json"],
    jsonDocumentUrl: `${API_PREFIX}/openapi.json`,
  });
}
