import { redact } from "@fesvebi/shared/redact";
import { Injectable } from "@nestjs/common";
import type { AuditContext } from "../../common/decorators/audited.decorator";
import type { Prisma } from "../../generated/prisma/client";

type Scalar = string | number | bigint | boolean | Date | null | undefined;

/** Fields that hold a single value. A relation or a JSON column could carry unlisted data. */
export type ScalarField<Row> = {
  [Field in keyof Row]-?: Row[Field] extends Scalar ? Field : never;
}[keyof Row];

/** The state of a row before and after the action. Only `fields` of it are stored. */
export interface AuditChange<Row extends object> {
  /**
   * `redact` does not recognise names, phone numbers or personal numbers, so never list a field
   * that holds one, nor free text such as `schoolInternalRef`, a reason, or a post's title or body.
   */
  fields: readonly ScalarField<Row>[];
  before?: Row;
  after?: Row;
}

type NoChange = { [Key in keyof AuditChange<object>]?: never };

export type AuditEntry<Row extends object> = AuditContext & {
  entityType: string;
  entityId: string;
} & (AuditChange<Row> | NoChange);

/** The only writer of the audit log. */
@Injectable()
export class AuditService {
  /** `tx` is the transaction of the audited change, so that both are saved or neither is. */
  async record<Row extends object>(
    tx: Prisma.TransactionClient,
    { fields = [], before, after, ...entry }: AuditEntry<Row>,
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        ...entry,
        before: before && storedState(before, fields),
        after: after && storedState(after, fields),
      },
    });
  }
}

/**
 * The list of fields keeps personal data out, because a new column is not stored until someone
 * lists it. Redaction is the second barrier, for a listed field that turns out to hold an email,
 * an IBAN, a token or a public name.
 */
function storedState<Row extends object>(
  row: Row,
  fields: readonly ScalarField<Row>[],
): Prisma.InputJsonObject {
  const listed = Object.fromEntries(fields.map((field) => [field, row[field]]));
  const json = JSON.stringify(listed, (_key, value: unknown) =>
    typeof value === "bigint" ? value.toString() : value,
  );
  return redact(JSON.parse(json)) as Prisma.InputJsonObject;
}
