ALTER TYPE "ProjectInitialDataStatus" ADD VALUE 'CLARIFYING';

ALTER TYPE "ProjectInitialDataStage" ADD VALUE 'GENERATING_CLARIFYING_QUESTIONS';
ALTER TYPE "ProjectInitialDataStage" ADD VALUE 'AWAITING_CLARIFICATION';
ALTER TYPE "ProjectInitialDataStage" ADD VALUE 'CLARIFICATION_COMPLETE';

ALTER TABLE "Project" ADD COLUMN "initialDataClarificationsCompletedAt" TIMESTAMP(3);

UPDATE "Project"
SET "initialDataClarificationsCompletedAt" = NOW()
WHERE EXISTS (
  SELECT 1
  FROM "ProjectClarifyingQuestion"
  WHERE "ProjectClarifyingQuestion"."projectId" = "Project"."id"
);
