CREATE TYPE "RequirementHistorySource" AS ENUM ('MANUAL', 'SYSTEM');

CREATE TABLE "RequirementHistoryEvent" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "requirementId" TEXT NOT NULL,
  "userId" TEXT,
  "source" "RequirementHistorySource" NOT NULL,
  "operationType" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "beforeJson" JSONB,
  "afterJson" JSONB,
  "changedFields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RequirementHistoryEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RequirementHistoryEvent_projectId_requirementId_createdAt_idx"
  ON "RequirementHistoryEvent"("projectId", "requirementId", "createdAt");

CREATE INDEX "RequirementHistoryEvent_requirementId_createdAt_idx"
  ON "RequirementHistoryEvent"("requirementId", "createdAt");

CREATE INDEX "RequirementHistoryEvent_userId_createdAt_idx"
  ON "RequirementHistoryEvent"("userId", "createdAt");

ALTER TABLE "RequirementHistoryEvent"
  ADD CONSTRAINT "RequirementHistoryEvent_projectId_fkey"
  FOREIGN KEY ("projectId")
  REFERENCES "Project"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "RequirementHistoryEvent"
  ADD CONSTRAINT "RequirementHistoryEvent_requirementId_fkey"
  FOREIGN KEY ("requirementId")
  REFERENCES "Requirement"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "RequirementHistoryEvent"
  ADD CONSTRAINT "RequirementHistoryEvent_userId_fkey"
  FOREIGN KEY ("userId")
  REFERENCES "user"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;
