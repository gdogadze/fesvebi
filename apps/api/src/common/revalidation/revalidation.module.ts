import { Module } from "@nestjs/common";
import { RevalidationService } from "./revalidation.service";
import { RoundPagesListener } from "./round-pages.listener";
import { SchoolPagesListener } from "./school-pages.listener";

@Module({ providers: [RevalidationService, RoundPagesListener, SchoolPagesListener] })
export class RevalidationModule {}
