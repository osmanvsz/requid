CREATE TYPE "RequirementQualityAttributeName" AS ENUM (
  'NECESSARY',
  'APPROPRIATE',
  'UNAMBIGUOUS',
  'COMPLETE',
  'SINGULAR',
  'FEASIBLE',
  'VERIFIABLE',
  'CORRECT',
  'CONFORMING'
);

CREATE TABLE "RequirementQualityAnalysis" (
  "id" TEXT NOT NULL,
  "requirementId" TEXT NOT NULL,
  "status" "QualityAnalysisStatus" NOT NULL,
  "overallScore" INTEGER,
  "isPassing" BOOLEAN,
  "summary" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RequirementQualityAnalysis_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RequirementQualityAttribute" (
  "id" TEXT NOT NULL,
  "analysisId" TEXT NOT NULL,
  "attribute" "RequirementQualityAttributeName" NOT NULL,
  "score" INTEGER NOT NULL,
  "passed" BOOLEAN NOT NULL,
  "message" TEXT NOT NULL,
  "reason" TEXT,
  "recommendation" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RequirementQualityAttribute_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RequirementQualityAnalysis_requirementId_key"
  ON "RequirementQualityAnalysis"("requirementId");

CREATE INDEX "RequirementQualityAttribute_analysisId_sortOrder_idx"
  ON "RequirementQualityAttribute"("analysisId", "sortOrder");

CREATE UNIQUE INDEX "RequirementQualityAttribute_analysisId_attribute_key"
  ON "RequirementQualityAttribute"("analysisId", "attribute");

ALTER TABLE "RequirementQualityAnalysis"
  ADD CONSTRAINT "RequirementQualityAnalysis_requirementId_fkey"
  FOREIGN KEY ("requirementId")
  REFERENCES "Requirement"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "RequirementQualityAttribute"
  ADD CONSTRAINT "RequirementQualityAttribute_analysisId_fkey"
  FOREIGN KEY ("analysisId")
  REFERENCES "RequirementQualityAnalysis"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;
