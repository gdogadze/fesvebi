import { GenericContainer, Wait } from "testcontainers";
import type { TestProject } from "vitest/node";
import { STORAGE_CREDENTIALS } from "./storage-credentials";

declare module "vitest" {
  interface ProvidedContext {
    /** S3 server without buckets. `createBuckets()` makes them for a test that needs storage. */
    storageEndpoint: string;
  }
}

/** Starts one MinIO for the whole run. */
export default async function setup(project: TestProject): Promise<() => Promise<unknown>> {
  // Same image as docker-compose.yml.
  const container = await new GenericContainer(
    "cgr.dev/chainguard/minio@sha256:bfa661bc333439608b9b8c84e97db9c9129345c03f200de971f75ab80f97f01b",
  )
    .withCommand(["server", "/data"])
    .withUser("0")
    .withEnvironment({
      MINIO_ROOT_USER: STORAGE_CREDENTIALS.accessKeyId,
      MINIO_ROOT_PASSWORD: STORAGE_CREDENTIALS.secretAccessKey,
    })
    .withExposedPorts(9000)
    .withWaitStrategy(Wait.forHttp("/minio/health/ready", 9000))
    .start();
  const endpoint = `http://${container.getHost()}:${container.getMappedPort(9000)}`;
  project.provide("storageEndpoint", endpoint);
  return () => container.stop();
}
