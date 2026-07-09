CREATE TYPE "AssistantMessageRole" AS ENUM ('USER', 'ASSISTANT');

CREATE TYPE "AssistantProposalStatus" AS ENUM (
  'PENDING',
  'PARTIALLY_APPLIED',
  'APPLIED',
  'REJECTED',
  'FAILED'
);

CREATE TYPE "AssistantProposalChangeStatus" AS ENUM (
  'PENDING',
  'APPLIED',
  'REJECTED',
  'FAILED',
  'SKIPPED'
);

CREATE TYPE "AssistantActionType" AS ENUM (
  'MESSAGE_CREATED',
  'PROPOSAL_CREATED',
  'CHANGE_APPLIED',
  'CHANGE_REJECTED',
  'CHANGE_FAILED'
);

CREATE TABLE "AssistantThread" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssistantThread_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssistantMessage" (
  "id" TEXT NOT NULL,
  "threadId" TEXT NOT NULL,
  "role" "AssistantMessageRole" NOT NULL,
  "content" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AssistantMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssistantProposal" (
  "id" TEXT NOT NULL,
  "threadId" TEXT NOT NULL,
  "assistantMessageId" TEXT,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "status" "AssistantProposalStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssistantProposal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssistantProposalChange" (
  "id" TEXT NOT NULL,
  "proposalId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "status" "AssistantProposalChangeStatus" NOT NULL DEFAULT 'PENDING',
  "operationType" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "operation" JSONB NOT NULL,
  "beforeJson" JSONB,
  "afterJson" JSONB,
  "dependsOnChangeIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "error" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssistantProposalChange_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssistantActionLog" (
  "id" TEXT NOT NULL,
  "threadId" TEXT NOT NULL,
  "proposalId" TEXT,
  "changeId" TEXT,
  "userId" TEXT NOT NULL,
  "action" "AssistantActionType" NOT NULL,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AssistantActionLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AssistantThread_projectId_userId_key"
  ON "AssistantThread"("projectId", "userId");

CREATE INDEX "AssistantThread_userId_updatedAt_idx"
  ON "AssistantThread"("userId", "updatedAt");

CREATE INDEX "AssistantMessage_threadId_createdAt_idx"
  ON "AssistantMessage"("threadId", "createdAt");

CREATE INDEX "AssistantProposal_threadId_status_createdAt_idx"
  ON "AssistantProposal"("threadId", "status", "createdAt");

CREATE INDEX "AssistantProposal_assistantMessageId_idx"
  ON "AssistantProposal"("assistantMessageId");

CREATE INDEX "AssistantProposalChange_proposalId_sequence_idx"
  ON "AssistantProposalChange"("proposalId", "sequence");

CREATE INDEX "AssistantProposalChange_status_idx"
  ON "AssistantProposalChange"("status");

CREATE INDEX "AssistantActionLog_threadId_createdAt_idx"
  ON "AssistantActionLog"("threadId", "createdAt");

CREATE INDEX "AssistantActionLog_proposalId_idx"
  ON "AssistantActionLog"("proposalId");

CREATE INDEX "AssistantActionLog_changeId_idx"
  ON "AssistantActionLog"("changeId");

CREATE INDEX "AssistantActionLog_userId_createdAt_idx"
  ON "AssistantActionLog"("userId", "createdAt");

ALTER TABLE "AssistantThread"
  ADD CONSTRAINT "AssistantThread_projectId_fkey"
  FOREIGN KEY ("projectId")
  REFERENCES "Project"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "AssistantThread"
  ADD CONSTRAINT "AssistantThread_userId_fkey"
  FOREIGN KEY ("userId")
  REFERENCES "user"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "AssistantMessage"
  ADD CONSTRAINT "AssistantMessage_threadId_fkey"
  FOREIGN KEY ("threadId")
  REFERENCES "AssistantThread"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "AssistantProposal"
  ADD CONSTRAINT "AssistantProposal_threadId_fkey"
  FOREIGN KEY ("threadId")
  REFERENCES "AssistantThread"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "AssistantProposal"
  ADD CONSTRAINT "AssistantProposal_assistantMessageId_fkey"
  FOREIGN KEY ("assistantMessageId")
  REFERENCES "AssistantMessage"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;

ALTER TABLE "AssistantProposalChange"
  ADD CONSTRAINT "AssistantProposalChange_proposalId_fkey"
  FOREIGN KEY ("proposalId")
  REFERENCES "AssistantProposal"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "AssistantActionLog"
  ADD CONSTRAINT "AssistantActionLog_threadId_fkey"
  FOREIGN KEY ("threadId")
  REFERENCES "AssistantThread"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "AssistantActionLog"
  ADD CONSTRAINT "AssistantActionLog_proposalId_fkey"
  FOREIGN KEY ("proposalId")
  REFERENCES "AssistantProposal"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;

ALTER TABLE "AssistantActionLog"
  ADD CONSTRAINT "AssistantActionLog_changeId_fkey"
  FOREIGN KEY ("changeId")
  REFERENCES "AssistantProposalChange"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;

ALTER TABLE "AssistantActionLog"
  ADD CONSTRAINT "AssistantActionLog_userId_fkey"
  FOREIGN KEY ("userId")
  REFERENCES "user"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;
