-- CreateEnum
CREATE TYPE "AssistantMessageStatus" AS ENUM ('PENDING_RESPONSE', 'COMPLETED', 'FAILED');

-- AlterTable
ALTER TABLE "AssistantMessage" ADD COLUMN "status" "AssistantMessageStatus" NOT NULL DEFAULT 'COMPLETED';
ALTER TABLE "AssistantMessage" ADD COLUMN "errorMessage" TEXT;
ALTER TABLE "AssistantMessage" ADD COLUMN "assistantContext" JSONB;

-- CreateIndex
CREATE INDEX "AssistantMessage_threadId_status_idx" ON "AssistantMessage"("threadId", "status");
