CREATE TYPE "RequirementSetQualityScopeType" AS ENUM ('PROJECT', 'BUSINESS_REQUIREMENTS', 'MODULE');

ALTER TABLE "ProjectRequirementSetQualityAnalysis"
  ADD COLUMN "scopeType" "RequirementSetQualityScopeType" NOT NULL DEFAULT 'PROJECT',
  ADD COLUMN "scopeKey" TEXT NOT NULL DEFAULT 'PROJECT',
  ADD COLUMN "moduleId" TEXT;

DROP INDEX "ProjectRequirementSetQualityAnalysis_projectId_key";

CREATE INDEX "ProjectRequirementSetQualityAnalysis_projectId_scopeType_idx"
  ON "ProjectRequirementSetQualityAnalysis"("projectId", "scopeType");

CREATE INDEX "ProjectRequirementSetQualityAnalysis_moduleId_idx"
  ON "ProjectRequirementSetQualityAnalysis"("moduleId");

CREATE UNIQUE INDEX "ProjectRequirementSetQualityAnalysis_projectId_scopeKey_key"
  ON "ProjectRequirementSetQualityAnalysis"("projectId", "scopeKey");

ALTER TABLE "ProjectRequirementSetQualityAnalysis"
  ADD CONSTRAINT "ProjectRequirementSetQualityAnalysis_moduleId_fkey"
  FOREIGN KEY ("moduleId")
  REFERENCES "ProjectModule"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;
