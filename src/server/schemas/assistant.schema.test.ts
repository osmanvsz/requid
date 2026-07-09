import { describe, expect, it } from 'vitest';
import { RequirementPriority, RequirementRisk, RequirementState } from '#/generated/prisma/client';
import { assistantChatPromptMaxLength } from '#/lib/assistant/constants';

import {
  assistantAgentResponseSchema,
  assistantAgentOutputSchema,
  assistantClarificationAnswerSchema,
  assistantClarificationRequestContentSchema,
  assistantChangeSelectionSchema,
  assistantOperationSchema,
  sendProjectAssistantMessageSchema,
} from './assistant.schema';

const ids = {
  project: 'c123456789012345678901234',
  proposal: 'c123456789012345678901235',
  change: 'c123456789012345678901236',
  module: 'c123456789012345678901237',
  requirement: 'c123456789012345678901238',
  category: 'c123456789012345678901239',
};

const requirementInput = {
  title: 'Inicio de sesion',
  description: 'El sistema debera permitir que el usuario inicie sesion con credenciales validas.',
  type: 'Funcional',
  level: 'Software',
  priority: 'Alta',
  risk: 'Bajo',
  difficulty: 'Media',
  status: 'Propuesto',
  derivedFromBusinessRequirementId: null,
  derivedFromRequirementId: null,
  justification: 'Es el punto de entrada al sistema.',
};

describe('assistantOperationSchema', () => {
  it('accepts requirement creation with acceptance criteria', () => {
    const result = assistantOperationSchema.safeParse({
      type: 'requirement.create',
      tempId: 'req-login',
      moduleId: ids.module,
      input: requirementInput,
      acceptanceCriteria: ['Dado un usuario valido, cuando envie credenciales, entonces obtiene acceso.'],
    });

    expect(result.success).toBe(true);
  });

  it('requires the correct fields for overview list operations', () => {
    const textList = assistantOperationSchema.safeParse({
      type: 'overview.list.create',
      list: 'objectives',
      name: 'No debe bastar para objetivos',
    });
    const scopeWithoutDescription = assistantOperationSchema.safeParse({
      type: 'overview.list.create',
      list: 'scopeIncluded',
      name: 'No debe bastar para alcance',
    });

    expect(textList.success).toBe(false);
    expect(scopeWithoutDescription.success).toBe(false);
  });

  it('rejects empty update payloads and invalid enum values', () => {
    const emptyUpdate = assistantOperationSchema.safeParse({
      type: 'requirement.update',
      requirementId: ids.requirement,
      input: {},
    });
    const invalidBusinessRequirement = assistantOperationSchema.safeParse({
      type: 'businessRequirement.create',
      input: {
        description: 'El negocio necesita controlar accesos.',
        priority: 'URGENT',
      },
    });

    expect(emptyUpdate.success).toBe(false);
    expect(invalidBusinessRequirement.success).toBe(false);
  });

  it('accepts move-only module and requirement updates', () => {
    expect(
      assistantOperationSchema.safeParse({
        type: 'module.update',
        moduleId: ids.module,
        parentId: ids.project,
      }).success,
    ).toBe(true);

    expect(
      assistantOperationSchema.safeParse({
        type: 'requirement.update',
        requirementId: ids.requirement,
        moduleId: ids.module,
        input: {},
      }).success,
    ).toBe(true);
  });

  it('accepts business requirement operations with backend enums', () => {
    const result = assistantOperationSchema.safeParse({
      type: 'businessRequirement.create',
      tempId: 'br-access',
      input: {
        title: 'Control de acceso',
        description: 'El negocio requiere restringir el acceso a usuarios autorizados.',
        priority: RequirementPriority.HIGH,
        risk: RequirementRisk.MEDIUM,
        categoryId: ids.category,
        sourceTypeId: null,
        state: RequirementState.PROPOSED,
      },
    });

    expect(result.success).toBe(true);
  });
});

describe('assistant request and response schemas', () => {
  it('accepts the strict model response shape with explicit nulls', () => {
    const result = assistantAgentOutputSchema.safeParse({
      message: 'Propongo una estructura inicial para inicio y cierre de sesion.',
      proposal: {
        title: 'Submodulos y requerimientos iniciales',
        summary: 'Crea submodulos base y requerimientos iniciales.',
        changes: [
          {
            title: 'Crear submodulo de inicio de sesion',
            summary: 'Agrega un submodulo bajo el modulo seleccionado.',
            operation: {
              type: 'module.create',
              tempId: 'submodule-login',
              parentId: ids.module,
              parentTempId: null,
              name: 'Inicio de sesion',
              description: 'Flujo para autenticar usuarios.',
            },
          },
          {
            title: 'Crear requerimiento de inicio',
            summary: 'Agrega el primer requerimiento del flujo.',
            operation: {
              type: 'requirement.create',
              tempId: 'req-login',
              moduleId: null,
              moduleTempId: 'submodule-login',
              input: {
                ...requirementInput,
                derivedFromBusinessRequirementId: null,
              },
              acceptanceCriteria: ['Dado un usuario valido, cuando envie credenciales, entonces accede al sistema.'],
            },
          },
        ],
      },
      clarification: null,
    });

    expect(result.success).toBe(true);
  });

  it('validates message context and selected changes', () => {
    expect(
      sendProjectAssistantMessageSchema.safeParse({
        projectId: ids.project,
        prompt: 'Crea un modulo de autenticacion con un submodulo de login.',
        context: {
          activeSection: 'module',
          selectedModuleId: ids.module,
        },
      }).success,
    ).toBe(true);

    const tooLong = 'x'.repeat(assistantChatPromptMaxLength + 1);
    expect(
      sendProjectAssistantMessageSchema.safeParse({
        projectId: ids.project,
        prompt: tooLong,
      }).success,
    ).toBe(false);

    const selection = assistantChangeSelectionSchema.safeParse({
      projectId: ids.project,
      proposalId: ids.proposal,
      changeIds: [ids.change],
    });
    expect(selection.success).toBe(true);
    if (selection.success) {
      expect(selection.data.changeIds).toEqual([ids.change]);
    }

    const deduped = assistantChangeSelectionSchema.safeParse({
      projectId: ids.project,
      proposalId: ids.proposal,
      changeIds: [ids.change, ids.change],
    });
    expect(deduped.success).toBe(true);
    if (deduped.success) {
      expect(deduped.data.changeIds).toEqual([ids.change]);
    }
  });

  it('rejects quality.reevaluate for businessRequirement without businessRequirementId', () => {
    const result = assistantOperationSchema.safeParse({
      type: 'quality.reevaluate',
      target: 'businessRequirement',
    });
    expect(result.success).toBe(false);
  });

  it('accepts quality.reevaluate for businessRequirement with businessRequirementId', () => {
    const result = assistantOperationSchema.safeParse({
      type: 'quality.reevaluate',
      target: 'businessRequirement',
      businessRequirementId: ids.requirement,
    });
    expect(result.success).toBe(true);
  });

  it('rejects ambiguous proposal responses without valid operations', () => {
    const result = assistantAgentResponseSchema.safeParse({
      message: 'Propongo crear el modulo.',
      proposal: {
        title: 'Modulo nuevo',
        summary: 'Agrega una estructura inicial.',
        changes: [
          {
            title: 'Cambio ambiguo',
            summary: 'No tiene una operacion valida.',
            operation: { type: 'module.create', name: '' },
          },
        ],
      },
    });

    expect(result.success).toBe(false);
  });

  it('accepts structured clarifications without proposals', () => {
    const result = assistantAgentOutputSchema.safeParse({
      message: 'Necesito aclarar el alcance antes de proponer cambios.',
      proposal: null,
      clarification: {
        title: 'Aclarar alcance inicial',
        summary: 'Define si el asistente debe cubrir solo BR existentes o tambien componentes generales.',
        questions: [
          {
            id: 'scope',
            label: 'Que alcance quieres para la propuesta inicial?',
            helpText: null,
            kind: 'singleChoice',
            required: true,
            options: [
              { id: 'business_only', label: 'Solo BR existentes' },
              { id: 'include_general', label: 'Incluir modulos generales' },
            ],
          },
        ],
      },
    });

    expect(result.success).toBe(true);
    expect(
      assistantAgentResponseSchema.safeParse({
        message: 'Necesito aclarar el alcance antes de proponer cambios.',
        proposal: null,
        clarification: result.success ? result.data.clarification : null,
      }).success,
    ).toBe(true);
  });

  it('rejects clarification questions with invalid options and mixed proposal responses', () => {
    expect(
      assistantClarificationRequestContentSchema.safeParse({
        title: 'Aclaracion',
        summary: 'Falta una decision.',
        questions: [
          {
            id: 'scope',
            label: 'Que alcance?',
            helpText: null,
            kind: 'singleChoice',
            required: true,
            options: [{ id: 'one', label: 'Una opcion' }],
          },
        ],
      }).success,
    ).toBe(false);

    expect(
      assistantAgentResponseSchema.safeParse({
        message: 'Necesito aclarar y tambien propongo cambios.',
        proposal: {
          title: 'Propuesta',
          summary: 'No deberia combinarse.',
          changes: [],
        },
        clarification: {
          title: 'Aclaracion',
          summary: 'Falta una decision.',
          questions: [
            {
              id: 'scope',
              label: 'Que alcance?',
              helpText: null,
              kind: 'text',
              required: true,
              options: [],
            },
          ],
        },
      }).success,
    ).toBe(false);
  });

  it('validates clarification answer shape', () => {
    expect(
      assistantClarificationAnswerSchema.safeParse({
        questionId: 'scope',
        text: null,
        optionIds: ['business_only'],
      }).success,
    ).toBe(true);

    expect(
      assistantClarificationAnswerSchema.safeParse({
        questionId: 'bad id',
        text: null,
        optionIds: [],
      }).success,
    ).toBe(false);
  });
});
