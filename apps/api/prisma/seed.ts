import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

// Stable IDs keep the seed repeatable. C-01 (#28) adds the full list.
const municipalities = [{ id: "tbilisi", nameKa: "თბილისი" }];

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    for (const { id, nameKa } of municipalities) {
      await prisma.municipality.upsert({
        where: { id },
        create: { id, nameKa },
        update: { nameKa },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
