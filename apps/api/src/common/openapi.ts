import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from "@nestjs/swagger";
import { cleanupOpenApiDoc } from "nestjs-zod";

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder().setTitle("Fesvebi API").setVersion("1").build();
  return cleanupOpenApiDoc(
    SwaggerModule.createDocument(app, config, {
      // Generated hooks take their names from here: `useHealthCheck`, not `useHealthControllerCheck`.
      operationIdFactory: (controller, method) =>
        `${controller.replace("Controller", "")}_${method}`,
    }),
  );
}
