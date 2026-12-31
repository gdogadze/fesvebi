import { cacheTags } from "@fesvebi/shared/revalidation";
import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { PrismaService } from "../prisma.service";
import { RevalidationService } from "./revalidation.service";

/** Refreshes the page of a round, and of its school at every address that it has or once had. */
@Injectable()
export class RoundPagesListener {
  constructor(
    private readonly prisma: PrismaService,
    private readonly revalidation: RevalidationService,
  ) {}

  /** Only the page of the round says that its terms are frozen. */
  @OnEvent("round.termsLocked")
  onTermsLocked({ roundId }: { roundId: string }): Promise<void> {
    return this.revalidation.revalidate([cacheTags.round(roundId)]);
  }

  /** Both pages show the status of the round and what it has collected. */
  @OnEvent("round.transitioned")
  @OnEvent("donation.confirmed")
  @OnEvent("ledger.corrected")
  async onRoundChanged({ roundId }: { roundId: string }): Promise<void> {
    const slugs = await this.prisma.schoolSlug.findMany({
      where: { school: { programs: { some: { rounds: { some: { id: roundId } } } } } },
    });
    await this.revalidation.revalidate([
      cacheTags.round(roundId),
      ...slugs.map(({ slug }) => cacheTags.school(slug)),
    ]);
  }
}
