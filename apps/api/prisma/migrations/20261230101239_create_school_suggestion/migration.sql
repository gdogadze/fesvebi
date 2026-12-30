-- CreateTable
CREATE TABLE "school_suggestion" (
    "id" TEXT NOT NULL,
    "schoolName" TEXT NOT NULL,
    "municipalityId" TEXT,
    "message" TEXT,
    "suggesterEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_suggestion_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "school_suggestion" ADD CONSTRAINT "school_suggestion_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "Municipality"("id") ON DELETE SET NULL ON UPDATE CASCADE;

