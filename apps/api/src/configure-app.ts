import type { INestApplication } from "@nestjs/common";
import { SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { createOpenApiDocument } from "./common/openapi";

const API_PREFIX = "api/v1";

/** HTTP setup shared by the server and the tests. */
export function configureApp(app: INestApplication): void {
  app.use(helmet());
  // Platform health checks call the API directly, not through the web origin.
  app.setGlobalPrefix(API_PREFIX, { exclude: ["health"] });
  app.enableShutdownHooks();
  SwaggerModule.setup(API_PREFIX, app, () => createOpenApiDocument(app), {
    ui: false,
    raw: ["json"],
    jsonDocumentUrl: `${API_PREFIX}/openapi.json`,
  });
}
