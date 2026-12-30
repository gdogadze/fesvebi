-- Better Auth lets a member accept another invitation to the same school. Two rows for one person
-- would keep the access after one of them is removed. No row can break this yet: until now a school
-- had only the invitation that its approval sent.

-- DropIndex
DROP INDEX "member_organizationId_idx";

-- CreateIndex
CREATE UNIQUE INDEX "member_organizationId_userId_key" ON "member"("organizationId", "userId");
