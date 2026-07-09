-- CreateEnum
CREATE TYPE "ProjectInitialDataStage" AS ENUM (
  'IDLE',
  'CHECKING_EXISTING_CONTENT',
  'READING_PDF',
  'BUILDING_CONTEXT',
  'GENERATING_INITIAL_DATA',
  'PERSISTING_INITIAL_DATA',
  'FINALIZING',
  'DONE',
  'FAILED',
  'SKIPPED'
);

-- AlterTable
ALTER TABLE "Project" ADD COLUMN "initialDataStage" "ProjectInitialDataStage";
ALTER TABLE "Project" ADD COLUMN "initialDataStageMessage" TEXT;
ALTER TABLE "Project" ADD COLUMN "initialDataProgress" INTEGER;
ALTER TABLE "Project" ADD COLUMN "initialDataStageUpdatedAt" TIMESTAMP(3);

UPDATE "Project"
SET
  "initialDataStage" = CASE "initialDataStatus"
    WHEN 'GENERATED' THEN 'DONE'::"ProjectInitialDataStage"
    WHEN 'FAILED' THEN 'FAILED'::"ProjectInitialDataStage"
    WHEN 'SKIPPED' THEN 'SKIPPED'::"ProjectInitialDataStage"
    WHEN 'GENERATING' THEN 'GENERATING_INITIAL_DATA'::"ProjectInitialDataStage"
    ELSE 'IDLE'::"ProjectInitialDataStage"
  END,
  "initialDataStageMessage" = CASE "initialDataStatus"
    WHEN 'GENERATED' THEN 'Base inicial lista.'
    WHEN 'FAILED' THEN 'No se pudo preparar la base inicial.'
    WHEN 'SKIPPED' THEN 'Generacion inicial omitida.'
    WHEN 'GENERATING' THEN 'Generando base inicial del proyecto...'
    ELSE NULL
  END,
  "initialDataProgress" = CASE "initialDataStatus"
    WHEN 'GENERATED' THEN 100
    WHEN 'SKIPPED' THEN 100
    WHEN 'FAILED' THEN 100
    WHEN 'GENERATING' THEN 55
    ELSE 0
  END,
  "initialDataStageUpdatedAt" = "updatedAt";

ALTER TABLE "Project" ALTER COLUMN "initialDataStage" SET NOT NULL;
ALTER TABLE "Project" ALTER COLUMN "initialDataStage" SET DEFAULT 'IDLE';
ALTER TABLE "Project" ALTER COLUMN "initialDataProgress" SET NOT NULL;
ALTER TABLE "Project" ALTER COLUMN "initialDataProgress" SET DEFAULT 0;
