ALTER TABLE "BusinessRequirement"
ADD COLUMN "priority" "RequirementPriority",
ADD COLUMN "risk" "RequirementRisk";

ALTER TABLE "BusinessRequirementQualityAnalysis"
ADD COLUMN "overallScore" INTEGER;

ALTER TABLE "BusinessRequirementQualityAttribute"
ADD COLUMN "score" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "ProjectRequirementSetQualityAnalysis"
ADD COLUMN "overallScore" INTEGER;

ALTER TABLE "ProjectRequirementSetQualityAttribute"
ADD COLUMN "score" INTEGER NOT NULL DEFAULT 1;

UPDATE "BusinessRequirementCategory"
SET "isActive" = FALSE
WHERE "code" IN (
  'OPERATIONS',
  'INTEGRATION',
  'REPORTING',
  'SECURITY',
  'COMPLIANCE',
  'UX'
);

INSERT INTO "BusinessRequirementCategory" ("id", "code", "name", "description", "isActive", "sortOrder")
VALUES
  (md5(random()::text || clock_timestamp()::text), 'BUSINESS_OBJECTIVE', 'Objetivo de negocio', 'Expresa una meta que el sistema debe ayudar a lograr.', TRUE, 1),
  (md5(random()::text || clock_timestamp()::text), 'PROBLEM_TO_SOLVE', 'Problema a resolver', 'Describe una carencia o dolor actual.', TRUE, 2),
  (md5(random()::text || clock_timestamp()::text), 'BUSINESS_RULE', 'Regla de negocio', 'Politica, condicion o norma que el sistema debe respetar.', TRUE, 3),
  (md5(random()::text || clock_timestamp()::text), 'BUSINESS_PROCESS', 'Proceso de negocio', 'Necesidad ligada a un flujo de trabajo o procedimiento.', TRUE, 4),
  (md5(random()::text || clock_timestamp()::text), 'INFORMATION_OR_REPORTING', 'Informacion o reporte', 'Necesidad de consultar, registrar o explotar informacion.', TRUE, 5),
  (md5(random()::text || clock_timestamp()::text), 'COMPLIANCE', 'Cumplimiento', 'Obligacion legal, normativa o institucional.', TRUE, 6),
  (md5(random()::text || clock_timestamp()::text), 'BUSINESS_CONSTRAINT', 'Restriccion de negocio', 'Limite de presupuesto, tiempo, operacion o recursos.', TRUE, 7),
  (md5(random()::text || clock_timestamp()::text), 'STAKEHOLDER_OR_USER', 'Stakeholder o usuario', 'Necesidad especifica de un actor relevante.', TRUE, 8),
  (md5(random()::text || clock_timestamp()::text), 'TRACEABILITY_OR_CONTROL', 'Trazabilidad o control', 'Necesidad de seguimiento, auditoria o visibilidad.', TRUE, 9),
  (md5(random()::text || clock_timestamp()::text), 'SERVICE_QUALITY', 'Calidad de servicio', 'Expectativa de rapidez, confiabilidad o disponibilidad desde negocio.', TRUE, 10)
ON CONFLICT ("code") DO UPDATE
SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description",
  "isActive" = EXCLUDED."isActive",
  "sortOrder" = EXCLUDED."sortOrder";
