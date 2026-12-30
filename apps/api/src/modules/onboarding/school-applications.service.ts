import { AUTHORIZATION_LETTER_UNUSABLE } from "@fesvebi/shared/school-application";
import { Injectable, UnprocessableEntityException } from "@nestjs/common";
import { type DomainEvent, TransactionService } from "../../common/transaction.service";
import { Prisma } from "../../generated/prisma/client";
import { FilesService } from "../files/files.service";
import type { SchoolApplicationDto, SubmittedApplicationDto } from "./dto/school-application.dto";

interface ApplicationSubmitted extends DomainEvent {
  name: "application.submitted";
}

@Injectable()
export class SchoolApplicationsService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly files: FilesService,
  ) {}

  async submit(application: SchoolApplicationDto): Promise<SubmittedApplicationDto> {
    try {
      return await this.transactions.run(async (tx, emitAfterCommit) => {
        const { authorizationLetterFileId, municipalityId } = application;
        if (!(await this.files.isStored(tx, authorizationLetterFileId, "AUTHORIZATION_LETTER"))) {
          throw unacceptable(AUTHORIZATION_LETTER_UNUSABLE);
        }
        if (!(await tx.municipality.findUnique({ where: { id: municipalityId } }))) {
          throw unacceptable("MUNICIPALITY_NOT_FOUND");
        }
        const submitted = await tx.schoolApplication.create({
          data: application,
          select: { id: true, status: true },
        });
        emitAfterCommit<ApplicationSubmitted>({ name: "application.submitted" });
        return submitted;
      });
    } catch (error) {
      // The only unique column is the letter. The constraint also stops two requests at once.
      if (isUniqueViolation(error)) throw unacceptable(AUTHORIZATION_LETTER_UNUSABLE);
      throw error;
    }
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function unacceptable(code: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code });
}
