-- CreateEnum
CREATE TYPE "ProjectInitialDataStatus" AS ENUM ('PENDING', 'GENERATING', 'GENERATED', 'FAILED', 'SKIPPED');

-- AlterTable
ALTER TABLE "Project" ADD COLUMN "initialDataStatus" "ProjectInitialDataStatus";
ALTER TABLE "Project" ADD COLUMN "initialDataError" TEXT;
ALTER TABLE "Project" ADD COLUMN "initialDataStartedAt" TIMESTAMP(3);
ALTER TABLE "Project" ADD COLUMN "initialDataGeneratedAt" TIMESTAMP(3);

-- Existing projects may already contain user-authored data. Do not generate over them.
UPDATE "Project" SET "initialDataStatus" = 'SKIPPED';

ALTER TABLE "Project" ALTER COLUMN "initialDataStatus" SET NOT NULL;
ALTER TABLE "Project" ALTER COLUMN "initialDataStatus" SET DEFAULT 'PENDING';

-- CreateIndex
CREATE INDEX "Project_initialDataStatus_idx" ON "Project"("initialDataStatus");
