import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { seedMunicipalities } from "./municipalities";

/** Runs on every deploy, so it may only add reference data and must be safe to repeat. */
async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    await seedMunicipalities(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
