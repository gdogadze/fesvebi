import { AUTHORIZATION_LETTER_UNUSABLE } from "@fesvebi/shared/school-application";
import { Injectable, UnprocessableEntityException } from "@nestjs/common";
import { isUniqueViolation } from "../../common/errors/is-unique-violation";
import { type DomainEvent, TransactionService } from "../../common/transaction.service";
import { FilesService } from "../files/files.service";
import type { ApplicationStateDto, SchoolApplicationDto } from "./dto/school-application.dto";

interface ApplicationSubmitted extends DomainEvent {
  name: "application.submitted";
}

@Injectable()
export class SchoolApplicationsService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly files: FilesService,
  ) {}

  async submit(application: SchoolApplicationDto): Promise<ApplicationStateDto> {
    try {
      return await this.transactions.run(async (tx, emitAfterCommit) => {
        const { authorizationLetterFileId, municipalityId } = application;
        const isLetter = await this.files.isStored(
          tx,
          authorizationLetterFileId,
          "AUTHORIZATION_LETTER",
          null,
        );
        if (!isLetter) throw unacceptable(AUTHORIZATION_LETTER_UNUSABLE);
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

function unacceptable(code: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code });
}
