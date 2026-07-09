import { z } from 'zod';
import {
  ProjectScopeKind,
  RequirementPriority,
  RequirementRelationType,
  RequirementRisk,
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
import { assistantChatPromptMaxLength } from '#/lib/assistant/constants';
import { businessRequirementEditorSchema, requirementEditorSchema } from '#/server/schemas/project.schema';

const maxPromptLength = 10_000;
const maxSummaryLength = 2_000;

const requiredText = (label: string, max: number = maxPromptLength) =>
  z.string().trim().min(1, `${label} es requerido`).max(max, `${label} no puede exceder ${max} caracteres`);

const optionalText = (label: string, max: number = maxPromptLength) =>
  z.string().trim().max(max, `${label} no puede exceder ${max} caracteres`).nullable().optional().default(null);

const patchText = (label: string, max: number = maxPromptLength) =>
  z.string().trim().max(max, `${label} no puede exceder ${max} caracteres`).nullable().optional();

const nullableText = (label: string, max: number = maxPromptLength) =>
  z.string().trim().max(max, `${label} no puede exceder ${max} caracteres`).nullable();

const idSchema = (label: string) => z.cuid(`${label} inválido`);

const outputTextSchema = z.string();
const outputNullableTextSchema = z.string().nullable();
const outputIdSchema = z.string();
const outputNullableIdSchema = z.string().nullable();
const outputNullableTempIdSchema = z.string().nullable();

const tempIdSchema = z
  .string()
  .trim()
  .min(1, 'El ID temporal es requerido')
  .max(80, 'El ID temporal es demasiado largo')
  .regex(/^[a-zA-Z][a-zA-Z0-9:_-]*$/, 'El ID temporal contiene caracteres inválidos');

const clarificationQuestionIdSchema = z
  .string()
  .trim()
  .min(1, 'El ID de pregunta es requerido')
  .max(80, 'El ID de pregunta es demasiado largo')
  .regex(/^[a-zA-Z][a-zA-Z0-9:_-]*$/, 'El ID de pregunta contiene caracteres invalidos');

const overviewListSchema = z.enum([
  'objectives',
  'assumptions',
  'dependencies',
  'restrictions',
  'scopeIncluded',
  'scopeExcluded',
  'stakeholders',
]);

const overviewTextListSchema = z.enum(['objectives', 'assumptions', 'dependencies', 'restrictions']);
const overviewScopeListSchema = z.enum(['scopeIncluded', 'scopeExcluded']);

const requirementUpdateInputSchema = z.object({
  title: z.string().trim().max(240).nullable().optional(),
  description: requiredText('La descripcion del requerimiento').optional(),
  type: z.enum(requirementTypeLabelOptions).optional(),
  level: z.enum(requirementLevelLabelOptions).optional(),
  priority: z.enum(requirementPriorityLabelOptions).optional(),
  risk: z.enum(requirementRiskLabelOptions).optional(),
  difficulty: z.enum(requirementDifficultyLabelOptions).optional(),
  status: z.enum(requirementStatusLabelOptions).optional(),
  derivedFromBusinessRequirementId: idSchema('ID de requerimiento de negocio').nullable().optional(),
  derivedFromRequirementId: idSchema('ID de requerimiento origen').nullable().optional(),
  justification: z.string().trim().max(maxPromptLength).optional(),
});

const businessRequirementUpdateInputSchema = z
  .object({
    title: z.string().trim().max(240).nullable().optional(),
    description: requiredText('La descripcion del requerimiento de negocio').optional(),
    priority: z.nativeEnum(RequirementPriority).nullable().optional(),
    risk: z.nativeEnum(RequirementRisk).nullable().optional(),
    categoryId: idSchema('ID de categoria').nullable().optional(),
    sourceTypeId: idSchema('ID de fuente').nullable().optional(),
    state: z.nativeEnum(RequirementState).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'La actualizacion del requerimiento de negocio debe incluir al menos un campo.',
  });

export const assistantOperationSchema = z.union([
  z.object({
    type: z.literal('project.rename'),
    name: requiredText('El nombre del proyecto', 120),
  }),
  z.object({
    type: z.literal('overview.updateBasics'),
    description: requiredText('La descripción breve'),
    problemStatement: requiredText('El planteamiento del problema'),
    projectTypeId: requiredText('El tipo de proyecto', 191),
  }),
  z
    .object({
      type: z.literal('overview.list.create'),
      list: overviewListSchema,
      text: patchText('El texto'),
      name: patchText('El nombre', 500),
      description: patchText('La descripción'),
    })
    .superRefine((operation, context) => {
      if (overviewTextListSchema.safeParse(operation.list).success && !operation.text) {
        context.addIssue({ code: 'custom', path: ['text'], message: 'El texto es requerido para esta lista.' });
      }
      if (overviewScopeListSchema.safeParse(operation.list).success) {
        const desc =
          typeof operation.description === 'string' && operation.description.trim().length > 0
            ? operation.description.trim()
            : null;
        if (!desc) {
          context.addIssue({
            code: 'custom',
            path: ['description'],
            message: 'La descripción es requerida para alcance incluido o excluido.',
          });
        }
      }
      if (operation.list === 'stakeholders' && !operation.name) {
        context.addIssue({ code: 'custom', path: ['name'], message: 'El nombre es requerido para esta lista.' });
      }
    }),
  z
    .object({
      type: z.literal('overview.list.update'),
      list: overviewListSchema,
      itemId: idSchema('ID de elemento'),
      text: patchText('El texto'),
      name: patchText('El nombre', 500),
      description: patchText('La descripción'),
    })
    .superRefine((operation, context) => {
      if (overviewTextListSchema.safeParse(operation.list).success && !operation.text) {
        context.addIssue({ code: 'custom', path: ['text'], message: 'El texto es requerido para esta lista.' });
      }
      if (overviewScopeListSchema.safeParse(operation.list).success) {
        const desc =
          typeof operation.description === 'string' && operation.description.trim().length > 0
            ? operation.description.trim()
            : null;
        if (!desc) {
          context.addIssue({
            code: 'custom',
            path: ['description'],
            message: 'La descripción es requerida para alcance incluido o excluido.',
          });
        }
      }
      if (operation.list === 'stakeholders' && !operation.name) {
        context.addIssue({ code: 'custom', path: ['name'], message: 'El nombre es requerido para esta lista.' });
      }
    }),
  z.object({
    type: z.literal('overview.list.delete'),
    list: overviewListSchema,
    itemId: idSchema('ID de elemento'),
  }),
  z.object({
    type: z.literal('module.create'),
    tempId: tempIdSchema.optional(),
    parentId: idSchema('ID de módulo padre').nullable().optional().default(null),
    parentTempId: tempIdSchema.nullable().optional().default(null),
    name: requiredText('El nombre del módulo', 160),
    description: optionalText('La descripción del módulo'),
  }),
  z
    .object({
      type: z.literal('module.update'),
      moduleId: idSchema('ID de módulo'),
      parentId: idSchema('ID de módulo padre').nullable().optional(),
      parentTempId: tempIdSchema.nullable().optional(),
      name: requiredText('El nombre del módulo', 160).optional(),
      description: patchText('La descripción del módulo'),
    })
    .superRefine((operation, context) => {
      const movesModule = operation.parentId !== undefined || Boolean(operation.parentTempId);
      if (!operation.name && operation.description === undefined && !movesModule) {
        context.addIssue({
          code: 'custom',
          message: 'La actualizacion del modulo debe incluir al menos un campo o un destino.',
        });
      }
    }),
  z.object({
    type: z.literal('module.delete'),
    moduleId: idSchema('ID de módulo'),
  }),
  z.object({
    type: z.literal('requirement.create'),
    tempId: tempIdSchema.optional(),
    moduleId: idSchema('ID de submódulo').nullable().optional().default(null),
    moduleTempId: tempIdSchema.nullable().optional().default(null),
    input: requirementEditorSchema,
    acceptanceCriteria: z.array(requiredText('El criterio de aceptación')).max(12).optional().default([]),
  }),
  z
    .object({
      type: z.literal('requirement.update'),
      requirementId: idSchema('ID de requerimiento'),
      moduleId: idSchema('ID de submódulo').nullable().optional(),
      moduleTempId: tempIdSchema.nullable().optional(),
      input: requirementUpdateInputSchema,
    })
    .superRefine((operation, context) => {
      const movesRequirement = Boolean(operation.moduleId || operation.moduleTempId);
      if (Object.keys(operation.input).length === 0 && !movesRequirement) {
        context.addIssue({
          code: 'custom',
          path: ['input'],
          message: 'La actualizacion del requerimiento debe incluir al menos un campo o un submodulo destino.',
        });
      }
    }),
  z.object({
    type: z.literal('requirement.delete'),
    requirementId: idSchema('ID de requerimiento'),
  }),
  z
    .object({
      type: z.literal('requirementRelation.create'),
      sourceRequirementId: idSchema('ID de requerimiento origen').nullable().optional().default(null),
      sourceRequirementTempId: tempIdSchema.nullable().optional().default(null),
      targetRequirementId: idSchema('ID de requerimiento destino').nullable().optional().default(null),
      targetRequirementTempId: tempIdSchema.nullable().optional().default(null),
      relationType: z.nativeEnum(RequirementRelationType),
    })
    .superRefine((operation, context) => {
      if (!operation.sourceRequirementId && !operation.sourceRequirementTempId) {
        context.addIssue({
          code: 'custom',
          path: ['sourceRequirementId'],
          message: 'La relacion requiere un requerimiento origen.',
        });
      }
      if (!operation.targetRequirementId && !operation.targetRequirementTempId) {
        context.addIssue({
          code: 'custom',
          path: ['targetRequirementId'],
          message: 'La relacion requiere un requerimiento destino.',
        });
      }
    }),
  z.object({
    type: z.literal('requirementRelation.delete'),
    relationId: idSchema('ID de relacion'),
  }),
  z.object({
    type: z.literal('acceptanceCriterion.create'),
    requirementId: idSchema('ID de requerimiento'),
    text: requiredText('El criterio de aceptación'),
  }),
  z.object({
    type: z.literal('acceptanceCriterion.update'),
    requirementId: idSchema('ID de requerimiento'),
    criterionId: idSchema('ID de criterio'),
    text: requiredText('El criterio de aceptación'),
  }),
  z.object({
    type: z.literal('businessRequirement.create'),
    tempId: tempIdSchema.optional(),
    input: businessRequirementEditorSchema,
  }),
  z.object({
    type: z.literal('businessRequirement.update'),
    businessRequirementId: idSchema('ID de requerimiento de negocio'),
    input: businessRequirementUpdateInputSchema,
  }),
  z.object({
    type: z.literal('businessRequirement.delete'),
    businessRequirementId: idSchema('ID de requerimiento de negocio'),
  }),
  z
    .object({
      type: z.literal('quality.reevaluate'),
      target: z.enum(['requirement', 'businessRequirement', 'projectRequirementSet']),
      requirementId: idSchema('ID de requerimiento').nullable().optional(),
      businessRequirementId: idSchema('ID de requerimiento de negocio').nullable().optional(),
    })
    .superRefine((operation, context) => {
      if (operation.target === 'requirement' && !operation.requirementId) {
        context.addIssue({
          code: 'custom',
          path: ['requirementId'],
          message: 'requirementId es requerido cuando target es requirement.',
        });
      }
      if (operation.target === 'businessRequirement' && !operation.businessRequirementId) {
        context.addIssue({
          code: 'custom',
          path: ['businessRequirementId'],
          message: 'businessRequirementId es requerido cuando target es businessRequirement.',
        });
      }
    }),
  z.object({
    type: z.literal('glossary.create'),
    term: requiredText('El término', 160),
    definition: requiredText('La definición'),
  }),
  z.object({
    type: z.literal('glossary.update'),
    glossaryTermId: idSchema('ID de glosario'),
    term: requiredText('El término', 160).optional(),
    definition: requiredText('La definición').optional(),
  }),
  z.object({
    type: z.literal('glossary.delete'),
    glossaryTermId: idSchema('ID de glosario'),
  }),
  z.object({
    type: z.literal('role.create'),
    name: requiredText('El nombre del rol', 120),
    objective: requiredText('El objetivo del rol'),
  }),
  z.object({
    type: z.literal('role.update'),
    roleId: idSchema('ID de rol'),
    name: requiredText('El nombre del rol', 120).optional(),
    objective: requiredText('El objetivo del rol').optional(),
  }),
  z.object({
    type: z.literal('role.delete'),
    roleId: idSchema('ID de rol'),
  }),
]);

export const assistantGeneratedChangeSchema = z.object({
  title: requiredText('El título del cambio', 200),
  summary: requiredText('El resumen del cambio', maxSummaryLength),
  operation: assistantOperationSchema,
});

export const assistantClarificationOptionSchema = z.object({
  id: clarificationQuestionIdSchema,
  label: requiredText('La opcion', 240),
});

export const assistantClarificationQuestionSchema = z
  .object({
    id: clarificationQuestionIdSchema,
    label: requiredText('La pregunta', 500),
    helpText: nullableText('La ayuda', 500).optional().default(null),
    kind: z.enum(['text', 'singleChoice', 'multiChoice']),
    required: z.boolean(),
    options: z.array(assistantClarificationOptionSchema).max(8).default([]),
  })
  .superRefine((question, context) => {
    if (question.kind !== 'text' && question.options.length < 2) {
      context.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Las preguntas con opciones requieren al menos dos opciones.',
      });
    }

    if (question.kind === 'text' && question.options.length > 0) {
      context.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Las preguntas de texto no deben incluir opciones.',
      });
    }

    const optionIds = new Set<string>();
    question.options.forEach((option, index) => {
      if (optionIds.has(option.id)) {
        context.addIssue({
          code: 'custom',
          path: ['options', index, 'id'],
          message: 'Los IDs de opcion deben ser unicos.',
        });
      }
      optionIds.add(option.id);
    });
  });

export const assistantClarificationRequestContentSchema = z
  .object({
    title: requiredText('El titulo de la aclaracion', 200),
    summary: requiredText('El resumen de la aclaracion', maxSummaryLength),
    questions: z.array(assistantClarificationQuestionSchema).min(1).max(5),
  })
  .superRefine((clarification, context) => {
    const questionIds = new Set<string>();
    clarification.questions.forEach((question, index) => {
      if (questionIds.has(question.id)) {
        context.addIssue({
          code: 'custom',
          path: ['questions', index, 'id'],
          message: 'Los IDs de pregunta deben ser unicos.',
        });
      }
      questionIds.add(question.id);
    });
  });

export const assistantAgentResponseSchema = z
  .object({
    message: requiredText('El mensaje del asistente', 5_000),
    proposal: z
      .object({
        title: requiredText('El título de la propuesta', 200),
        summary: requiredText('El resumen de la propuesta', maxSummaryLength),
        changes: z.array(assistantGeneratedChangeSchema).max(120).default([]),
      })
      .nullable()
      .default(null),
    clarification: assistantClarificationRequestContentSchema.nullable().default(null),
  })
  .superRefine((response, context) => {
    if (response.proposal && response.clarification) {
      context.addIssue({
        code: 'custom',
        path: ['clarification'],
        message: 'Una respuesta del asistente no puede incluir propuesta y aclaracion al mismo tiempo.',
      });
    }
  });

const assistantOutputRequirementInputSchema = z.object({
  title: outputNullableTextSchema,
  description: outputTextSchema,
  type: z.enum(requirementTypeLabelOptions),
  level: z.enum(requirementLevelLabelOptions),
  priority: z.enum(requirementPriorityLabelOptions),
  risk: z.enum(requirementRiskLabelOptions),
  difficulty: z.enum(requirementDifficultyLabelOptions),
  status: z.enum(requirementStatusLabelOptions),
  derivedFromBusinessRequirementId: outputNullableIdSchema,
  derivedFromRequirementId: outputNullableIdSchema,
  justification: outputTextSchema,
});

const assistantOutputRequirementPatchSchema = z.object({
  title: outputNullableTextSchema,
  description: outputNullableTextSchema,
  type: z.enum(requirementTypeLabelOptions).nullable(),
  level: z.enum(requirementLevelLabelOptions).nullable(),
  priority: z.enum(requirementPriorityLabelOptions).nullable(),
  risk: z.enum(requirementRiskLabelOptions).nullable(),
  difficulty: z.enum(requirementDifficultyLabelOptions).nullable(),
  status: z.enum(requirementStatusLabelOptions).nullable(),
  derivedFromBusinessRequirementId: outputNullableIdSchema,
  derivedFromRequirementId: outputNullableIdSchema,
  justification: outputNullableTextSchema,
});

const assistantOutputBusinessRequirementInputSchema = z.object({
  title: outputNullableTextSchema,
  description: outputTextSchema,
  priority: z.nativeEnum(RequirementPriority).nullable(),
  risk: z.nativeEnum(RequirementRisk).nullable(),
  categoryId: outputNullableIdSchema,
  sourceTypeId: outputNullableIdSchema,
  state: z.nativeEnum(RequirementState),
});

const assistantOutputBusinessRequirementPatchSchema = z.object({
  title: outputNullableTextSchema,
  description: outputNullableTextSchema,
  priority: z.nativeEnum(RequirementPriority).nullable(),
  risk: z.nativeEnum(RequirementRisk).nullable(),
  categoryId: outputNullableIdSchema,
  sourceTypeId: outputNullableIdSchema,
  state: z.nativeEnum(RequirementState).nullable(),
});

const assistantOutputOperationSchema = z.union([
  z.object({
    type: z.literal('project.rename'),
    name: outputTextSchema,
  }),
  z.object({
    type: z.literal('overview.updateBasics'),
    description: outputTextSchema,
    problemStatement: outputTextSchema,
    projectTypeId: outputIdSchema,
  }),
  z
    .object({
      type: z.literal('overview.list.create'),
      list: overviewListSchema,
      text: outputNullableTextSchema,
      name: outputNullableTextSchema,
      description: outputNullableTextSchema,
    })
    .superRefine((operation, context) => {
      if (overviewTextListSchema.safeParse(operation.list).success && !operation.text?.trim()) {
        context.addIssue({ code: 'custom', path: ['text'], message: 'El texto es requerido para esta lista.' });
      }
      if (overviewScopeListSchema.safeParse(operation.list).success && !operation.description?.trim()) {
        context.addIssue({
          code: 'custom',
          path: ['description'],
          message: 'La descripción es requerida para alcance incluido o excluido.',
        });
      }
      if (operation.list === 'stakeholders' && !operation.name?.trim()) {
        context.addIssue({ code: 'custom', path: ['name'], message: 'El nombre es requerido para esta lista.' });
      }
    }),
  z
    .object({
      type: z.literal('overview.list.update'),
      list: overviewListSchema,
      itemId: outputIdSchema,
      text: outputNullableTextSchema,
      name: outputNullableTextSchema,
      description: outputNullableTextSchema,
    })
    .superRefine((operation, context) => {
      if (overviewTextListSchema.safeParse(operation.list).success && !operation.text?.trim()) {
        context.addIssue({ code: 'custom', path: ['text'], message: 'El texto es requerido para esta lista.' });
      }
      if (overviewScopeListSchema.safeParse(operation.list).success && !operation.description?.trim()) {
        context.addIssue({
          code: 'custom',
          path: ['description'],
          message: 'La descripción es requerida para alcance incluido o excluido.',
        });
      }
      if (operation.list === 'stakeholders' && !operation.name?.trim()) {
        context.addIssue({ code: 'custom', path: ['name'], message: 'El nombre es requerido para esta lista.' });
      }
    }),
  z.object({
    type: z.literal('overview.list.delete'),
    list: overviewListSchema,
    itemId: outputIdSchema,
  }),
  z.object({
    type: z.literal('module.create'),
    tempId: outputNullableTempIdSchema,
    parentId: outputNullableIdSchema,
    parentTempId: outputNullableTempIdSchema,
    name: outputTextSchema,
    description: outputNullableTextSchema,
  }),
  z.object({
    type: z.literal('module.update'),
    moduleId: outputIdSchema,
    parentId: outputNullableIdSchema,
    parentTempId: outputNullableTempIdSchema,
    name: outputNullableTextSchema,
    description: outputNullableTextSchema,
  }),
  z.object({
    type: z.literal('module.delete'),
    moduleId: outputIdSchema,
  }),
  z.object({
    type: z.literal('requirement.create'),
    tempId: outputNullableTempIdSchema,
    moduleId: outputNullableIdSchema,
    moduleTempId: outputNullableTempIdSchema,
    input: assistantOutputRequirementInputSchema,
    acceptanceCriteria: z.array(outputTextSchema),
  }),
  z.object({
    type: z.literal('requirement.update'),
    requirementId: outputIdSchema,
    moduleId: outputNullableIdSchema,
    moduleTempId: outputNullableTempIdSchema,
    input: assistantOutputRequirementPatchSchema,
  }),
  z.object({
    type: z.literal('requirement.delete'),
    requirementId: outputIdSchema,
  }),
  z.object({
    type: z.literal('requirementRelation.create'),
    sourceRequirementId: outputNullableIdSchema,
    sourceRequirementTempId: outputNullableTempIdSchema,
    targetRequirementId: outputNullableIdSchema,
    targetRequirementTempId: outputNullableTempIdSchema,
    relationType: z.nativeEnum(RequirementRelationType),
  }),
  z.object({
    type: z.literal('requirementRelation.delete'),
    relationId: outputIdSchema,
  }),
  z.object({
    type: z.literal('acceptanceCriterion.create'),
    requirementId: outputIdSchema,
    text: outputTextSchema,
  }),
  z.object({
    type: z.literal('acceptanceCriterion.update'),
    requirementId: outputIdSchema,
    criterionId: outputIdSchema,
    text: outputTextSchema,
  }),
  z.object({
    type: z.literal('businessRequirement.create'),
    tempId: outputNullableTempIdSchema,
    input: assistantOutputBusinessRequirementInputSchema,
  }),
  z.object({
    type: z.literal('businessRequirement.update'),
    businessRequirementId: outputIdSchema,
    input: assistantOutputBusinessRequirementPatchSchema,
  }),
  z.object({
    type: z.literal('businessRequirement.delete'),
    businessRequirementId: outputIdSchema,
  }),
  z.object({
    type: z.literal('quality.reevaluate'),
    target: z.enum(['businessRequirement', 'projectRequirementSet']),
    businessRequirementId: outputNullableIdSchema,
  }),
  z.object({
    type: z.literal('glossary.create'),
    term: outputTextSchema,
    definition: outputTextSchema,
  }),
  z.object({
    type: z.literal('glossary.update'),
    glossaryTermId: outputIdSchema,
    term: outputNullableTextSchema,
    definition: outputNullableTextSchema,
  }),
  z.object({
    type: z.literal('glossary.delete'),
    glossaryTermId: outputIdSchema,
  }),
  z.object({
    type: z.literal('role.create'),
    name: outputTextSchema,
    objective: outputTextSchema,
  }),
  z.object({
    type: z.literal('role.update'),
    roleId: outputIdSchema,
    name: outputNullableTextSchema,
    objective: outputNullableTextSchema,
  }),
  z.object({
    type: z.literal('role.delete'),
    roleId: outputIdSchema,
  }),
]);

const assistantOutputClarificationQuestionSchema = z.object({
  id: outputTextSchema,
  label: outputTextSchema,
  helpText: outputNullableTextSchema,
  kind: z.enum(['text', 'singleChoice', 'multiChoice']),
  required: z.boolean(),
  options: z.array(
    z.object({
      id: outputTextSchema,
      label: outputTextSchema,
    }),
  ),
});

export const assistantAgentOutputSchema = z.object({
  message: outputTextSchema,
  proposal: z
    .object({
      title: outputTextSchema,
      summary: outputTextSchema,
      changes: z.array(
        z.object({
          title: outputTextSchema,
          summary: outputTextSchema,
          operation: assistantOutputOperationSchema,
        }),
      ),
    })
    .nullable(),
  clarification: z
    .object({
      title: outputTextSchema,
      summary: outputTextSchema,
      questions: z.array(assistantOutputClarificationQuestionSchema),
    })
    .nullable(),
});

export const assistantContextSchema = z.object({
  activeSection: z.enum(['overview', 'module', 'glossary', 'roles', 'businessRequirements']).optional(),
  selectedModuleId: z.cuid().nullable().optional(),
  focusedSubmoduleId: z.cuid().nullable().optional(),
  selectedRequirementId: z.cuid().nullable().optional(),
  selectedBusinessRequirementId: z.cuid().nullable().optional(),
  selectedGlossaryTermId: z.cuid().nullable().optional(),
  selectedRoleId: z.cuid().nullable().optional(),
});

export const getProjectAssistantStateSchema = z.object({
  projectId: idSchema('ID de proyecto'),
});

export const clearProjectAssistantThreadSchema = getProjectAssistantStateSchema;

export const sendProjectAssistantMessageSchema = getProjectAssistantStateSchema.extend({
  prompt: requiredText('La petición', assistantChatPromptMaxLength),
  context: assistantContextSchema.optional().default({}),
});

export const assistantClarificationAnswerSchema = z.object({
  questionId: clarificationQuestionIdSchema,
  text: nullableText('La respuesta', maxPromptLength),
  optionIds: z.array(clarificationQuestionIdSchema).max(8).default([]),
});

export const answerProjectAssistantClarificationSchema = getProjectAssistantStateSchema.extend({
  clarificationRequestId: idSchema('ID de aclaracion'),
  answers: z.array(assistantClarificationAnswerSchema).min(1, 'Responde al menos una pregunta').max(5),
  context: assistantContextSchema.optional().default({}),
});

export const dismissProjectAssistantClarificationSchema = getProjectAssistantStateSchema.extend({
  clarificationRequestId: idSchema('ID de aclaracion'),
});

export const assistantChangeSelectionSchema = getProjectAssistantStateSchema
  .extend({
    proposalId: idSchema('ID de propuesta'),
    changeIds: z.array(idSchema('ID de cambio')).min(1, 'Selecciona al menos un cambio').max(50),
  })
  .transform((data) => ({
    ...data,
    changeIds: [...new Set(data.changeIds)],
  }));

export const retryProjectAssistantMessageSchema = getProjectAssistantStateSchema.extend({
  messageId: idSchema('ID de mensaje'),
});

export type RetryProjectAssistantMessageInput = z.infer<typeof retryProjectAssistantMessageSchema>;

export type AssistantOperation = z.infer<typeof assistantOperationSchema>;
export type AssistantGeneratedChange = z.infer<typeof assistantGeneratedChangeSchema>;
export type AssistantClarificationQuestion = z.infer<typeof assistantClarificationQuestionSchema>;
export type AssistantClarificationRequestContent = z.infer<typeof assistantClarificationRequestContentSchema>;
export type AssistantClarificationAnswer = z.infer<typeof assistantClarificationAnswerSchema>;
export type AssistantAgentResponse = z.infer<typeof assistantAgentResponseSchema>;
export type AssistantAgentOutput = z.infer<typeof assistantAgentOutputSchema>;
export type AssistantContext = z.infer<typeof assistantContextSchema>;
export type GetProjectAssistantStateInput = z.infer<typeof getProjectAssistantStateSchema>;
export type ClearProjectAssistantThreadInput = z.infer<typeof clearProjectAssistantThreadSchema>;
export type SendProjectAssistantMessageInput = z.infer<typeof sendProjectAssistantMessageSchema>;
export type AnswerProjectAssistantClarificationInput = z.infer<typeof answerProjectAssistantClarificationSchema>;
export type DismissProjectAssistantClarificationInput = z.infer<typeof dismissProjectAssistantClarificationSchema>;
export type AssistantChangeSelectionInput = z.infer<typeof assistantChangeSelectionSchema>;

export function scopeKindForOverviewList(list: 'scopeIncluded' | 'scopeExcluded') {
  return list === 'scopeIncluded' ? ProjectScopeKind.INCLUDED : ProjectScopeKind.EXCLUDED;
}
