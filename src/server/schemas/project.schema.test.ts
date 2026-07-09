import { describe, expect, it } from 'vitest';
import {
  createGlossaryTermSchema,
  createProjectRequirementSchema,
  createProjectRoleSchema,
  createProjectSchema,
  getRequirementHistorySchema,
  requirementHistoryRecordSchema,
  reevaluateProjectRequirementSetQualitySchema,
} from '#/server/schemas/project.schema';

function buildValidInput() {
  return {
    name: 'Proyecto demo',
    projectTypeId: 'project-type-1',
    languageId: 'language-1',
    description: 'Descripción breve',
    problemStatement: 'Problema a resolver',
    objectives: ['Objetivo 1'],
    scopeIncluded: ['Alcance 1'],
    scopeExcluded: [],
    assumptions: [],
    dependencies: [],
    restrictions: [],
    roles: [{ name: 'Administrador', objective: 'Gestionar el sistema' }],
    stakeholders: [],
    clarifyingQuestions: [
      {
        id: 'q1',
        kind: 'singleChoice',
        question: '¿Dónde se usará?',
        options: [
          { id: 'q1-opt-1', label: 'En web' },
          { id: 'q1-opt-2', label: 'En móvil' },
        ],
      },
    ],
    clarifyingAnswers: [
      {
        questionId: 'q1',
        selectedOptionIds: ['q1-opt-1'],
        freeText: '',
      },
    ],
  };
}

describe('createProjectSchema', () => {
  it('accepts matching clarifying questions and answers', () => {
    const result = createProjectSchema.safeParse(buildValidInput());
    expect(result.success).toBe(true);
  });

  it('rejects answers that reference a missing question', () => {
    const input = buildValidInput();
    input.clarifyingAnswers[0].questionId = 'missing-question';

    const result = createProjectSchema.safeParse(input);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['clarifyingAnswers', 0, 'questionId']);
  });

  it('rejects answers that reference an option outside the question', () => {
    const input = buildValidInput();
    input.clarifyingAnswers[0].selectedOptionIds = ['unknown-option'];

    const result = createProjectSchema.safeParse(input);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['clarifyingAnswers', 0, 'selectedOptionIds', 0]);
  });

  it('accepts multi-choice clarifying answers', () => {
    const input = buildValidInput();
    input.clarifyingQuestions[0].kind = 'multiChoice';
    input.clarifyingAnswers[0].selectedOptionIds = ['q1-opt-1', 'q1-opt-2'];

    const result = createProjectSchema.safeParse(input);

    expect(result.success).toBe(true);
  });

  it('normalizes legacy single selected option payloads', () => {
    const input = {
      ...buildValidInput(),
      clarifyingAnswers: [{ questionId: 'q1', selectedOptionId: 'q1-opt-1', freeText: '' }],
    };

    const result = createProjectSchema.safeParse(input);

    expect(result.success).toBe(true);
    if (!result.success) throw new Error('Expected valid legacy payload.');
    expect(result.data.clarifyingAnswers[0].selectedOptionIds).toEqual(['q1-opt-1']);
  });

  it('rejects multiple answers for single-choice clarifying questions', () => {
    const input = buildValidInput();
    input.clarifyingAnswers[0].selectedOptionIds = ['q1-opt-1', 'q1-opt-2'];

    const result = createProjectSchema.safeParse(input);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['clarifyingAnswers', 0, 'selectedOptionIds']);
  });

  it('rejects duplicate selected options', () => {
    const input = buildValidInput();
    input.clarifyingQuestions[0].kind = 'multiChoice';
    input.clarifyingAnswers[0].selectedOptionIds = ['q1-opt-1', 'q1-opt-1'];

    const result = createProjectSchema.safeParse(input);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['clarifyingAnswers', 0, 'selectedOptionIds']);
  });

  it('rejects duplicate question ids', () => {
    const input = buildValidInput();
    input.clarifyingQuestions.push({
      id: 'q1',
      kind: 'singleChoice',
      question: 'Pregunta duplicada',
      options: [
        { id: 'q2-opt-1', label: 'Sí' },
        { id: 'q2-opt-2', label: 'No' },
      ],
    });

    const result = createProjectSchema.safeParse(input);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['clarifyingQuestions', 1, 'id']);
  });
});

describe('glossary and role CRUD schemas', () => {
  it('requires glossary term and definition', () => {
    const result = createGlossaryTermSchema.safeParse({
      projectId: 'c123456789012345678901234',
      term: 'Autenticación',
      definition: 'Permite identificar al usuario.',
    });

    expect(result.success).toBe(true);
  });

  it('requires role name and description', () => {
    const result = createProjectRoleSchema.safeParse({
      projectId: 'c123456789012345678901234',
      name: 'Analista',
      objective: 'Documenta y refina el alcance funcional.',
    });

    expect(result.success).toBe(true);
  });
});

describe('requirement schemas', () => {
  it('accepts normal requirement creation without an explicit type', () => {
    const result = createProjectRequirementSchema.safeParse({
      projectId: 'c123456789012345678901234',
      moduleId: 'c123456789012345678901235',
      input: {
        title: null,
        description: 'El sistema debera registrar la solicitud del usuario para su revision posterior.',
        type: null,
        level: 'Software',
        priority: 'Media',
        risk: 'Medio',
        difficulty: 'Media',
        status: 'Propuesto',
        derivedFromBusinessRequirementId: null,
        derivedFromRequirementId: null,
        justification: 'Permite dar seguimiento a la operacion solicitada por el usuario.',
      },
    });

    expect(result.success).toBe(true);
    expect(result.data?.input.type).toBeNull();
  });
});

describe('requirement set quality scope schema', () => {
  const projectId = 'c123456789012345678901234';
  const moduleId = 'c123456789012345678901235';

  it('defaults missing scope to the project scope', () => {
    const result = reevaluateProjectRequirementSetQualitySchema.safeParse({ projectId });

    expect(result.success).toBe(true);
    expect(result.data?.scopeType).toBe('PROJECT');
    expect(result.data?.moduleId).toBeNull();
  });

  it('accepts a module scope with moduleId', () => {
    const result = reevaluateProjectRequirementSetQualitySchema.safeParse({
      projectId,
      scopeType: 'MODULE',
      moduleId,
    });

    expect(result.success).toBe(true);
  });

  it('rejects a module scope without moduleId', () => {
    const result = reevaluateProjectRequirementSetQualitySchema.safeParse({
      projectId,
      scopeType: 'MODULE',
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['moduleId']);
  });

  it('rejects moduleId outside module scope', () => {
    const result = reevaluateProjectRequirementSetQualitySchema.safeParse({
      projectId,
      scopeType: 'PROJECT',
      moduleId,
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['moduleId']);
  });
});

describe('requirement history schemas', () => {
  it('accepts a requirement history request', () => {
    const result = getRequirementHistorySchema.safeParse({
      projectId: 'c123456789012345678901234',
      requirementId: 'c123456789012345678901235',
    });

    expect(result.success).toBe(true);
  });

  it('accepts normalized requirement history records', () => {
    const result = requirementHistoryRecordSchema.safeParse({
      id: 'event-1',
      source: 'MANUAL',
      operationType: 'requirement.update',
      title: 'Requerimiento actualizado',
      summary: 'Cambio en Texto.',
      actorName: 'Analista',
      createdAt: new Date('2026-04-29T12:00:00.000Z').toISOString(),
      before: { description: 'Antes' },
      after: { description: 'Despues' },
      changedFields: ['description'],
      fieldDiffs: [
        {
          key: 'description',
          label: 'Texto',
          before: 'Antes',
          after: 'Despues',
        },
      ],
      snapshot: {
        code: 'RF-01',
        version: 2,
        title: 'Inicio de sesion',
        description: 'Despues',
        moduleId: 'c123456789012345678901236',
        type: 'Funcional',
        level: 'Software',
        priority: 'Media',
        risk: 'Medio',
        difficulty: 'Media',
        state: 'Propuesto',
        derivedFromBusinessRequirementId: null,
        derivedFromRequirementId: null,
        justification: '',
        acceptanceCriteria: [{ code: 'CA-01', text: 'Valida credenciales.' }],
      },
    });

    expect(result.success).toBe(true);
  });
});
