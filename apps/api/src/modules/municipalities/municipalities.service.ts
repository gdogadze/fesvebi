import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma.service";
import type { Municipality } from "../../generated/prisma/client";

@Injectable()
export class MunicipalitiesService {
  constructor(private readonly prisma: PrismaService) {}

  list(): Promise<Municipality[]> {
    return this.prisma.municipality.findMany({ orderBy: { nameKa: "asc" } });
  }
}
