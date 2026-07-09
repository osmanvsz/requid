ALTER TABLE "ProjectClarifyingQuestion"
ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'singleChoice',
ADD COLUMN "selectedOptionExternalIds" JSONB;

UPDATE "ProjectClarifyingQuestion"
SET "selectedOptionExternalIds" = jsonb_build_array("selectedOptionExternalId")
WHERE "selectedOptionExternalId" IS NOT NULL;
