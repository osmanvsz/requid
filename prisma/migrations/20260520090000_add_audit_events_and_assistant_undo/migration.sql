ALTER TYPE "AssistantProposalStatus" ADD VALUE 'PARTIALLY_UNDONE';
ALTER TYPE "AssistantProposalStatus" ADD VALUE 'UNDONE';
ALTER TYPE "AssistantProposalChangeStatus" ADD VALUE 'UNDONE';
ALTER TYPE "AssistantActionType" ADD VALUE 'CHANGE_UNDONE';

CREATE TABLE "AuditEvent" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "userId" TEXT,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT,
  "operationType" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "beforeJson" JSONB,
  "afterJson" JSONB,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditEvent_projectId_createdAt_idx"
  ON "AuditEvent"("projectId", "createdAt");

CREATE INDEX "AuditEvent_projectId_entityType_entityId_createdAt_idx"
  ON "AuditEvent"("projectId", "entityType", "entityId", "createdAt");

CREATE INDEX "AuditEvent_userId_createdAt_idx"
  ON "AuditEvent"("userId", "createdAt");

ALTER TABLE "AuditEvent"
  ADD CONSTRAINT "AuditEvent_projectId_fkey"
  FOREIGN KEY ("projectId")
  REFERENCES "Project"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "AuditEvent"
  ADD CONSTRAINT "AuditEvent_userId_fkey"
  FOREIGN KEY ("userId")
  REFERENCES "user"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;
