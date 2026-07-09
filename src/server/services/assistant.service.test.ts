import type { RequirementEditorInput } from '#/server/schemas/project.schema';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  buildAgentMessagesFromState as buildAgentMessagesFromStateType,
  buildPersistableChanges as buildPersistableChangesType,
  normalizeClarificationAnswers as normalizeClarificationAnswersType,
  normalizeAgentOperation as normalizeAgentOperationType,
  runAssistantGenerationWithRetries as runAssistantGenerationWithRetriesType,
} from './assistant.service';
import { normalizeAgentOutput } from './assistant/agent-output';

vi.mock('#/constants', () => ({
  LOW_TIER_AI_MODEL: 'test-model',
  HIGH_TIER_AI_MODEL: 'test-model',
  MEDIUM_TIER_AI_MODEL: 'test-model',
  X_HIGH_TIER_AI_MODEL: 'test-model',
}));

vi.mock('#/env', () => ({
  env: {
    LOW_TIER_AI_MODEL: 'test-model',
    MEDIUM_TIER_AI_MODEL: 'test-model',
    HIGH_TIER_AI_MODEL: 'test-model',
    X_HIGH_TIER_AI_MODEL: 'test-model',
  },
}));

vi.mock('#/db', () => ({
  prisma: {},
}));

let buildPersistableChanges: typeof buildPersistableChangesType;
let buildAgentMessagesFromState: typeof buildAgentMessagesFromStateType;
let normalizeClarificationAnswers: typeof normalizeClarificationAnswersType;
let normalizeAgentOperation: typeof normalizeAgentOperationType;
let runAssistantGenerationWithRetries: typeof runAssistantGenerationWithRetriesType;

beforeAll(async () => {
  process.env.BASE_URL = 'http://localhost:3000';
  ({
    buildAgentMessagesFromState,
    buildPersistableChanges,
    normalizeAgentOperation,
    normalizeClarificationAnswers,
    runAssistantGenerationWithRetries,
  } = await import('./assistant.service'));
});

const ids = {
  project: 'c123456789012345678901234',
  rootModule: 'c123456789012345678901235',
  submodule: 'c123456789012345678901236',
  requirement: 'c123456789012345678901237',
  criterion: 'c123456789012345678901238',
  projectType: 'c123456789012345678901239',
  businessRequirement: 'c123456789012345678901240',
  category: 'c123456789012345678901241',
  missingCategory: 'c123456789012345678901242',
};

function createSnapshotFixture() {
  return {
    project: {
      id: ids.project,
      name: 'Proyecto demo',
    },
    overview: {
      description: 'Descripcion del proyecto',
      problemStatement: 'Problema a resolver',
      projectTypeId: ids.projectType,
      projectType: 'Software',
      language: 'Espanol',
      objectives: [],
      assumptions: [],
      dependencies: [],
      restrictions: [],
      scopeIncluded: [],
      scopeExcluded: [],
      stakeholders: [],
      projectTypes: [{ id: ids.projectType, name: 'Software' }],
    },
    modules: [
      {
        id: ids.rootModule,
        parentId: null,
        name: 'Autenticacion',
        description: 'Gestiona seguridad',
        childIds: [ids.submodule],
        requirementCount: 1,
      },
      {
        id: ids.submodule,
        parentId: ids.rootModule,
        name: 'Inicio de sesion',
        description: 'Flujo de acceso',
        childIds: [],
        requirementCount: 1,
      },
    ],
    requirements: [
      {
        id: ids.requirement,
        code: 'RF-01',
        title: 'Inicio de sesion',
        description: 'El sistema debera permitir iniciar sesion.',
        moduleId: ids.submodule,
        parentModuleId: ids.rootModule,
        type: 'Funcional',
        level: 'Software',
        priority: 'Media',
        risk: 'Medio',
        difficulty: 'Media',
        state: 'Propuesto',
        version: 1,
        derivedFromBusinessRequirementId: null,
        parentRequirementId: null,
        relations: [],
        acceptanceCriteria: [{ id: ids.criterion, code: 'CA-01', text: 'Valida credenciales.' }],
        justification: 'Habilita el acceso.',
      },
    ],
    businessRequirements: [
      {
        id: ids.businessRequirement,
        code: 'BR-01',
        title: 'Control de acceso',
        description: 'Solo usuarios autorizados deben entrar.',
        priority: 'HIGH',
        risk: 'MEDIUM',
        state: 'PROPOSED',
        version: 1,
        categoryId: ids.category,
        categoryLabel: 'Seguridad',
        sourceTypeId: null,
        sourceTypeLabel: null,
        derivedRequirementSummaries: [],
      },
    ],
    businessRequirementCatalogs: {
      categories: [{ id: ids.category, code: 'SEC', label: 'Seguridad' }],
      sourceTypes: [],
      scopeAreas: [],
      states: [],
    },
    roles: [],
    glossary: [],
  } as unknown as Parameters<typeof buildPersistableChanges>[0];
}

const requirementInput: RequirementEditorInput = {
  title: 'Bloqueo de cuenta',
  description: 'El sistema debera bloquear la cuenta despues de intentos fallidos consecutivos.',
  type: 'Funcional',
  level: 'Software',
  priority: 'Alta',
  risk: 'Medio',
  difficulty: 'Media',
  status: 'Propuesto',
  derivedFromBusinessRequirementId: null,
  derivedFromRequirementId: null,
  justification: 'Reduce intentos de acceso indebidos.',
};

describe('buildPersistableChanges', () => {
  it('moves model temp references from moduleId and parentId into temp-id fields', () => {
    expect(
      normalizeAgentOperation({
        type: 'requirement.create',
        tempId: 'req-login',
        moduleId: 'submodule-login',
        moduleTempId: null,
        input: requirementInput,
        acceptanceCriteria: [],
      }),
    ).toMatchObject({
      type: 'requirement.create',
      tempId: 'req-login',
      moduleTempId: 'submodule-login',
    });

    expect(
      normalizeAgentOperation({
        type: 'module.create',
        tempId: 'submodule-login',
        parentId: 'module-auth',
        parentTempId: null,
        name: 'Inicio de sesion',
        description: 'Autenticacion de usuarios.',
      }),
    ).toMatchObject({
      type: 'module.create',
      tempId: 'submodule-login',
      parentTempId: 'module-auth',
    });
  });

  it('resolves business requirement codes in requirement traceability fields before validation', () => {
    const output = normalizeAgentOutput(
      {
        message: 'Propongo requerimientos derivados de BR-01.',
        clarification: null,
        proposal: {
          title: 'Requerimientos derivados',
          summary: 'Crea requerimientos enlazados al requerimiento de negocio.',
          changes: [
            {
              title: 'Crear requerimiento derivado',
              summary: 'Vincula el requerimiento con BR-01.',
              operation: {
                type: 'requirement.create',
                tempId: 'req-derived',
                moduleId: ids.submodule,
                moduleTempId: null,
                input: {
                  ...requirementInput,
                  derivedFromBusinessRequirementId: 'BR-01',
                },
                acceptanceCriteria: [],
              },
            },
          ],
        },
      },
      { snapshot: createSnapshotFixture() },
    );

    expect(output.proposal?.changes[0]?.operation).toMatchObject({
      type: 'requirement.create',
      input: {
        derivedFromBusinessRequirementId: ids.businessRequirement,
      },
    });
  });

  it('drops unresolved business requirement references instead of failing the whole assistant response', () => {
    const output = normalizeAgentOutput(
      {
        message: 'Propongo requerimientos con una referencia ambigua.',
        clarification: null,
        proposal: {
          title: 'Requerimientos derivados',
          summary: 'Crea requerimientos derivados.',
          changes: [
            {
              title: 'Crear requerimiento derivado',
              summary: 'No se puede resolver la referencia.',
              operation: {
                type: 'requirement.create',
                tempId: 'req-derived',
                moduleId: ids.submodule,
                moduleTempId: null,
                input: {
                  ...requirementInput,
                  derivedFromBusinessRequirementId: 'RB inexistente',
                },
                acceptanceCriteria: [],
              },
            },
          ],
        },
      },
      { snapshot: createSnapshotFixture() },
    );

    expect(output.proposal?.changes[0]?.operation).toMatchObject({
      type: 'requirement.create',
      input: {
        derivedFromBusinessRequirementId: null,
      },
    });
  });

  it('drops empty model update operations before backend validation', () => {
    const output = normalizeAgentOutput({
      message: 'Intento mover requerimientos, pero no hay destino valido.',
      clarification: null,
      proposal: {
        title: 'Mover requerimientos',
        summary: 'Contiene cambios vacios que deben ignorarse.',
        changes: [
          {
            title: 'Actualizar requerimiento vacio',
            summary: 'No modifica ningun campo.',
            operation: {
              type: 'requirement.update',
              requirementId: ids.requirement,
              moduleId: null,
              moduleTempId: null,
              input: {
                title: null,
                description: null,
                type: null,
                level: null,
                priority: null,
                risk: null,
                difficulty: null,
                status: null,
                derivedFromBusinessRequirementId: null,
                derivedFromRequirementId: null,
                justification: null,
              },
            },
          },
        ],
      },
    });

    expect(output.proposal?.changes).toEqual([]);
  });

  it('normalizes temp-id dependencies in proposal order', () => {
    const changes = buildPersistableChanges(createSnapshotFixture(), [
      {
        title: 'Crear modulo',
        summary: 'Agrega el modulo de seguridad.',
        operation: {
          type: 'module.create',
          tempId: 'module-security',
          parentId: null,
          parentTempId: null,
          name: 'Seguridad',
          description: 'Gestiona controles de seguridad.',
        },
      },
      {
        title: 'Crear submodulo',
        summary: 'Agrega el submodulo de bloqueo.',
        operation: {
          type: 'module.create',
          tempId: 'submodule-lockout',
          parentId: null,
          parentTempId: 'module-security',
          name: 'Bloqueo de cuenta',
          description: 'Reglas de bloqueo.',
        },
      },
      {
        title: 'Crear requerimiento',
        summary: 'Agrega el requerimiento dentro del submodulo nuevo.',
        operation: {
          type: 'requirement.create',
          tempId: 'requirement-lockout',
          moduleId: null,
          moduleTempId: 'submodule-lockout',
          input: requirementInput,
          acceptanceCriteria: ['Cuando haya cinco fallos consecutivos, la cuenta queda bloqueada.'],
        },
      },
    ]);

    expect(changes[0]?.dependsOnChangeIds).toEqual([]);
    expect(changes[1]?.dependsOnChangeIds).toEqual(['module-security']);
    expect(changes[2]?.dependsOnChangeIds).toEqual(['submodule-lockout']);
  });

  it('repairs cuid-like module parent ids that point to earlier temp ids', () => {
    const changes = buildPersistableChanges(createSnapshotFixture(), [
      {
        title: 'Crear modulo',
        summary: 'Agrega el modulo de seguridad.',
        operation: {
          type: 'module.create',
          tempId: 'cmoduleauth01',
          parentId: null,
          parentTempId: null,
          name: 'Seguridad',
          description: 'Gestiona controles de seguridad.',
        },
      },
      {
        title: 'Crear submodulo',
        summary: 'Agrega el submodulo de acceso.',
        operation: {
          type: 'module.create',
          tempId: 'csubmodulelogin01',
          parentId: 'cmoduleauth01',
          parentTempId: null,
          name: 'Acceso',
          description: 'Flujos de acceso.',
        },
      },
    ]);

    expect(changes[1]?.operation).toMatchObject({
      type: 'module.create',
      parentId: null,
      parentTempId: 'cmoduleauth01',
    });
    expect(changes[1]?.dependsOnChangeIds).toEqual(['cmoduleauth01']);
  });

  it('repairs requirement module ids that point to modules created in the same proposal', () => {
    const changes = buildPersistableChanges(createSnapshotFixture(), [
      {
        title: 'Crear modulo',
        summary: 'Agrega el modulo de seguridad.',
        operation: {
          type: 'module.create',
          tempId: 'cmoduleauth01',
          parentId: null,
          parentTempId: null,
          name: 'Seguridad',
          description: 'Gestiona controles de seguridad.',
        },
      },
      {
        title: 'Crear submodulo',
        summary: 'Agrega el submodulo de acceso.',
        operation: {
          type: 'module.create',
          tempId: 'csubmodulelogin01',
          parentId: 'cmoduleauth01',
          parentTempId: null,
          name: 'Acceso',
          description: 'Flujos de acceso.',
        },
      },
      {
        title: 'Crear requerimiento',
        summary: 'Agrega el requerimiento dentro del submodulo nuevo.',
        operation: {
          type: 'requirement.create',
          tempId: 'crequirementlogin01',
          moduleId: 'cinventedtarget01',
          moduleTempId: null,
          input: requirementInput,
          acceptanceCriteria: ['Cuando las credenciales sean validas, se inicia sesion.'],
        },
      },
    ]);

    expect(changes[2]?.operation).toMatchObject({
      type: 'requirement.create',
      moduleId: null,
      moduleTempId: 'csubmodulelogin01',
    });
    expect(changes[2]?.dependsOnChangeIds).toEqual(['csubmodulelogin01']);
  });

  it('resolves module temp references by existing module names when possible', () => {
    const changes = buildPersistableChanges(createSnapshotFixture(), [
      {
        title: 'Crear submodulo',
        summary: 'Agrega un submodulo dentro del modulo existente.',
        operation: {
          type: 'module.create',
          tempId: 'csubmodulelogout01',
          parentId: null,
          parentTempId: 'Autenticacion',
          name: 'Cierre de sesion',
          description: 'Salida segura de usuarios.',
        },
      },
    ]);

    expect(changes[0]?.operation).toMatchObject({
      type: 'module.create',
      parentId: ids.rootModule,
      parentTempId: null,
    });
    expect(changes[0]?.dependsOnChangeIds).toEqual([]);
  });

  it('previews moving an existing submodule under another root module', () => {
    const changes = buildPersistableChanges(createSnapshotFixture(), [
      {
        title: 'Crear modulo destino',
        summary: 'Agrega un modulo raiz destino.',
        operation: {
          type: 'module.create',
          tempId: 'cmoduleauthz01',
          parentId: null,
          parentTempId: null,
          name: 'Autorizacion',
          description: 'Gestiona permisos.',
        },
      },
      {
        title: 'Mover submodulo existente',
        summary: 'Mueve inicio de sesion al modulo destino.',
        operation: {
          type: 'module.update',
          moduleId: ids.submodule,
          parentId: 'cmoduleauthz01',
        },
      },
    ]);

    expect(changes[1]?.operation).toMatchObject({
      type: 'module.update',
      parentTempId: 'cmoduleauthz01',
    });
    expect(changes[1]?.dependsOnChangeIds).toEqual(['cmoduleauthz01']);
    expect(changes[1]?.afterJson).toMatchObject({ parentId: 'cmoduleauthz01' });
  });

  it('previews moving an existing requirement to another submodule', () => {
    const changes = buildPersistableChanges(createSnapshotFixture(), [
      {
        title: 'Crear submodulo destino',
        summary: 'Agrega un submodulo para cierre.',
        operation: {
          type: 'module.create',
          tempId: 'csubmodulelogout01',
          parentId: ids.rootModule,
          parentTempId: null,
          name: 'Cierre de sesion',
          description: 'Salida de usuarios.',
        },
      },
      {
        title: 'Mover requerimiento',
        summary: 'Mueve el requerimiento al nuevo submodulo.',
        operation: {
          type: 'requirement.update',
          requirementId: ids.requirement,
          moduleId: 'csubmodulelogout01',
          input: {},
        },
      },
    ]);

    expect(changes[1]?.operation).toMatchObject({
      type: 'requirement.update',
      moduleTempId: 'csubmodulelogout01',
      input: {},
    });
    expect(changes[1]?.dependsOnChangeIds).toEqual(['csubmodulelogout01']);
    expect(changes[1]?.afterJson).toMatchObject({ moduleId: null, moduleTempId: 'csubmodulelogout01' });
  });

  it('rejects temp-id references that do not exist in previous changes', () => {
    expect(() =>
      buildPersistableChanges(createSnapshotFixture(), [
        {
          title: 'Crear requerimiento',
          summary: 'Intenta usar un submodulo temporal inexistente.',
          operation: {
            type: 'requirement.create',
            moduleId: null,
            moduleTempId: 'missing-submodule',
            input: requirementInput,
            acceptanceCriteria: [],
          },
        },
      ]),
    ).toThrow(/temporal/);
  });

  it('rejects normal requirements directly under root modules', () => {
    expect(() =>
      buildPersistableChanges(createSnapshotFixture(), [
        {
          title: 'Crear requerimiento',
          summary: 'Intenta crear un requerimiento en un modulo raiz.',
          operation: {
            type: 'requirement.create',
            moduleId: ids.rootModule,
            moduleTempId: null,
            input: requirementInput,
            acceptanceCriteria: [],
          },
        },
      ]),
    ).toThrow(/subm/);
  });

  it('rejects business requirement catalog ids outside the project snapshot', () => {
    expect(() =>
      buildPersistableChanges(createSnapshotFixture(), [
        {
          title: 'Crear requerimiento de negocio',
          summary: 'Usa una categoria que no existe.',
          operation: {
            type: 'businessRequirement.create',
            input: {
              title: 'Nueva regla de seguridad',
              description: 'El negocio necesita una politica de seguridad nueva.',
              priority: 'HIGH',
              risk: 'MEDIUM',
              categoryId: ids.missingCategory,
              sourceTypeId: null,
              state: 'PROPOSED',
            },
          },
        },
      ]),
    ).toThrow(/categor/);
  });
});

describe('assistant conversation continuity', () => {
  it('builds model messages with recent history and structured assistant context', () => {
    const now = new Date('2026-04-26T12:00:00.000Z');
    const state = {
      id: 'thread-1',
      messages: [
        { id: 'm1', role: 'USER', content: 'Crea modulos iniciales', createdAt: now },
        { id: 'm2', role: 'ASSISTANT', content: 'Prepare una propuesta.', createdAt: now },
        { id: 'm3', role: 'USER', content: 'mensaje visible', createdAt: now },
      ],
      proposals: [
        {
          id: 'p1',
          assistantMessageId: 'm2',
          title: 'Estructura inicial',
          summary: 'Crea modulos y requerimientos base.',
          status: 'PENDING',
          createdAt: now,
          updatedAt: now,
          changes: [{ id: 'c1' }, { id: 'c2' }],
        },
      ],
      clarifications: [
        {
          id: 'q1',
          assistantMessageId: 'm2',
          title: 'Aclarar alcance',
          summary: 'Define el alcance inicial.',
          status: 'ANSWERED',
          questions: [],
          answers: [],
          createdAt: now,
          updatedAt: now,
        },
      ],
    } as unknown as Parameters<typeof buildAgentMessagesFromState>[0]['state'];

    const messages = buildAgentMessagesFromState({
      state,
      currentMessageId: 'm3',
      currentContent: 'CURRENT PROMPT WITH CONTEXT',
    });

    expect(messages).toHaveLength(3);
    expect(messages.map((message) => message.role)).toEqual(['user', 'assistant', 'user']);
    expect(messages[1]?.content).toContain('Related structured state');
    expect(messages[1]?.content).toContain('Proposal: Estructura inicial');
    expect(messages[1]?.content).toContain('Clarification: Aclarar alcance');
    expect(messages[2]?.content).toBe('CURRENT PROMPT WITH CONTEXT');
  });
});

describe('normalizeClarificationAnswers', () => {
  const clarification = {
    title: 'Aclarar alcance',
    summary: 'Define el alcance.',
    questions: [
      {
        id: 'scope',
        label: 'Que alcance quieres?',
        helpText: null,
        kind: 'singleChoice' as const,
        required: true,
        options: [
          { id: 'business_only', label: 'Solo negocio' },
          { id: 'include_general', label: 'Incluir general' },
        ],
      },
      {
        id: 'notes',
        label: 'Notas adicionales',
        helpText: null,
        kind: 'text' as const,
        required: false,
        options: [],
      },
    ],
  };

  it('normalizes valid answers in question order', () => {
    const answers = normalizeClarificationAnswers(clarification, [
      { questionId: 'notes', text: '  Priorizar login.  ', optionIds: [] },
      { questionId: 'scope', text: null, optionIds: ['business_only'] },
    ]);

    expect(answers).toEqual([
      { questionId: 'scope', text: null, optionIds: ['business_only'] },
      { questionId: 'notes', text: 'Priorizar login.', optionIds: [] },
    ]);
  });

  it('rejects missing required answers and invalid options', () => {
    expect(() => normalizeClarificationAnswers(clarification, [])).toThrow(/Falta responder/);
    expect(() =>
      normalizeClarificationAnswers(clarification, [{ questionId: 'scope', text: null, optionIds: ['missing'] }]),
    ).toThrow(/no es valida/);
  });
});

describe('assistant generation retry loop', () => {
  function muteAssistantLogs() {
    return {
      error: vi.spyOn(console, 'error').mockImplementation(() => undefined),
      log: vi.spyOn(console, 'log').mockImplementation(() => undefined),
    };
  }

  it('retries retryable generation work and returns the first successful attempt', async () => {
    const logs = muteAssistantLogs();
    const attempt = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('invalid model output'))
      .mockResolvedValue('ok');
    const waitFn = vi.fn(async () => undefined);

    try {
      const result = await runAssistantGenerationWithRetries({
        traceId: 'trace-retry-success',
        projectId: ids.project,
        maxAttempts: 3,
        attempt,
        waitFn,
        getDelayMs: () => 0,
      });

      expect(result).toBe('ok');
      expect(attempt).toHaveBeenCalledTimes(2);
      expect(waitFn).toHaveBeenCalledTimes(1);
    } finally {
      logs.error.mockRestore();
      logs.log.mockRestore();
    }
  });

  it('throws after all internal attempts fail', async () => {
    const logs = muteAssistantLogs();
    const error = new Error('schema validation failed');
    const attempt = vi.fn<() => Promise<string>>().mockRejectedValue(error);
    const waitFn = vi.fn(async () => undefined);

    try {
      await expect(
        runAssistantGenerationWithRetries({
          traceId: 'trace-retry-failure',
          projectId: ids.project,
          maxAttempts: 3,
          attempt,
          waitFn,
          getDelayMs: () => 0,
        }),
      ).rejects.toThrow(error);

      expect(attempt).toHaveBeenCalledTimes(3);
      expect(waitFn).toHaveBeenCalledTimes(2);
    } finally {
      logs.error.mockRestore();
      logs.log.mockRestore();
    }
  });

  it('does not wait or retry when the first attempt succeeds', async () => {
    const logs = muteAssistantLogs();
    const attempt = vi.fn<() => Promise<string>>().mockResolvedValue('ok');
    const waitFn = vi.fn(async () => undefined);

    try {
      await expect(
        runAssistantGenerationWithRetries({
          traceId: 'trace-retry-not-needed',
          projectId: ids.project,
          maxAttempts: 3,
          attempt,
          waitFn,
          getDelayMs: () => 0,
        }),
      ).resolves.toBe('ok');

      expect(attempt).toHaveBeenCalledTimes(1);
      expect(waitFn).not.toHaveBeenCalled();
    } finally {
      logs.error.mockRestore();
      logs.log.mockRestore();
    }
  });
});
