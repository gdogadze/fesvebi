import { Module } from "@nestjs/common";
import { RevalidationService } from "./revalidation.service";
import { SchoolPagesListener } from "./school-pages.listener";

@Module({ providers: [RevalidationService, SchoolPagesListener] })
export class RevalidationModule {}
