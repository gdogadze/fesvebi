import { randomUUID } from "node:crypto";
import {
  CreateBucketCommand,
  ListObjectsV2Command,
  PutBucketPolicyCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { inject } from "vitest";
import type { Env } from "../src/common/config/env";
import { STORAGE_CREDENTIALS } from "./storage-credentials";

export interface TestBuckets {
  /** Overrides for `createTestApp()`. */
  env: Pick<Env, "S3_BUCKET_PUBLIC" | "S3_BUCKET_PRIVATE" | "PUBLIC_FILES_BASE_URL">;
  /** The keys of all objects in a bucket. */
  keys(bucket: string): Promise<string[]>;
}

/** Creates a public and a private bucket that no other test uses. */
export async function createBuckets(): Promise<TestBuckets> {
  const endpoint = inject("storageEndpoint");
  const client = new S3Client({
    endpoint,
    region: "us-east-1",
    credentials: STORAGE_CREDENTIALS,
    forcePathStyle: true,
  });
  const [publicBucket, privateBucket] = [`public-${randomUUID()}`, `private-${randomUUID()}`];
  await client.send(new CreateBucketCommand({ Bucket: publicBucket }));
  await client.send(new CreateBucketCommand({ Bucket: privateBucket }));
  await client.send(
    new PutBucketPolicyCommand({ Bucket: publicBucket, Policy: readableByEveryone(publicBucket) }),
  );
  return {
    env: {
      S3_BUCKET_PUBLIC: publicBucket,
      S3_BUCKET_PRIVATE: privateBucket,
      PUBLIC_FILES_BASE_URL: `${endpoint}/${publicBucket}`,
    },
    keys: async (bucket) => {
      const { Contents = [] } = await client.send(new ListObjectsV2Command({ Bucket: bucket }));
      return Contents.map(({ Key }) => Key ?? "");
    },
  };
}

function readableByEveryone(bucket: string): string {
  return JSON.stringify({
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Principal: { AWS: ["*"] },
        Action: ["s3:GetObject"],
        Resource: [`arn:aws:s3:::${bucket}/*`],
      },
    ],
  });
}
