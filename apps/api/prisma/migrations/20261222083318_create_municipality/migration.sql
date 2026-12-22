-- CreateTable
CREATE TABLE "Municipality" (
    "id" TEXT NOT NULL,
    "nameKa" TEXT NOT NULL,

    CONSTRAINT "Municipality_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Municipality_nameKa_key" ON "Municipality"("nameKa");
