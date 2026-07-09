CREATE TYPE "QualityAnalysisStatus" AS ENUM ('READY', 'FAILED');

CREATE TYPE "BusinessRequirementQualityAttributeName" AS ENUM (
  'NECESSARY',
  'APPROPRIATE',
  'UNAMBIGUOUS',
  'COMPLETE',
  'SINGULAR',
  'FEASIBLE',
  'VALIDATABLE',
  'CORRECT',
  'CONFORMING'
);

CREATE TYPE "RequirementSetQualityAttributeName" AS ENUM (
  'COMPLETE',
  'CONSISTENT',
  'FEASIBLE',
  'COMPREHENSIBLE',
  'ABLE_TO_BE_VALIDATED'
);

CREATE TABLE "BusinessRequirementQualityAnalysis" (
  "id" TEXT NOT NULL,
  "businessRequirementId" TEXT NOT NULL,
  "status" "QualityAnalysisStatus" NOT NULL,
  "isPassing" BOOLEAN,
  "summary" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BusinessRequirementQualityAnalysis_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BusinessRequirementQualityAttribute" (
  "id" TEXT NOT NULL,
  "analysisId" TEXT NOT NULL,
  "attribute" "BusinessRequirementQualityAttributeName" NOT NULL,
  "passed" BOOLEAN NOT NULL,
  "message" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BusinessRequirementQualityAttribute_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProjectRequirementSetQualityAnalysis" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "status" "QualityAnalysisStatus" NOT NULL,
  "isPassing" BOOLEAN,
  "summary" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProjectRequirementSetQualityAnalysis_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProjectRequirementSetQualityAttribute" (
  "id" TEXT NOT NULL,
  "analysisId" TEXT NOT NULL,
  "attribute" "RequirementSetQualityAttributeName" NOT NULL,
  "passed" BOOLEAN NOT NULL,
  "message" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProjectRequirementSetQualityAttribute_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BusinessRequirementQualityAnalysis_businessRequirementId_key"
  ON "BusinessRequirementQualityAnalysis"("businessRequirementId");

CREATE INDEX "BusinessRequirementQualityAttribute_analysisId_sortOrder_idx"
  ON "BusinessRequirementQualityAttribute"("analysisId", "sortOrder");

CREATE UNIQUE INDEX "BusinessRequirementQualityAttribute_analysisId_attribute_key"
  ON "BusinessRequirementQualityAttribute"("analysisId", "attribute");

CREATE UNIQUE INDEX "ProjectRequirementSetQualityAnalysis_projectId_key"
  ON "ProjectRequirementSetQualityAnalysis"("projectId");

CREATE INDEX "ProjectRequirementSetQualityAttribute_analysisId_sortOrder_idx"
  ON "ProjectRequirementSetQualityAttribute"("analysisId", "sortOrder");

CREATE UNIQUE INDEX "ProjectRequirementSetQualityAttribute_analysisId_attribute_key"
  ON "ProjectRequirementSetQualityAttribute"("analysisId", "attribute");

ALTER TABLE "BusinessRequirementQualityAnalysis"
  ADD CONSTRAINT "BusinessRequirementQualityAnalysis_businessRequirementId_fkey"
  FOREIGN KEY ("businessRequirementId")
  REFERENCES "BusinessRequirement"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "BusinessRequirementQualityAttribute"
  ADD CONSTRAINT "BusinessRequirementQualityAttribute_analysisId_fkey"
  FOREIGN KEY ("analysisId")
  REFERENCES "BusinessRequirementQualityAnalysis"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "ProjectRequirementSetQualityAnalysis"
  ADD CONSTRAINT "ProjectRequirementSetQualityAnalysis_projectId_fkey"
  FOREIGN KEY ("projectId")
  REFERENCES "Project"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "ProjectRequirementSetQualityAttribute"
  ADD CONSTRAINT "ProjectRequirementSetQualityAttribute_analysisId_fkey"
  FOREIGN KEY ("analysisId")
  REFERENCES "ProjectRequirementSetQualityAnalysis"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;
