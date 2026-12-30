import { cacheTags } from "@fesvebi/shared/revalidation";
import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../prisma.service";
import { RevalidationService } from "./revalidation.service";

/**
 * Refreshes the page of a school at every address that it has or once had, and the pages of its
 * rounds, which show its name, its program, its organizations and whether it is suspended.
 */
@Injectable()
export class SchoolPagesListener {
  constructor(
    private readonly prisma: PrismaService,
    private readonly revalidation: RevalidationService,
  ) {}

  @OnEvent("school.updated")
  @OnEvent("program.updated")
  onUpdated({ schoolId }: { schoolId: string }): Promise<void> {
    return this.revalidate({ id: schoolId });
  }

  /** The address of a new school may be cached as a page that does not exist. */
  @OnEvent("application.approved")
  onApproved({ applicationId }: { applicationId: string }): Promise<void> {
    return this.revalidate({ applications: { some: { id: applicationId } } });
  }

  private async revalidate(school: Prisma.SchoolWhereInput): Promise<void> {
    const slugs = await this.prisma.schoolSlug.findMany({ where: { school } });
    const rounds = await this.prisma.round.findMany({ where: { program: { school } } });
    await this.revalidation.revalidate([
      ...slugs.map(({ slug }) => cacheTags.school(slug)),
      ...rounds.map(({ id }) => cacheTags.round(id)),
    ]);
  }
}
