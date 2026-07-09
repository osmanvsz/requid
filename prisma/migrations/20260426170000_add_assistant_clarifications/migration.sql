CREATE TYPE "AssistantClarificationStatus" AS ENUM (
  'PENDING',
  'ANSWERED',
  'DISMISSED'
);

ALTER TYPE "AssistantActionType" ADD VALUE 'CLARIFICATION_CREATED';
ALTER TYPE "AssistantActionType" ADD VALUE 'CLARIFICATION_ANSWERED';
ALTER TYPE "AssistantActionType" ADD VALUE 'CLARIFICATION_DISMISSED';

CREATE TABLE "AssistantClarificationRequest" (
  "id" TEXT NOT NULL,
  "threadId" TEXT NOT NULL,
  "assistantMessageId" TEXT,
  "status" "AssistantClarificationStatus" NOT NULL DEFAULT 'PENDING',
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "questions" JSONB NOT NULL,
  "answers" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssistantClarificationRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AssistantClarificationRequest_threadId_status_createdAt_idx"
  ON "AssistantClarificationRequest"("threadId", "status", "createdAt");

CREATE INDEX "AssistantClarificationRequest_assistantMessageId_idx"
  ON "AssistantClarificationRequest"("assistantMessageId");

ALTER TABLE "AssistantClarificationRequest"
  ADD CONSTRAINT "AssistantClarificationRequest_threadId_fkey"
  FOREIGN KEY ("threadId")
  REFERENCES "AssistantThread"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "AssistantClarificationRequest"
  ADD CONSTRAINT "AssistantClarificationRequest_assistantMessageId_fkey"
  FOREIGN KEY ("assistantMessageId")
  REFERENCES "AssistantMessage"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;
