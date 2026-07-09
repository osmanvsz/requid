import { z } from 'zod';
import {
  BusinessRequirementQualityAttributeName,
  ProjectScopeKind,
  QualityAnalysisStatus,
  RequirementQualityAttributeName,
  RequirementPriority,
  RequirementRisk,
  RequirementRelationType,
  RequirementSetQualityAttributeName,
  RequirementSetQualityScopeType,
  RequirementState,
} from '#/generated/prisma/client';
import {
  requirementDifficultyLabelOptions,
  requirementLevelLabelOptions,
  requirementPriorityLabelOptions,
  requirementRiskLabelOptions,
  requirementStatusLabelOptions,
  requirementTypeLabelOptions,
} from '#/lib/requirements';

const maxTextLength = 10_000;
const maxFileBytes = 15 * 1024 * 1024; // 15 MiB

const requiredTextField = (label: string, max: number = maxTextLength) =>
  z.string().trim().min(1, `${label} es requerido`).max(max, `${label} no puede exceder ${max} caracteres`);

const optionalTextField = (label: string, max: number = maxTextLength) =>
  z.string().trim().max(max, `${label} no puede exceder ${max} caracteres`).optional().default('');

const catalogIdField = (label: string) => z.string().trim().min(1, `${label} inválido`).max(191, `${label} inválido`);

function addDuplicateIssue(context: z.RefinementCtx, path: (string | number)[], message: string) {
  context.addIssue({
    code: 'custom',
    path,
    message,
  });
}

export const getProjectsSchema = z.object({
  limit: z.number().min(1).max(100).optional().default(10),
});

export type GetProjectsInput = z.infer<typeof getProjectsSchema>;

export const deleteProjectSchema = z.object({
  projectId: z.cuid('ID de proyecto inválido'),
});

export type DeleteProjectInput = z.infer<typeof deleteProjectSchema>;

export const renameProjectSchema = z.object({
  projectId: z.cuid('ID de proyecto inválido'),
  name: z.string().trim().min(1, 'El nombre es requerido').max(100, 'El nombre es demasiado largo'),
});

export type RenameProjectInput = z.infer<typeof renameProjectSchema>;

export const getProjectSchema = z.object({
  projectId: z.cuid('ID de proyecto inválido'),
});

export type GetProjectInput = z.infer<typeof getProjectSchema>;

export const projectScopedSchema = z.object({
  projectId: z.cuid('ID de proyecto inválido'),
});

export type ProjectScopedInput = z.infer<typeof projectScopedSchema>;

export const glossaryTermRecordSchema = z.object({
  id: z.cuid('ID de glosario inválido'),
  term: requiredTextField('El término', 160),
  definition: requiredTextField('La definición'),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type GlossaryTermRecord = z.infer<typeof glossaryTermRecordSchema>;

export const projectRoleRecordSchema = z.object({
  id: z.cuid('ID de rol inválido'),
  name: requiredTextField('El nombre del rol', 120),
  objective: requiredTextField('La descripción del rol'),
  sortOrder: z.number().int().min(1),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type ProjectRoleRecord = z.infer<typeof projectRoleRecordSchema>;

export const getProjectGlossarySchema = projectScopedSchema;
export type GetProjectGlossaryInput = z.infer<typeof getProjectGlossarySchema>;

export const createGlossaryTermSchema = projectScopedSchema.extend({
  term: requiredTextField('El término', 160),
  definition: requiredTextField('La definición'),
});

export type CreateGlossaryTermInput = z.infer<typeof createGlossaryTermSchema>;

export const updateGlossaryTermSchema = projectScopedSchema.extend({
  glossaryTermId: z.cuid('ID de glosario inválido'),
  term: requiredTextField('El término', 160),
  definition: requiredTextField('La definición'),
});

export type UpdateGlossaryTermInput = z.infer<typeof updateGlossaryTermSchema>;

export const deleteGlossaryTermSchema = projectScopedSchema.extend({
  glossaryTermId: z.cuid('ID de glosario inválido'),
});

export type DeleteGlossaryTermInput = z.infer<typeof deleteGlossaryTermSchema>;

export const getProjectRolesSchema = projectScopedSchema;
export type GetProjectRolesInput = z.infer<typeof getProjectRolesSchema>;

export const createProjectRoleSchema = projectScopedSchema.extend({
  name: requiredTextField('El nombre del rol', 120),
  objective: requiredTextField('La descripción del rol'),
});

export type CreateProjectRoleInput = z.infer<typeof createProjectRoleSchema>;

export const updateProjectRoleSchema = projectScopedSchema.extend({
  roleId: z.cuid('ID de rol inválido'),
  name: requiredTextField('El nombre del rol', 120),
  objective: requiredTextField('La descripción del rol'),
});

export type UpdateProjectRoleInput = z.infer<typeof updateProjectRoleSchema>;

export const deleteProjectRoleSchema = projectScopedSchema.extend({
  roleId: z.cuid('ID de rol inválido'),
});

export type DeleteProjectRoleInput = z.infer<typeof deleteProjectRoleSchema>;

export const projectModuleRecordSchema = z.object({
  id: z.cuid('ID de mÃ³dulo invÃ¡lido'),
  parentId: z.cuid('ID de mÃ³dulo padre invÃ¡lido').nullable(),
  name: requiredTextField('El nombre del mÃ³dulo', 160),
  description: z.string().trim().max(maxTextLength).nullable(),
  sortOrder: z.number().int().min(1),
  childIds: z.array(z.cuid('ID de submÃ³dulo invÃ¡lido')),
  requirementCount: z.number().int().min(0),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type ProjectModuleRecord = z.infer<typeof projectModuleRecordSchema>;

export const getProjectModulesWorkspaceSchema = projectScopedSchema;
export type GetProjectModulesWorkspaceInput = z.infer<typeof getProjectModulesWorkspaceSchema>;

export const requirementEditorSchema = z
  .object({
    title: z.string().trim().max(240).nullable().optional().default(null),
    description: requiredTextField('La descripción del requerimiento'),
    type: z.enum(requirementTypeLabelOptions).nullable().optional().default(null),
    level: z.enum(requirementLevelLabelOptions).optional().default('Software'),
    priority: z.enum(requirementPriorityLabelOptions).optional().default('Media'),
    risk: z.enum(requirementRiskLabelOptions).optional().default('Medio'),
    difficulty: z.enum(requirementDifficultyLabelOptions).optional().default('Media'),
    status: z.enum(requirementStatusLabelOptions).optional().default('Propuesto'),
    derivedFromBusinessRequirementId: z
      .cuid('ID de requerimiento de negocio inválido')
      .nullable()
      .optional()
      .default(null),
    derivedFromRequirementId: z.cuid('ID de requerimiento origen invalido').nullable().optional().default(null),
    justification: z.string().trim().max(maxTextLength).optional().default(''),
  })
  .superRefine((input, context) => {
    if (input.derivedFromBusinessRequirementId && input.derivedFromRequirementId) {
      context.addIssue({
        code: 'custom',
        path: ['derivedFromRequirementId'],
        message: 'Un requerimiento solo puede derivar de un requerimiento de negocio o de otro requerimiento.',
      });
    }
  });

export type RequirementEditorInput = z.infer<typeof requirementEditorSchema>;

export const createProjectRequirementSchema = projectScopedSchema.extend({
  moduleId: z.cuid('ID de módulo inválido'),
  input: requirementEditorSchema,
});

export type CreateProjectRequirementInput = z.infer<typeof createProjectRequirementSchema>;

export const updateProjectRequirementSchema = projectScopedSchema.extend({
  baseVersion: z.number().int().min(1).optional(),
  requirementId: z.cuid('ID de requerimiento inválido'),
  moduleId: z.cuid('ID de módulo inválido').optional(),
  input: requirementEditorSchema,
});

export type UpdateProjectRequirementInput = z.infer<typeof updateProjectRequirementSchema>;

export const getRequirementHistorySchema = projectScopedSchema.extend({
  requirementId: z.cuid('ID de requerimiento invÃ¡lido'),
});

export type GetRequirementHistoryInput = z.infer<typeof getRequirementHistorySchema>;

export const requirementHistoryFieldDiffSchema = z.object({
  key: z.string().trim().min(1),
  label: z.string().trim().min(1),
  before: z.any(),
  after: z.any(),
});

export type RequirementHistoryFieldDiffRecord = z.infer<typeof requirementHistoryFieldDiffSchema>;

const requirementHistoryJsonObjectSchema = z.record(z.string(), z.any());

export const requirementHistoryAcceptanceCriterionSnapshotSchema = z.object({
  code: z.string().trim().nullable(),
  text: z.string(),
});

export const requirementHistorySnapshotSchema = z.object({
  code: z.string().trim().nullable(),
  version: z.number().int().min(1).nullable(),
  title: z.string().trim().nullable(),
  description: z.string().trim().min(1),
  moduleId: z.string().trim().nullable(),
  type: z.string().trim().nullable(),
  level: z.string().trim().nullable(),
  priority: z.string().trim().nullable(),
  risk: z.string().trim().nullable(),
  difficulty: z.string().trim().nullable(),
  state: z.string().trim().nullable(),
  derivedFromBusinessRequirementId: z.string().trim().nullable(),
  derivedFromBusinessRequirementCode: z.string().trim().nullable().optional(),
  derivedFromBusinessRequirementTitle: z.string().trim().nullable().optional(),
  derivedFromRequirementId: z.string().trim().nullable(),
  derivedFromRequirementCode: z.string().trim().nullable().optional(),
  derivedFromRequirementTitle: z.string().trim().nullable().optional(),
  justification: z.string(),
  acceptanceCriteria: z.array(requirementHistoryAcceptanceCriterionSnapshotSchema),
});

export type RequirementHistorySnapshotRecord = z.infer<typeof requirementHistorySnapshotSchema>;

export const requirementHistoryRecordSchema = z.object({
  id: z.string().trim().min(1),
  source: z.enum(['MANUAL', 'SYSTEM', 'ASSISTANT']),
  operationType: z.string().trim().min(1),
  title: z.string().trim().min(1),
  summary: z.string().trim().min(1),
  actorName: z.string().trim().nullable(),
  createdAt: z.string().datetime(),
  before: requirementHistoryJsonObjectSchema.nullable(),
  after: requirementHistoryJsonObjectSchema.nullable(),
  changedFields: z.array(z.string().trim().min(1)),
  fieldDiffs: z.array(requirementHistoryFieldDiffSchema),
  snapshot: requirementHistorySnapshotSchema.nullable(),
});

export type RequirementHistoryRecord = z.infer<typeof requirementHistoryRecordSchema>;

export const deleteProjectRequirementSchema = projectScopedSchema.extend({
  requirementId: z.cuid('ID de requerimiento inválido'),
});

export type DeleteProjectRequirementInput = z.infer<typeof deleteProjectRequirementSchema>;

export const createRequirementRelationSchema = projectScopedSchema.extend({
  sourceRequirementId: z.cuid('ID de requerimiento origen invalido'),
  targetRequirementId: z.cuid('ID de requerimiento destino invalido'),
  type: z.nativeEnum(RequirementRelationType),
});

export type CreateRequirementRelationInput = z.infer<typeof createRequirementRelationSchema>;

export const deleteRequirementRelationSchema = projectScopedSchema.extend({
  relationId: z.cuid('ID de relacion invalido'),
});

export type DeleteRequirementRelationInput = z.infer<typeof deleteRequirementRelationSchema>;

export const dismissRequirementAiSuggestionSchema = projectScopedSchema.extend({
  requirementId: z.cuid('ID de requerimiento invalido'),
  suggestionId: z.cuid('ID de sugerencia invalido'),
});

export type DismissRequirementAiSuggestionInput = z.infer<typeof dismissRequirementAiSuggestionSchema>;

export const createRequirementAcceptanceCriterionSchema = projectScopedSchema.extend({
  requirementId: z.cuid('ID de requerimiento inválido'),
});

export type CreateRequirementAcceptanceCriterionInput = z.infer<typeof createRequirementAcceptanceCriterionSchema>;

export const updateRequirementAcceptanceCriterionSchema = projectScopedSchema.extend({
  requirementId: z.cuid('ID de requerimiento inválido'),
  criterionId: z.cuid('ID de criterio inválido'),
  text: z.string().trim().max(maxTextLength).optional().default(''),
});

export type UpdateRequirementAcceptanceCriterionInput = z.infer<typeof updateRequirementAcceptanceCriterionSchema>;

export const deleteRequirementAcceptanceCriterionSchema = projectScopedSchema.extend({
  requirementId: z.cuid('ID de requerimiento invÃ¡lido'),
  criterionId: z.cuid('ID de criterio invÃ¡lido'),
});

export type DeleteRequirementAcceptanceCriterionInput = z.infer<typeof deleteRequirementAcceptanceCriterionSchema>;

export const reevaluateRequirementQualitySchema = projectScopedSchema.extend({
  requirementId: z.cuid('ID de requerimiento invÃ¡lido'),
});

export type ReevaluateRequirementQualityInput = z.infer<typeof reevaluateRequirementQualitySchema>;

export const requirementCorrectionAcceptanceCriterionChangeSchema = z.object({
  action: z.enum(['create', 'update', 'delete']),
  criterionId: z.string().trim().max(120).nullable(),
  text: z.string().trim().max(maxTextLength).nullable(),
});

export const applyRequirementCorrectionSchema = projectScopedSchema.extend({
  requirementId: z.cuid('ID de requerimiento invÃ¡lido'),
  baseVersion: z.number().int().min(1).optional(),
  title: z.string().trim().max(240).nullable().optional().default(null),
  description: requiredTextField('La descripciÃ³n corregida del requerimiento'),
  justification: z.string().trim().max(maxTextLength).optional().default(''),
  acceptanceCriteriaChanges: z
    .array(requirementCorrectionAcceptanceCriterionChangeSchema)
    .max(20)
    .optional()
    .default([]),
});

export type ApplyRequirementCorrectionInput = z.infer<typeof applyRequirementCorrectionSchema>;

export const createProjectModuleSchema = projectScopedSchema.extend({
  name: requiredTextField('El nombre del mÃ³dulo', 160),
  description: optionalTextField('La descripciÃ³n del mÃ³dulo').nullable(),
  parentId: z.cuid('ID de mÃ³dulo padre invÃ¡lido').nullable().optional().default(null),
});

export type CreateProjectModuleInput = z.infer<typeof createProjectModuleSchema>;

export const updateProjectModuleSchema = projectScopedSchema.extend({
  moduleId: z.cuid('ID de mÃ³dulo invÃ¡lido'),
  parentId: z.cuid('ID de mÃ³dulo padre invÃ¡lido').nullable().optional(),
  name: requiredTextField('El nombre del mÃ³dulo', 160),
  description: optionalTextField('La descripciÃ³n del mÃ³dulo').nullable(),
});

export type UpdateProjectModuleInput = z.infer<typeof updateProjectModuleSchema>;

export const deleteProjectModuleSchema = projectScopedSchema.extend({
  moduleId: z.cuid('ID de mÃ³dulo invÃ¡lido'),
});

export type DeleteProjectModuleInput = z.infer<typeof deleteProjectModuleSchema>;

export const businessRequirementQualityAttributeRecordSchema = z.object({
  attribute: z.nativeEnum(BusinessRequirementQualityAttributeName),
  score: z.number().int().min(1).max(5),
  passed: z.boolean(),
  message: requiredTextField('El mensaje del atributo', 1_000),
  sortOrder: z.number().int().min(1),
});

export type BusinessRequirementQualityAttributeRecord = z.infer<typeof businessRequirementQualityAttributeRecordSchema>;

export const businessRequirementQualityRecordSchema = z.object({
  status: z.nativeEnum(QualityAnalysisStatus),
  overallScore: z.number().int().min(1).max(5).nullable(),
  isPassing: z.boolean().nullable(),
  summary: z.string().trim().max(maxTextLength).nullable(),
  updatedAt: z.date().nullable(),
  attributes: z.array(businessRequirementQualityAttributeRecordSchema),
});

export type BusinessRequirementQualityRecord = z.infer<typeof businessRequirementQualityRecordSchema>;

export const requirementQualityAttributeRecordSchema = z.object({
  attribute: z.nativeEnum(RequirementQualityAttributeName),
  score: z.number().int().min(1).max(5),
  passed: z.boolean(),
  message: requiredTextField('El mensaje del atributo', 1_000),
  reason: z.string().trim().max(1_000).nullable(),
  recommendation: z.string().trim().max(1_000).nullable(),
  sortOrder: z.number().int().min(1),
});

export type RequirementQualityAttributeRecord = z.infer<typeof requirementQualityAttributeRecordSchema>;

export const requirementQualityRecordSchema = z.object({
  status: z.nativeEnum(QualityAnalysisStatus),
  overallScore: z.number().int().min(1).max(5).nullable(),
  isPassing: z.boolean().nullable(),
  summary: z.string().trim().max(maxTextLength).nullable(),
  updatedAt: z.date().nullable(),
  isStale: z.boolean().default(false),
  attributes: z.array(requirementQualityAttributeRecordSchema),
});

export type RequirementQualityRecord = z.infer<typeof requirementQualityRecordSchema>;

export const projectRequirementSetQualityAttributeRecordSchema = z.object({
  attribute: z.nativeEnum(RequirementSetQualityAttributeName),
  score: z.number().int().min(1).max(5),
  passed: z.boolean(),
  message: requiredTextField('El mensaje del atributo del conjunto', 1_000),
  sortOrder: z.number().int().min(1),
});

export type ProjectRequirementSetQualityAttributeRecord = z.infer<
  typeof projectRequirementSetQualityAttributeRecordSchema
>;

export const projectRequirementSetQualityRecordSchema = z.object({
  id: z.cuid('ID de analisis de conjunto invalido'),
  scopeType: z.nativeEnum(RequirementSetQualityScopeType),
  scopeKey: z.string().trim().min(1),
  moduleId: z.cuid('ID de modulo invalido').nullable(),
  status: z.nativeEnum(QualityAnalysisStatus),
  overallScore: z.number().int().min(1).max(5).nullable(),
  isPassing: z.boolean().nullable(),
  summary: z.string().trim().max(maxTextLength).nullable(),
  updatedAt: z.date().nullable(),
  attributes: z.array(projectRequirementSetQualityAttributeRecordSchema),
});

export type ProjectRequirementSetQualityRecord = z.infer<typeof projectRequirementSetQualityRecordSchema>;

const requirementSetQualityScopeShape = {
  scopeType: z.nativeEnum(RequirementSetQualityScopeType).optional().default(RequirementSetQualityScopeType.PROJECT),
  moduleId: z.cuid('ID de modulo invalido').nullable().optional().default(null),
};

function validateRequirementSetQualityScope(
  scope: { scopeType: RequirementSetQualityScopeType; moduleId: string | null },
  context: z.RefinementCtx,
) {
  if (scope.scopeType === RequirementSetQualityScopeType.MODULE && !scope.moduleId) {
    context.addIssue({
      code: 'custom',
      path: ['moduleId'],
      message: 'El modulo es obligatorio para evaluar un subconjunto de modulo.',
    });
  }

  if (scope.scopeType !== RequirementSetQualityScopeType.MODULE && scope.moduleId) {
    context.addIssue({
      code: 'custom',
      path: ['moduleId'],
      message: 'El modulo solo aplica para evaluaciones de modulo.',
    });
  }
}

export const requirementSetQualityScopeInputSchema = z
  .object(requirementSetQualityScopeShape)
  .superRefine(validateRequirementSetQualityScope);

export type RequirementSetQualityScopeInput = z.infer<typeof requirementSetQualityScopeInputSchema>;

export const derivedRequirementSummaryRecordSchema = z.object({
  id: z.cuid('ID de requerimiento invÃ¡lido'),
  code: z.string().trim().nullable(),
  title: z.string().trim().nullable(),
  description: requiredTextField('La descripciÃ³n del requerimiento derivado'),
  moduleId: z.cuid('ID de mÃ³dulo invÃ¡lido').nullable(),
  moduleName: z.string().trim().nullable(),
});

export type DerivedRequirementSummaryRecord = z.infer<typeof derivedRequirementSummaryRecordSchema>;

export const businessRequirementCatalogOptionSchema = z.object({
  id: catalogIdField('ID de catálogo'),
  code: requiredTextField('El cÃ³digo del catÃ¡logo', 120),
  name: requiredTextField('El nombre del catÃ¡logo', 160),
  description: z.string().trim().max(maxTextLength).nullable(),
  sortOrder: z.number().int().min(0),
});

export type BusinessRequirementCatalogOption = z.infer<typeof businessRequirementCatalogOptionSchema>;

export const businessRequirementScopeAreaOptionSchema = z.object({
  id: z.cuid('ID de alcance invÃ¡lido'),
  description: requiredTextField('La descripción del alcance', maxTextLength),
  kind: z.enum(['INCLUDED', 'EXCLUDED']),
  sortOrder: z.number().int().min(0),
});

export type BusinessRequirementScopeAreaOption = z.infer<typeof businessRequirementScopeAreaOptionSchema>;

export const businessRequirementCatalogsSchema = z.object({
  categories: z.array(businessRequirementCatalogOptionSchema),
  sourceTypes: z.array(businessRequirementCatalogOptionSchema),
  scopeAreas: z.array(businessRequirementScopeAreaOptionSchema),
  states: z.array(
    z.object({
      value: z.nativeEnum(RequirementState),
      label: requiredTextField('La etiqueta del estado', 60),
    }),
  ),
});

export type BusinessRequirementCatalogs = z.infer<typeof businessRequirementCatalogsSchema>;

export const businessRequirementRecordSchema = z.object({
  id: z.cuid('ID de requerimiento de negocio invÃ¡lido'),
  code: requiredTextField('El cÃ³digo del requerimiento de negocio', 40),
  title: z.string().trim().max(240).nullable(),
  description: requiredTextField('La descripciÃ³n del requerimiento de negocio'),
  version: z.number().int().min(1),
  priority: z.nativeEnum(RequirementPriority).nullable(),
  risk: z.nativeEnum(RequirementRisk).nullable(),
  state: z.nativeEnum(RequirementState),
  categoryId: catalogIdField('ID de categoría').nullable(),
  categoryLabel: z.string().trim().max(160).nullable(),
  sourceTypeId: catalogIdField('ID de fuente').nullable(),
  sourceTypeLabel: z.string().trim().max(160).nullable(),
  scopeAreaIds: z.array(z.cuid('ID de alcance invÃ¡lido')),
  scopeLabels: z.array(z.string().trim().max(160)),
  derivedRequirementSummaries: z.array(derivedRequirementSummaryRecordSchema),
  qualityAnalysis: businessRequirementQualityRecordSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type BusinessRequirementRecord = z.infer<typeof businessRequirementRecordSchema>;

export const getProjectBusinessRequirementsWorkspaceSchema = projectScopedSchema;
export type GetProjectBusinessRequirementsWorkspaceInput = z.infer<
  typeof getProjectBusinessRequirementsWorkspaceSchema
>;

export const businessRequirementEditorSchema = z.object({
  title: z.string().trim().max(240).nullable().optional().default(null),
  description: requiredTextField('La descripciÃ³n del requerimiento de negocio'),
  priority: z.nativeEnum(RequirementPriority).nullable().optional().default(null),
  risk: z.nativeEnum(RequirementRisk).nullable().optional().default(null),
  categoryId: catalogIdField('ID de categoría').nullable().optional().default(null),
  sourceTypeId: catalogIdField('ID de fuente').nullable().optional().default(null),
  scopeAreaIds: z.array(z.cuid('ID de alcance invalido')).optional().default([]),
  state: z.nativeEnum(RequirementState).optional().default(RequirementState.PROPOSED),
});

export type BusinessRequirementEditorInput = z.infer<typeof businessRequirementEditorSchema>;

export const createBusinessRequirementSchema = projectScopedSchema.extend({
  input: businessRequirementEditorSchema,
});

export type CreateBusinessRequirementInput = z.infer<typeof createBusinessRequirementSchema>;

export const updateBusinessRequirementSchema = projectScopedSchema.extend({
  baseVersion: z.number().int().min(1).optional(),
  businessRequirementId: z.cuid('ID de requerimiento de negocio invÃ¡lido'),
  input: businessRequirementEditorSchema,
});

export type UpdateBusinessRequirementInput = z.infer<typeof updateBusinessRequirementSchema>;

export const deleteBusinessRequirementSchema = projectScopedSchema.extend({
  businessRequirementId: z.cuid('ID de requerimiento de negocio invÃ¡lido'),
});

export type DeleteBusinessRequirementInput = z.infer<typeof deleteBusinessRequirementSchema>;

export const reevaluateBusinessRequirementQualitySchema = projectScopedSchema.extend({
  businessRequirementId: z.cuid('ID de requerimiento de negocio invÃ¡lido'),
});

export type ReevaluateBusinessRequirementQualityInput = z.infer<typeof reevaluateBusinessRequirementQualitySchema>;

export const reevaluateProjectRequirementSetQualitySchema = projectScopedSchema
  .extend(requirementSetQualityScopeShape)
  .superRefine(validateRequirementSetQualityScope);
export type ReevaluateProjectRequirementSetQualityInput = z.infer<typeof reevaluateProjectRequirementSetQualitySchema>;

export const clarifyingOptionInputSchema = z.object({
  id: requiredTextField('El identificador de la opción', 120),
  label: requiredTextField('La etiqueta de la opción', 200),
});

export const clarifyingQuestionKindSchema = z.enum(['singleChoice', 'multiChoice']);

export const clarifyingQuestionInputSchema = z.object({
  id: requiredTextField('El identificador de la pregunta', 120),
  question: requiredTextField('La pregunta', 500),
  kind: clarifyingQuestionKindSchema.default('singleChoice'),
  options: z
    .array(clarifyingOptionInputSchema)
    .min(2, 'Cada pregunta debe tener al menos dos opciones')
    .max(6, 'Cada pregunta puede tener como máximo seis opciones'),
});

export const clarifyingQuestionsInputSchema = z
  .array(clarifyingQuestionInputSchema)
  .max(5, 'Se permiten como máximo cinco preguntas aclaratorias')
  .superRefine((questions, context) => {
    const questionIds = new Set<string>();

    questions.forEach((question, questionIndex) => {
      if (questionIds.has(question.id)) {
        addDuplicateIssue(context, [questionIndex, 'id'], 'No se permiten preguntas aclaratorias duplicadas.');
      }

      questionIds.add(question.id);

      const optionIds = new Set<string>();
      question.options.forEach((option, optionIndex) => {
        if (optionIds.has(option.id)) {
          addDuplicateIssue(
            context,
            [questionIndex, 'options', optionIndex, 'id'],
            'No se permiten opciones duplicadas dentro de una misma pregunta.',
          );
        }

        optionIds.add(option.id);
      });
    });
  });

const selectedClarifyingOptionIdSchema = z.string().trim().min(1).max(120);

export const projectRoleInputSchema = z.object({
  name: requiredTextField('El nombre del rol', 120),
  objective: requiredTextField('El objetivo del rol'),
});

export const stakeholderInputSchema = z.object({
  name: requiredTextField('El nombre del stakeholder', 120),
  description: optionalTextField('La descripción del stakeholder'),
});

export const clarifyingAnswerInputSchema = z
  .object({
    questionId: requiredTextField('El identificador de la pregunta', 120),
    selectedOptionIds: z
      .array(selectedClarifyingOptionIdSchema)
      .max(6, 'Se permiten como maximo seis opciones seleccionadas')
      .optional()
      .default([]),
    selectedOptionId: selectedClarifyingOptionIdSchema.nullable().optional(),
    freeText: z.string().trim().max(1_000, 'La respuesta libre es demasiado larga').default(''),
  })
  .transform((answer) => ({
    questionId: answer.questionId,
    selectedOptionIds:
      answer.selectedOptionIds.length > 0
        ? answer.selectedOptionIds
        : answer.selectedOptionId
          ? [answer.selectedOptionId]
          : [],
    freeText: answer.freeText,
  }));

export const importFileInputSchema = z.object({
  fileName: requiredTextField('El nombre del archivo', 255),
  contentType: z.literal('application/pdf', {
    message: 'Solo se permiten archivos PDF',
  }),
  base64Content: z
    .string()
    .trim()
    .min(1, 'El contenido del archivo es requerido')
    .refine((value) => Buffer.from(value, 'base64').byteLength <= maxFileBytes, {
      message: `Archivo demasiado grande (máx. ${maxFileBytes} bytes).`,
    }),
});

const requiredListItemSchema = (label: string) => requiredTextField(label);

export const projectCreationContextSchema = z.object({
  name: requiredTextField('El nombre del proyecto', 120),
  projectTypeId: requiredTextField('El tipo de proyecto', 120),
  languageId: requiredTextField('El idioma', 120),
  description: requiredTextField('La descripción breve'),
  problemStatement: requiredTextField('El planteamiento del problema'),
  objectives: z.array(requiredListItemSchema('El objetivo')).min(1, 'Agrega al menos un objetivo'),
  scopeIncluded: z
    .array(requiredListItemSchema('El alcance incluido'))
    .min(1, 'Agrega al menos un elemento al alcance incluido'),
  scopeExcluded: z.array(requiredListItemSchema('El alcance excluido')).default([]),
  assumptions: z.array(requiredListItemSchema('El supuesto')).default([]),
  dependencies: z.array(requiredListItemSchema('La dependencia')).default([]),
  restrictions: z.array(requiredListItemSchema('La restricción')).default([]),
  roles: z.array(projectRoleInputSchema).min(1, 'Agrega al menos un rol'),
  stakeholders: z.array(stakeholderInputSchema).default([]),
});

export const createProjectSchema = projectCreationContextSchema
  .extend({
    clarifyingQuestions: clarifyingQuestionsInputSchema.default([]),
    clarifyingAnswers: z.array(clarifyingAnswerInputSchema).default([]),
    importFile: importFileInputSchema.optional(),
  })
  .superRefine((input, context) => {
    const questionsById = new Map<
      string,
      { kind: z.infer<typeof clarifyingQuestionKindSchema>; options: Set<string> }
    >();

    input.clarifyingQuestions.forEach((question) => {
      questionsById.set(question.id, {
        kind: question.kind,
        options: new Set(question.options.map((option) => option.id)),
      });
    });

    input.clarifyingAnswers.forEach((answer, answerIndex) => {
      const question = questionsById.get(answer.questionId);

      if (!question) {
        context.addIssue({
          code: 'custom',
          path: ['clarifyingAnswers', answerIndex, 'questionId'],
          message: 'La respuesta hace referencia a una pregunta inexistente.',
        });
        return;
      }

      if (question.kind === 'singleChoice' && answer.selectedOptionIds.length > 1) {
        context.addIssue({
          code: 'custom',
          path: ['clarifyingAnswers', answerIndex, 'selectedOptionIds'],
          message: 'Esta pregunta admite una sola opcion seleccionada.',
        });
      }

      const selectedOptionIds = new Set<string>();

      answer.selectedOptionIds.forEach((selectedOptionId, selectedOptionIndex) => {
        if (selectedOptionIds.has(selectedOptionId)) {
          context.addIssue({
            code: 'custom',
            path: ['clarifyingAnswers', answerIndex, 'selectedOptionIds'],
            message: 'No se permiten opciones seleccionadas duplicadas.',
          });
        }

        selectedOptionIds.add(selectedOptionId);

        if (!question.options.has(selectedOptionId)) {
          context.addIssue({
            code: 'custom',
            path: ['clarifyingAnswers', answerIndex, 'selectedOptionIds', selectedOptionIndex],
            message: 'La opcion seleccionada no pertenece a la pregunta indicada.',
          });
        }
      });

      if (answer.freeText && answer.selectedOptionIds.length > 0) {
        context.addIssue({
          code: 'custom',
          path: ['clarifyingAnswers', answerIndex, 'selectedOptionIds'],
          message: 'La respuesta libre no puede combinarse con opciones seleccionadas.',
        });
      }
    });
  });

export type ClarifyingOptionInput = z.infer<typeof clarifyingOptionInputSchema>;
export type ClarifyingQuestionInput = z.infer<typeof clarifyingQuestionInputSchema>;
export type ProjectRoleInput = z.infer<typeof projectRoleInputSchema>;
export type StakeholderInput = z.infer<typeof stakeholderInputSchema>;
export type ClarifyingAnswerInput = z.infer<typeof clarifyingAnswerInputSchema>;
export type ImportFileInput = z.infer<typeof importFileInputSchema>;
export type ProjectCreationContextInput = z.infer<typeof projectCreationContextSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const getProjectOverviewSchema = projectScopedSchema;
export type GetProjectOverviewInput = z.infer<typeof getProjectOverviewSchema>;

export const getProjectClarifyingQuestionsSchema = projectScopedSchema;
export type GetProjectClarifyingQuestionsInput = z.infer<typeof getProjectClarifyingQuestionsSchema>;

export const completeProjectClarifyingQuestionsSchema = projectScopedSchema.extend({
  answers: z.array(clarifyingAnswerInputSchema).max(5, 'Se permiten como maximo cinco respuestas').default([]),
});
export type CompleteProjectClarifyingQuestionsInput = z.infer<typeof completeProjectClarifyingQuestionsSchema>;

export const updateProjectOverviewBasicsSchema = projectScopedSchema.extend({
  description: requiredTextField('La descripción breve'),
  problemStatement: requiredTextField('El planteamiento del problema'),
  projectTypeId: catalogIdField('El tipo de proyecto'),
});

export type UpdateProjectOverviewBasicsInput = z.infer<typeof updateProjectOverviewBasicsSchema>;

const overviewTextLineSchema = requiredTextField('El texto', maxTextLength);

export const createProjectObjectiveItemSchema = projectScopedSchema.extend({
  text: overviewTextLineSchema,
});

export type CreateProjectObjectiveItemInput = z.infer<typeof createProjectObjectiveItemSchema>;

export const updateProjectObjectiveItemSchema = projectScopedSchema.extend({
  itemId: z.cuid('ID inválido'),
  text: overviewTextLineSchema,
});

export type UpdateProjectObjectiveItemInput = z.infer<typeof updateProjectObjectiveItemSchema>;

export const deleteProjectObjectiveItemSchema = projectScopedSchema.extend({
  itemId: z.cuid('ID inválido'),
});

export type DeleteProjectObjectiveItemInput = z.infer<typeof deleteProjectObjectiveItemSchema>;

export const createProjectAssumptionItemSchema = projectScopedSchema.extend({
  text: overviewTextLineSchema,
});

export type CreateProjectAssumptionItemInput = z.infer<typeof createProjectAssumptionItemSchema>;

export const updateProjectAssumptionItemSchema = projectScopedSchema.extend({
  itemId: z.cuid('ID inválido'),
  text: overviewTextLineSchema,
});

export type UpdateProjectAssumptionItemInput = z.infer<typeof updateProjectAssumptionItemSchema>;

export const deleteProjectAssumptionItemSchema = projectScopedSchema.extend({
  itemId: z.cuid('ID inválido'),
});

export type DeleteProjectAssumptionItemInput = z.infer<typeof deleteProjectAssumptionItemSchema>;

export const createProjectDependencyItemSchema = projectScopedSchema.extend({
  text: overviewTextLineSchema,
});

export type CreateProjectDependencyItemInput = z.infer<typeof createProjectDependencyItemSchema>;

export const updateProjectDependencyItemSchema = projectScopedSchema.extend({
  itemId: z.cuid('ID inválido'),
  text: overviewTextLineSchema,
});

export type UpdateProjectDependencyItemInput = z.infer<typeof updateProjectDependencyItemSchema>;

export const deleteProjectDependencyItemSchema = projectScopedSchema.extend({
  itemId: z.cuid('ID inválido'),
});

export type DeleteProjectDependencyItemInput = z.infer<typeof deleteProjectDependencyItemSchema>;

export const createProjectRestrictionItemSchema = projectScopedSchema.extend({
  text: overviewTextLineSchema,
});

export type CreateProjectRestrictionItemInput = z.infer<typeof createProjectRestrictionItemSchema>;

export const updateProjectRestrictionItemSchema = projectScopedSchema.extend({
  itemId: z.cuid('ID inválido'),
  text: overviewTextLineSchema,
});

export type UpdateProjectRestrictionItemInput = z.infer<typeof updateProjectRestrictionItemSchema>;

export const deleteProjectRestrictionItemSchema = projectScopedSchema.extend({
  itemId: z.cuid('ID inválido'),
});

export type DeleteProjectRestrictionItemInput = z.infer<typeof deleteProjectRestrictionItemSchema>;

export const createProjectScopeAreaItemSchema = projectScopedSchema.extend({
  kind: z.nativeEnum(ProjectScopeKind),
  description: requiredTextField('La descripción', maxTextLength),
});

export type CreateProjectScopeAreaItemInput = z.infer<typeof createProjectScopeAreaItemSchema>;

export const updateProjectScopeAreaItemSchema = projectScopedSchema.extend({
  scopeAreaId: z.cuid('ID inválido'),
  description: requiredTextField('La descripción', maxTextLength),
});

export type UpdateProjectScopeAreaItemInput = z.infer<typeof updateProjectScopeAreaItemSchema>;

export const deleteProjectScopeAreaItemSchema = projectScopedSchema.extend({
  scopeAreaId: z.cuid('ID inválido'),
});

export type DeleteProjectScopeAreaItemInput = z.infer<typeof deleteProjectScopeAreaItemSchema>;

export const createProjectOverviewStakeholderSchema = projectScopedSchema.extend({
  name: requiredTextField('El nombre del stakeholder', 120),
  description: optionalTextField('La descripción del stakeholder'),
});

export type CreateProjectOverviewStakeholderInput = z.infer<typeof createProjectOverviewStakeholderSchema>;

export const updateProjectOverviewStakeholderSchema = projectScopedSchema.extend({
  stakeholderId: z.cuid('ID inválido'),
  name: requiredTextField('El nombre del stakeholder', 120),
  description: optionalTextField('La descripción del stakeholder'),
});

export type UpdateProjectOverviewStakeholderInput = z.infer<typeof updateProjectOverviewStakeholderSchema>;

export const deleteProjectOverviewStakeholderSchema = projectScopedSchema.extend({
  stakeholderId: z.cuid('ID inválido'),
});

export type DeleteProjectOverviewStakeholderInput = z.infer<typeof deleteProjectOverviewStakeholderSchema>;

export const projectOverviewApiRecordSchema = z.object({
  description: z.string(),
  problemStatement: z.string(),
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']),
  language: z.object({
    id: z.string(),
    name: z.string(),
    nativeName: z.string(),
  }),
  projectTypeId: z.string(),
  objectives: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      sortOrder: z.number().int(),
    }),
  ),
  assumptions: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      sortOrder: z.number().int(),
    }),
  ),
  dependencies: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      sortOrder: z.number().int(),
    }),
  ),
  restrictions: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      sortOrder: z.number().int(),
    }),
  ),
  scopeIncluded: z.array(
    z.object({
      id: z.string(),
      description: z.string(),
      sortOrder: z.number().int(),
    }),
  ),
  scopeExcluded: z.array(
    z.object({
      id: z.string(),
      description: z.string(),
      sortOrder: z.number().int(),
    }),
  ),
  stakeholders: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullable(),
    }),
  ),
  projectTypes: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
    }),
  ),
});

export type ProjectOverviewApiRecord = z.infer<typeof projectOverviewApiRecordSchema>;
