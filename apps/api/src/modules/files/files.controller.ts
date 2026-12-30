import { Body, Controller, Param, Post } from "@nestjs/common";
import { ZodResponse } from "nestjs-zod";
import {
  CurrentVisitor,
  OptionalSession,
  type Visitor,
} from "../../common/decorators/optional-session.decorator";
import { RequireTurnstileFromGuests } from "../../common/decorators/require-turnstile.decorator";
import {
  CompletedFileDto,
  CompleteFileDto,
  PresignedFileDto,
  PresignFileDto,
} from "./dto/files.dto";
import { FilesService } from "./files.service";

/** Guests can upload too, so the service checks who may upload what (`filePurposes`). */
@OptionalSession()
@Controller("files")
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post("presign")
  @RequireTurnstileFromGuests()
  @ZodResponse({ status: 201, type: PresignedFileDto })
  presign(@Body() body: PresignFileDto, @CurrentVisitor() visitor: Visitor) {
    return this.files.presign(body, visitor);
  }

  @Post(":id/complete")
  @ZodResponse({ status: 201, type: CompletedFileDto })
  complete(
    @Param("id") id: string,
    @Body() { uploadToken }: CompleteFileDto,
    @CurrentVisitor() visitor: Visitor,
  ) {
    return this.files.complete(id, uploadToken, visitor);
  }
}
