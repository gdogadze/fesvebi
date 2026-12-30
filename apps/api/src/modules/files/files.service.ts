import { randomUUID } from "node:crypto";
import { type FilePurpose, filePurposes } from "@fesvebi/shared/files";
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ENV } from "../../common/config/config.module";
import type { Env } from "../../common/config/env";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import type { Visitor } from "../../common/decorators/optional-session.decorator";
import { findActiveSchool, refuseSuspended } from "../../common/guards/active-school";
import { PrismaService } from "../../common/prisma.service";
import type { FileObject, Prisma } from "../../generated/prisma/client";
import { AuditService } from "../audit/audit.service";
import { cleanContent } from "./clean-content";
import type { CompletedFileDto, PresignedFileDto, PresignFileDto } from "./dto/files.dto";
import { type StoredObject, StorageService } from "./storage.service";
import { signUploadToken, type Upload, verifyUploadToken } from "./upload-token";

/**
 * The browser sends a file straight to the storage, under `incoming/`. It counts as stored only
 * after `complete` has checked it and moved it to its own place.
 */
@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async presign(
    { purpose, mimeType, size }: PresignFileDto,
    visitor: Visitor,
  ): Promise<PresignedFileDto> {
    const schoolId = await this.authorize(purpose, visitor);
    const { mimeTypes, maxBytes } = filePurposes[purpose];
    if (!mimeTypes.includes(mimeType)) throw unacceptable("FILE_TYPE_NOT_ALLOWED");
    if (size > maxBytes) throw unacceptable("FILE_TOO_LARGE");

    const id = randomUUID();
    const upload = { fileId: id, purpose, mimeType, schoolId, uploadedById: visitor.userId };
    return {
      id,
      uploadUrl: await this.storage.signUpload(incoming(id), mimeType, size),
      uploadToken: await signUploadToken(upload, this.env.BETTER_AUTH_SECRET),
    };
  }

  /** Can be repeated: the answer for a completed upload stays the same. */
  async complete(id: string, uploadToken: string, visitor: Visitor): Promise<CompletedFileDto> {
    const upload = await verifyUploadToken(uploadToken, this.env.BETTER_AUTH_SECRET);
    if (upload?.fileId !== id) throw new ForbiddenException({ code: "UPLOAD_TOKEN_INVALID" });
    const schoolId = await this.authorize(upload.purpose, visitor);
    if (schoolId !== upload.schoolId) throw new NotFoundException();

    const file = (await this.find(id)) ?? (await this.store(upload));
    return {
      id,
      publicUrl: file.bucket === "PUBLIC" ? this.storage.publicUrl(file.key) : null,
    };
  }

  /**
   * A link to a private file that works for 5 minutes. The caller has already checked that this
   * user may see this file, and gives the context of its `@Audited("file.view")` endpoint.
   */
  async getPrivateUrl(fileId: string, actor: AuditContext): Promise<string> {
    const file = await this.find(fileId);
    if (file?.bucket !== "PRIVATE") throw new NotFoundException();
    const url = await this.storage.signDownload(file);
    await this.audit.record(this.prisma, { ...actor, entityType: "file", entityId: fileId });
    return url;
  }

  /** The address of a file in the public bucket. It works for everyone. */
  async getPublicUrl(fileId: string): Promise<string> {
    const file = await this.find(fileId);
    if (file?.bucket !== "PUBLIC") throw new NotFoundException();
    return this.storage.publicUrl(file.key);
  }

  /** The addresses of the files in the public bucket, by file ID. Other files have no entry. */
  async getPublicUrls(fileIds: string[]): Promise<Map<string, string>> {
    const files = await this.prisma.fileObject.findMany({
      where: { id: { in: fileIds }, bucket: "PUBLIC" },
    });
    return new Map(files.map(({ id, key }) => [id, this.storage.publicUrl(key)]));
  }

  /**
   * Whether this is a completed upload for this purpose that belongs to this school, or to no
   * school when `schoolId` is `null`. A guest has no session to compare with the uploader, so the
   * random ID is the proof: only the uploader has received it.
   */
  async isStored(
    tx: Prisma.TransactionClient,
    fileId: string,
    purpose: FilePurpose,
    schoolId: string | null,
  ): Promise<boolean> {
    const file = await tx.fileObject.findUnique({ where: { id: fileId } });
    return file?.purpose === purpose && file.schoolId === schoolId;
  }

  /** Refuses who may not upload for this purpose. Returns the school that the file belongs to. */
  private async authorize(
    purpose: FilePurpose,
    { userId, activeOrganizationId }: Visitor,
  ): Promise<string | null> {
    const { uploader } = filePurposes[purpose];
    if (uploader === "ANYONE") return null;
    if (!userId) throw new UnauthorizedException();
    const active = await findActiveSchool(this.prisma, userId, activeOrganizationId, [uploader]);
    if (!active) throw new ForbiddenException();
    // A logo belongs to the profile, which a suspended school cannot change.
    refuseSuspended(active.school);
    return active.school.id;
  }

  private find(id: string): Promise<FileObject | null> {
    return this.prisma.fileObject.findUnique({ where: { id } });
  }

  /**
   * Writes the checked bytes instead of copying the object, because the upload URL still works:
   * the object could be replaced between the check and the copy.
   */
  private async store(upload: Upload): Promise<FileObject> {
    const content = await this.checkedContent(upload);
    const { bucket } = filePurposes[upload.purpose];
    const object = { bucket, key: `${upload.purpose.toLowerCase()}/${randomUUID()}` };
    await this.storage.write(object, content, upload.mimeType);
    const file = await this.register(upload, object, content.length);
    await this.discardIncoming(upload.fileId);
    return file;
  }

  private async checkedContent({ fileId, purpose, mimeType }: Upload): Promise<Buffer> {
    const received = await this.storage.read(incoming(fileId), filePurposes[purpose].maxBytes);
    if (received === "MISSING") throw new ConflictException({ code: "FILE_NOT_UPLOADED" });
    const content = received === "TOO_LARGE" ? null : await cleanContent(received, mimeType);
    if (content) return content;
    // Whatever it is, it can hold personal data, and nobody will ask for it again.
    await this.discardIncoming(fileId);
    throw unacceptable(received === "TOO_LARGE" ? "FILE_TOO_LARGE" : "FILE_CONTENT_INVALID");
  }

  private async register(
    { fileId, purpose, mimeType, schoolId, uploadedById }: Upload,
    object: StoredObject,
    sizeBytes: number,
  ): Promise<FileObject> {
    try {
      return await this.prisma.fileObject.create({
        data: { id: fileId, ...object, mimeType, sizeBytes, purpose, schoolId, uploadedById },
      });
    } catch (error) {
      await this.storage.delete(object);
      // The same upload may have been completed by a second request at the same time.
      const existing = await this.find(fileId);
      if (existing) return existing;
      throw error;
    }
  }

  /** The answer is already decided, so a failure here must not change it. */
  private async discardIncoming(id: string): Promise<void> {
    try {
      await this.storage.delete(incoming(id));
    } catch (error) {
      this.logger.error(error);
    }
  }
}

/** Unchecked uploads are private, whatever their purpose. */
function incoming(id: string): StoredObject {
  return { bucket: "PRIVATE", key: `incoming/${id}` };
}

function unacceptable(code: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code });
}
