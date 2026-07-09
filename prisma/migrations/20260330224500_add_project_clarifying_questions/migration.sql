-- CreateTable
CREATE TABLE "ProjectClarifyingQuestion" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "externalQuestionId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "selectedOptionExternalId" TEXT,
    "freeTextAnswer" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectClarifyingQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectClarifyingQuestionOption" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "externalOptionId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectClarifyingQuestionOption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectClarifyingQuestion_projectId_sortOrder_idx" ON "ProjectClarifyingQuestion"("projectId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectClarifyingQuestion_projectId_externalQuestionId_key" ON "ProjectClarifyingQuestion"("projectId", "externalQuestionId");

-- CreateIndex
CREATE INDEX "ProjectClarifyingQuestionOption_questionId_sortOrder_idx" ON "ProjectClarifyingQuestionOption"("questionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectClarifyingQuestionOption_questionId_externalOptionId_key" ON "ProjectClarifyingQuestionOption"("questionId", "externalOptionId");

-- AddForeignKey
ALTER TABLE "ProjectClarifyingQuestion" ADD CONSTRAINT "ProjectClarifyingQuestion_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectClarifyingQuestionOption" ADD CONSTRAINT "ProjectClarifyingQuestionOption_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "ProjectClarifyingQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
