import { z } from 'zod';
import {
  BusinessRequirementQualityAttributeName,
  ProjectInitialDataStage,
  ProjectInitialDataStatus,
  RequirementDifficulty,
  RequirementLevel,
  RequirementQualityAttributeName,
  RequirementPriority,
  RequirementRelationType,
  RequirementRisk,
  RequirementSetQualityAttributeName,
  RequirementType,
} from '#/generated/prisma/client';
import {
  businessRequirementEditorSchema,
  clarifyingQuestionInputSchema,
  clarifyingQuestionsInputSchema,
  importFileInputSchema,
  projectCreationContextSchema,
} from '#/server/schemas/project.schema';

const maxPromptLength = 10_000;

export const messageLlmSchema = z.object({
  prompt: z
    .string()
    .min(1, 'El mensaje es requerido')
    .max(maxPromptLength, `El mensaje no puede exceder ${maxPromptLength} caracteres`),
});

export type MessageLlmInput = z.infer<typeof messageLlmSchema>;

export const clarifyingQuestionSchema = clarifyingQuestionInputSchema;
export const clarifyingQuestionsSchema = clarifyingQuestionsInputSchema;

export const generateClarifyingQuestionsSchema = projectCreationContextSchema.extend({
  importFile: importFileInputSchema.optional(),
});

export const suggestBusinessRequirementCategoryInputSchema = z.object({
  projectId: z.cuid('ID de proyecto inválido'),
  title: z.string().trim().max(240).nullable().optional().default(null),
  description: z
    .string()
    .trim()
    .min(1, 'La descripción es requerida')
    .max(maxPromptLength, `La descripción no puede exceder ${maxPromptLength} caracteres`),
});

export const suggestBusinessRequirementCategoryResultSchema = z.object({
  categoryCode: z.string().trim().max(120).nullable(),
});

export type SuggestBusinessRequirementCategoryInput = z.infer<typeof suggestBusinessRequirementCategoryInputSchema>;
export type SuggestBusinessRequirementCategoryResult = z.infer<typeof suggestBusinessRequirementCategoryResultSchema>;

export const requirementShortTitleResultSchema = z.object({
  title: z.string().trim().min(4).max(80),
});

export type RequirementShortTitleResult = z.infer<typeof requirementShortTitleResultSchema>;

export const requirementTypeClassificationResultSchema = z.object({
  type: z.nativeEnum(RequirementType),
  confidence: z.number().min(0).max(1),
});

export type RequirementTypeClassificationResult = z.infer<typeof requirementTypeClassificationResultSchema>;

export const businessRequirementQualityAnalysisResultSchema = z.object({
  overallScore: z.number().int().min(1).max(5),
  isPassing: z.boolean(),
  summary: z.string().trim().min(1).max(2_000),
  attributes: z.array(
    z.object({
      attribute: z.nativeEnum(BusinessRequirementQualityAttributeName),
      score: z.number().int().min(1).max(5),
      passed: z.boolean(),
      message: z.string().trim().min(1).max(1_000),
    }),
  ),
});

export type BusinessRequirementQualityAnalysisResult = z.infer<typeof businessRequirementQualityAnalysisResultSchema>;

export const requirementQualityAnalysisResultSchema = z.object({
  overallScore: z.number().int().min(1).max(5),
  isPassing: z.boolean(),
  summary: z.string().trim().min(1).max(2_000),
  attributes: z.array(
    z.object({
      attribute: z.nativeEnum(RequirementQualityAttributeName),
      score: z.number().int().min(1).max(5),
      passed: z.boolean(),
      message: z.string().trim().min(1).max(1_000),
      reason: z.string().trim().max(1_000).nullable(),
      recommendation: z.string().trim().max(1_000).nullable(),
    }),
  ),
});

export type RequirementQualityAnalysisResult = z.infer<typeof requirementQualityAnalysisResultSchema>;

const requirementCorrectionAcceptanceCriterionChangeSchema = z.object({
  action: z.enum(['create', 'update', 'delete']),
  criterionId: z.string().trim().max(120).nullable(),
  text: z.string().trim().max(maxPromptLength).nullable(),
  reason: z.string().trim().max(1_000).nullable(),
});

export const requirementCorrectionSuggestionSchema = z.object({
  summary: z
    .string()
    .trim()
    .min(1)
    .max(2_000)
    .describe('Concise explanation of what was changed in the correction proposal.'),
  title: z.string().trim().max(240).nullable(),
  description: z.string().trim().min(1).max(maxPromptLength),
  justification: z
    .string()
    .trim()
    .max(maxPromptLength)
    .describe(
      'Corrected requirement justification. Explain why the requirement itself is needed, not why it was edited.',
    ),
  acceptanceCriteriaChanges: z.array(requirementCorrectionAcceptanceCriterionChangeSchema).max(20),
});

export type RequirementCorrectionSuggestion = z.infer<typeof requirementCorrectionSuggestionSchema>;

export const requirementSetQualityAnalysisResultSchema = z.object({
  overallScore: z.number().int().min(1).max(5),
  isPassing: z.boolean(),
  summary: z.string().trim().min(1).max(2_000),
  attributes: z.array(
    z.object({
      attribute: z.nativeEnum(RequirementSetQualityAttributeName),
      score: z.number().int().min(1).max(5),
      passed: z.boolean(),
      message: z.string().trim().min(1).max(1_000),
    }),
  ),
});

export type RequirementSetQualityAnalysisResult = z.infer<typeof requirementSetQualityAnalysisResultSchema>;

export const requirementStructureSuggestionsResultSchema = z.object({
  relationSuggestions: z
    .array(
      z.object({
        targetRequirementId: z.string().trim().min(1).max(120),
        direction: z.enum(['outgoing', 'incoming']),
        relationType: z.nativeEnum(RequirementRelationType),
        title: z.string().trim().min(1).max(160).nullable(),
        message: z.string().trim().min(1).max(700),
        rationale: z.string().trim().max(1_000).nullable(),
      }),
    )
    .max(3),
  groupingSuggestions: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(160).nullable(),
        message: z.string().trim().min(1).max(700),
        suggestedModuleName: z.string().trim().min(1).max(160).nullable(),
        suggestedSubmoduleName: z.string().trim().min(1).max(160).nullable(),
        rationale: z.string().trim().max(1_000).nullable(),
      }),
    )
    .max(2),
});

export type RequirementStructureSuggestionsResult = z.infer<typeof requirementStructureSuggestionsResultSchema>;

export const askBusinessRequirementsAssistantSchema = z.object({
  projectId: z.cuid('ID de proyecto inválido'),
  prompt: z
    .string()
    .trim()
    .min(1, 'La petición es requerida')
    .max(maxPromptLength, `La petición no puede exceder ${maxPromptLength} caracteres`),
  selectedBusinessRequirementId: z.cuid('ID de requerimiento inválido').nullable().optional().default(null),
});

export const businessRequirementsAssistantProposalSchema = z.object({
  id: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(2_000),
  action: z.enum(['create', 'update', 'delete']),
  businessRequirementId: z.cuid('ID de requerimiento inválido').nullable().optional().default(null),
  input: businessRequirementEditorSchema.partial().optional(),
});

export const businessRequirementsAssistantResponseSchema = z.object({
  message: z.string().trim().min(1).max(5_000),
  proposals: z.array(businessRequirementsAssistantProposalSchema).max(8),
});

const initialDataTempIdSchema = z
  .string()
  .trim()
  .min(3)
  .max(80)
  .regex(/^[a-z][a-z0-9_-]*$/, 'Use stable lowercase temp ids.');

const initialGlossaryTermSchema = z.object({
  term: z.string().trim().min(2).max(160),
  definition: z.string().trim().min(20).max(1_000),
});

const initialBusinessRequirementSchema = z.object({
  tempId: initialDataTempIdSchema,
  title: z.string().trim().min(4).max(240),
  description: z.string().trim().min(40).max(2_000),
  priority: z.nativeEnum(RequirementPriority),
  risk: z.nativeEnum(RequirementRisk),
  categoryCode: z.string().trim().min(1).max(120).nullable(),
  sourceTypeCode: z.string().trim().min(1).max(120).nullable(),
});

const initialSubmoduleSchema = z.object({
  tempId: initialDataTempIdSchema,
  name: z.string().trim().min(3).max(160),
  description: z.string().trim().min(20).max(1_000),
});

const initialModuleSchema = z.object({
  tempId: initialDataTempIdSchema,
  name: z.string().trim().min(3).max(160),
  description: z.string().trim().min(20).max(1_000),
  submodules: z.array(initialSubmoduleSchema).min(1).max(5),
});

const initialRequirementSchema = z.object({
  title: z.string().trim().min(4).max(240),
  description: z.string().trim().min(50).max(2_000),
  moduleTempId: initialDataTempIdSchema,
  type: z.nativeEnum(RequirementType),
  level: z.nativeEnum(RequirementLevel),
  priority: z.nativeEnum(RequirementPriority),
  risk: z.nativeEnum(RequirementRisk),
  difficulty: z.nativeEnum(RequirementDifficulty),
  derivedFromBusinessRequirementTempId: initialDataTempIdSchema.nullable(),
  justification: z.string().trim().min(20).max(1_000),
  acceptanceCriteria: z.array(z.string().trim().min(15).max(1_000)).min(2).max(4),
});

function addInitialDataDuplicateIssue(context: z.RefinementCtx, path: (string | number)[], label: string) {
  context.addIssue({
    code: 'custom',
    path,
    message: `${label} duplicado.`,
  });
}

export const initialProjectDataGenerationSchema = z
  .object({
    glossaryTerms: z.array(initialGlossaryTermSchema).min(8).max(30),
    businessRequirements: z.array(initialBusinessRequirementSchema).min(8).max(12),
    modules: z.array(initialModuleSchema).min(4).max(6),
    requirements: z.array(initialRequirementSchema).min(25).max(40),
  })
  .superRefine((input, context) => {
    const businessRequirementTempIds = new Set<string>();
    input.businessRequirements.forEach((requirement, index) => {
      if (businessRequirementTempIds.has(requirement.tempId)) {
        addInitialDataDuplicateIssue(context, ['businessRequirements', index, 'tempId'], 'Temp id de requerimiento');
      }
      businessRequirementTempIds.add(requirement.tempId);
    });

    const moduleTempIds = new Set<string>();
    const submoduleTempIds = new Set<string>();
    let submoduleCount = 0;

    input.modules.forEach((module, moduleIndex) => {
      if (moduleTempIds.has(module.tempId)) {
        addInitialDataDuplicateIssue(context, ['modules', moduleIndex, 'tempId'], 'Temp id de modulo');
      }
      moduleTempIds.add(module.tempId);

      module.submodules.forEach((submodule, submoduleIndex) => {
        submoduleCount += 1;
        if (moduleTempIds.has(submodule.tempId) || submoduleTempIds.has(submodule.tempId)) {
          addInitialDataDuplicateIssue(
            context,
            ['modules', moduleIndex, 'submodules', submoduleIndex, 'tempId'],
            'Temp id de submodulo',
          );
        }
        submoduleTempIds.add(submodule.tempId);
      });
    });

    if (submoduleCount < 8 || submoduleCount > 14) {
      context.addIssue({
        code: 'custom',
        path: ['modules'],
        message: 'La base inicial debe contener entre 8 y 14 submodulos.',
      });
    }

    input.requirements.forEach((requirement, index) => {
      if (!submoduleTempIds.has(requirement.moduleTempId)) {
        context.addIssue({
          code: 'custom',
          path: ['requirements', index, 'moduleTempId'],
          message: 'El requerimiento debe apuntar a un submodulo existente.',
        });
      }

      if (
        requirement.derivedFromBusinessRequirementTempId &&
        !businessRequirementTempIds.has(requirement.derivedFromBusinessRequirementTempId)
      ) {
        context.addIssue({
          code: 'custom',
          path: ['requirements', index, 'derivedFromBusinessRequirementTempId'],
          message: 'El requerimiento de negocio origen no existe en la respuesta.',
        });
      }
    });
  });

export const ensureProjectInitialDataResultSchema = z.object({
  status: z.nativeEnum(ProjectInitialDataStatus),
  generated: z.boolean(),
  warnings: z.array(z.string().trim().min(1)),
});

export const projectInitialDataStatusResultSchema = z.object({
  status: z.nativeEnum(ProjectInitialDataStatus),
  stage: z.nativeEnum(ProjectInitialDataStage),
  stageMessage: z.string().trim().nullable(),
  progress: z.number().int().min(0).max(100),
  error: z.string().trim().nullable(),
  warnings: z.array(z.string().trim().min(1)),
  startedAt: z.date().nullable(),
  generatedAt: z.date().nullable(),
  stageUpdatedAt: z.date().nullable(),
});

export type AskBusinessRequirementsAssistantInput = z.infer<typeof askBusinessRequirementsAssistantSchema>;
export type BusinessRequirementsAssistantProposal = z.infer<typeof businessRequirementsAssistantProposalSchema>;
export type BusinessRequirementsAssistantResponse = z.infer<typeof businessRequirementsAssistantResponseSchema>;
export type InitialProjectDataGeneration = z.infer<typeof initialProjectDataGenerationSchema>;
export type EnsureProjectInitialDataResult = z.infer<typeof ensureProjectInitialDataResultSchema>;
export type ProjectInitialDataStatusResult = z.infer<typeof projectInitialDataStatusResultSchema>;

export type ClarifyingQuestion = z.infer<typeof clarifyingQuestionSchema>;
export type GenerateClarifyingQuestionsInput = z.infer<typeof generateClarifyingQuestionsSchema>;
