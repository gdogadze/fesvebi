import type { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Inject, Injectable } from "@nestjs/common";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import type { FileBucket } from "../../generated/prisma/enums";

const UPLOAD_URL_SECONDS = 15 * 60;
const PRIVATE_URL_SECONDS = 5 * 60;

/** Where an object is. */
export interface StoredObject {
  bucket: FileBucket;
  key: string;
}

/** The only code that talks to the S3 storage: MinIO locally, Supabase Storage elsewhere. */
@Injectable()
export class StorageService {
  private readonly client: S3Client;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.client = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
      // Neither MinIO nor Supabase has a host name per bucket.
      forcePathStyle: true,
      // By default the SDK would sign a checksum of an empty body into the upload URL.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }

  /** A URL for one PUT request. The storage refuses another size or `Content-Type`. */
  signUpload(object: StoredObject, mimeType: string, size: number): Promise<string> {
    const command = new PutObjectCommand({
      ...this.address(object),
      ContentType: mimeType,
      ContentLength: size,
    });
    return getSignedUrl(this.client, command, {
      expiresIn: UPLOAD_URL_SECONDS,
      signableHeaders: new Set(["content-type", "content-length"]),
    });
  }

  signDownload(object: StoredObject): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand(this.address(object)), {
      expiresIn: PRIVATE_URL_SECONDS,
    });
  }

  publicUrl(key: string): string {
    return `${this.env.PUBLIC_FILES_BASE_URL}/${key}`;
  }

  /** The content, or why there is none. An object over `maxBytes` is not downloaded. */
  async read(object: StoredObject, maxBytes: number): Promise<Buffer | "MISSING" | "TOO_LARGE"> {
    try {
      const { Body, ContentLength } = await this.client.send(
        new GetObjectCommand(this.address(object)),
      );
      if (!Body || ContentLength === undefined) throw new Error("The storage sent no content");
      if (ContentLength > maxBytes) {
        (Body as Readable).destroy();
        return "TOO_LARGE";
      }
      return Buffer.from(await Body.transformToByteArray());
    } catch (error) {
      if (error instanceof NoSuchKey) return "MISSING";
      throw error;
    }
  }

  async write(object: StoredObject, content: Buffer, mimeType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ ...this.address(object), Body: content, ContentType: mimeType }),
    );
  }

  async delete(object: StoredObject): Promise<void> {
    await this.client.send(new DeleteObjectCommand(this.address(object)));
  }

  private address({ bucket, key }: StoredObject) {
    const { S3_BUCKET_PUBLIC, S3_BUCKET_PRIVATE } = this.env;
    return { Bucket: bucket === "PUBLIC" ? S3_BUCKET_PUBLIC : S3_BUCKET_PRIVATE, Key: key };
  }
}
