-- Finds a school by a part of its name or by a misspelt one.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateIndex
CREATE INDEX "school_name_idx" ON "school" USING GIN ("name" gin_trgm_ops);
