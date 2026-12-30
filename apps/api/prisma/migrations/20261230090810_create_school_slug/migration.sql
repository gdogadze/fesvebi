-- CreateTable
CREATE TABLE "school_slug" (
    "slug" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_slug_pkey" PRIMARY KEY ("slug")
);

-- CreateIndex
CREATE INDEX "school_slug_schoolId_idx" ON "school_slug"("schoolId");

-- AddForeignKey
ALTER TABLE "school_slug" ADD CONSTRAINT "school_slug_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "school"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
