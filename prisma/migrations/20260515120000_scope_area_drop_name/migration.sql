-- Backfill description from name when description is empty, then drop name and unique constraint.

ALTER TABLE "ProjectScopeArea" ADD COLUMN IF NOT EXISTS "description_new" TEXT;

UPDATE "ProjectScopeArea"
SET "description_new" = COALESCE(NULLIF(btrim("description"), ''), "name");

ALTER TABLE "ProjectScopeArea" DROP COLUMN "description";

ALTER TABLE "ProjectScopeArea" RENAME COLUMN "description_new" TO "description";

ALTER TABLE "ProjectScopeArea" ALTER COLUMN "description" SET NOT NULL;

DROP INDEX IF EXISTS "ProjectScopeArea_projectId_kind_name_key";

ALTER TABLE "ProjectScopeArea" DROP COLUMN "name";
