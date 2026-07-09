-- CreateTable
CREATE TABLE "RequirementAiSuggestion" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "title" TEXT,
    "message" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RequirementAiSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RequirementAiSuggestion_projectId_requirementId_kind_fingerprint_key" ON "RequirementAiSuggestion"("projectId", "requirementId", "kind", "fingerprint");

-- CreateIndex
CREATE INDEX "RequirementAiSuggestion_projectId_requirementId_status_idx" ON "RequirementAiSuggestion"("projectId", "requirementId", "status");

-- CreateIndex
CREATE INDEX "RequirementAiSuggestion_requirementId_status_idx" ON "RequirementAiSuggestion"("requirementId", "status");

-- AddForeignKey
ALTER TABLE "RequirementAiSuggestion" ADD CONSTRAINT "RequirementAiSuggestion_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequirementAiSuggestion" ADD CONSTRAINT "RequirementAiSuggestion_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
