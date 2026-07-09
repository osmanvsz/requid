import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AiService from './ai.service';

const generateTextMock = vi.hoisted(() => vi.fn());
const streamTextMock = vi.hoisted(() => vi.fn());
const projectRepoMock = vi.hoisted(() => ({
  findActiveLanguageById: vi.fn(),
  findActiveProjectTypeById: vi.fn(),
  findProjectInitialDataContext: vi.fn(),
  findBusinessRequirementQualityContextById: vi.fn(),
  findRequirementQualityContextById: vi.fn(),
  findRequirementStructureSuggestionContextById: vi.fn(),
}));

vi.mock('ai', () => ({
  generateText: generateTextMock,
  streamText: streamTextMock,
  NoObjectGeneratedError: class NoObjectGeneratedError extends Error {},
  Output: {
    array: (input: unknown) => input,
    object: (input: unknown) => input,
  },
  TypeValidationError: class TypeValidationError extends Error {},
}));

vi.mock('#/constants', () => ({
  HIGH_TIER_AI_MODEL: 'high-model',
  LOW_TIER_AI_MODEL: 'low-model',
  MEDIUM_TIER_AI_MODEL: 'medium-model',
}));

vi.mock('#/server/repositories/projects.repository', () => projectRepoMock);

const qualityOutput = {
  overallScore: 5,
  isPassing: true,
  summary: 'Correcto.',
  attributes: [],
};

let aiService: typeof AiService;

function latestPrompt() {
  const call = generateTextMock.mock.calls.at(-1);

  if (!call) {
    throw new Error('generateText was not called.');
  }

  return (call[0] as { prompt: string }).prompt;
}

function latestSystem() {
  const call = generateTextMock.mock.calls.at(-1);

  if (!call) {
    throw new Error('generateText was not called.');
  }

  return (call[0] as { system: string }).system;
}

function businessRequirementFixture(input: { id: string; code: string; title: string }) {
  return {
    id: input.id,
    code: input.code,
    title: input.title,
    description: `${input.title} description`,
    state: 'PROPOSED',
    category: { name: 'Operacion' },
    sourceType: { name: 'Stakeholder' },
  };
}

function relatedRequirementFixture(input: { code: string; title: string }) {
  return {
    id: input.code.toLowerCase(),
    code: input.code,
    title: input.title,
    description: `${input.title} description`,
    type: 'FUNCTIONAL',
    level: 'SYSTEM',
    state: 'PROPOSED',
  };
}

describe('quality analysis prompt context', () => {
  beforeAll(async () => {
    aiService = await import('./ai.service');
  });

  beforeEach(() => {
    vi.clearAllMocks();
    generateTextMock.mockResolvedValue({ output: qualityOutput });
  });

  it('includes bounded peer business requirements and excludes the current requirement from peer context', async () => {
    const peerRequirements = [
      businessRequirementFixture({ id: 'br-current', code: 'BR-00', title: 'Current business requirement' }),
      ...Array.from({ length: 45 }, (_, index) =>
        businessRequirementFixture({
          id: `br-peer-${index + 1}`,
          code: `BR-${String(index + 1).padStart(2, '0')}`,
          title: `Peer business requirement ${index + 1}`,
        }),
      ),
    ];

    projectRepoMock.findBusinessRequirementQualityContextById.mockResolvedValue({
      requirement: {
        ...businessRequirementFixture({ id: 'br-current', code: 'BR-00', title: 'Current business requirement' }),
        projectId: 'project-1',
        priority: null,
        risk: null,
        categoryId: null,
        sourceTypeId: null,
        version: 1,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        derivedRequirements: [],
        qualityAnalysis: null,
      },
      peerRequirements,
    });

    await aiService.analyzeBusinessRequirementQuality({ projectId: 'project-1', businessRequirementId: 'br-current' });

    const prompt = latestPrompt();

    expect(prompt).toContain('Other business requirements in project:');
    expect(prompt).not.toContain('- BR-00: Current business requirement');
    expect(prompt).toContain('- BR-40: Peer business requirement 40');
    expect(prompt).not.toContain('- BR-41: Peer business requirement 41');
  });

  it('includes normal parent, same-module requirements, and direct relations in bounded context', async () => {
    projectRepoMock.findRequirementQualityContextById.mockResolvedValue({
      id: 'rq-current',
      projectId: 'project-1',
      code: 'RQ-00',
      title: 'Current requirement',
      description: 'Current requirement description',
      type: 'FUNCTIONAL',
      level: 'SYSTEM',
      priority: 'MUST',
      risk: 'LOW',
      difficulty: 'LOW',
      state: 'PROPOSED',
      version: 1,
      module: {
        id: 'module-1',
        name: 'Pagos',
        description: 'Gestion de pagos',
        parent: {
          id: 'module-root',
          name: 'Operacion',
          description: 'Operacion del sistema',
        },
      },
      derivedFromBusinessRequirement: {
        id: 'br-1',
        code: 'BR-01',
        title: 'Cobrar pedidos',
        description: 'El negocio necesita cobrar pedidos.',
      },
      parentRequirement: relatedRequirementFixture({ code: 'RQ-PARENT', title: 'Parent requirement' }),
      acceptanceCriteria: [{ id: 'criterion-1', code: 'CA-01', text: 'Debe confirmar el pago aprobado.' }],
      justification: { text: 'Permite completar ventas.' },
      qualityAnalysis: null,
      sameModuleRequirements: Array.from({ length: 45 }, (_, index) =>
        relatedRequirementFixture({
          code: `RQ-${String(index + 1).padStart(2, '0')}`,
          title: `Same module requirement ${index + 1}`,
        }),
      ),
      outgoingRelations: [
        {
          id: 'relation-1',
          type: 'DEPENDS_ON',
          sourceRequirementId: 'rq-current',
          targetRequirementId: 'rq-dependency',
          targetRequirement: relatedRequirementFixture({ code: 'RQ-DEP', title: 'Dependency requirement' }),
        },
      ],
      incomingRelations: [
        {
          id: 'relation-2',
          type: 'CONFLICTS_WITH',
          sourceRequirementId: 'rq-conflict',
          targetRequirementId: 'rq-current',
          sourceRequirement: relatedRequirementFixture({ code: 'RQ-CON', title: 'Conflict requirement' }),
        },
      ],
    });

    await aiService.analyzeRequirementQuality({ projectId: 'project-1', requirementId: 'rq-current' });

    const prompt = latestPrompt();

    expect(prompt).toContain('Derived from normal requirement: RQ-PARENT | Parent requirement');
    expect(prompt).toContain('Same module/submodule requirements:');
    expect(prompt).toContain('- RQ-40: Same module requirement 40');
    expect(prompt).not.toContain('- RQ-41: Same module requirement 41');
    expect(prompt).toContain('direction=outgoing | type=DEPENDS_ON | RQ-DEP: Dependency requirement');
    expect(prompt).toContain('direction=incoming | type=CONFLICTS_WITH | RQ-CON: Conflict requirement');
  });
});

describe('requirement structure suggestions', () => {
  beforeAll(async () => {
    aiService = await import('./ai.service');
  });

  beforeEach(() => {
    vi.clearAllMocks();
    generateTextMock.mockResolvedValue({
      output: {
        relationSuggestions: [],
        groupingSuggestions: [],
      },
    });
  });

  it('uses the low tier model and includes bounded structure context in the prompt', async () => {
    projectRepoMock.findRequirementStructureSuggestionContextById.mockResolvedValue({
      project: {
        id: 'project-1',
        name: 'Sistema de pagos',
        description: 'Gestiona pagos y conciliacion.',
        problemStatement: 'Reducir errores operativos.',
        language: {
          name: 'Spanish',
          nativeName: 'Espanol',
        },
      },
      requirement: {
        id: 'rq-current',
        code: 'RQ-00',
        title: 'Registrar pago',
        description: 'El sistema debe registrar pagos aprobados.',
        type: 'FUNCTIONAL',
        level: 'SYSTEM',
        state: 'PROPOSED',
        moduleId: 'module-payments',
        module: {
          id: 'module-payments',
          name: 'Pagos',
          description: 'Operaciones de pagos.',
          parent: {
            id: 'module-root',
            name: 'Operacion',
            description: 'Operacion principal.',
          },
        },
        derivedFromBusinessRequirement: null,
        parentRequirement: null,
        acceptanceCriteria: [{ id: 'criterion-1', code: 'CA-01', text: 'Debe guardar el pago aprobado.' }],
        justification: { text: 'Permite completar ventas.' },
      },
      modules: [
        {
          id: 'module-root',
          parentId: null,
          name: 'Operacion',
          description: 'Operacion principal.',
          _count: { requirements: 0 },
        },
        {
          id: 'module-payments',
          parentId: 'module-root',
          name: 'Pagos',
          description: 'Operaciones de pagos.',
          _count: { requirements: 1 },
        },
      ],
      candidateRequirements: Array.from({ length: 45 }, (_, index) => ({
        id: `rq-${index + 1}`,
        code: `RQ-${String(index + 1).padStart(2, '0')}`,
        title: `Candidate ${index + 1}`,
        description: `Candidate ${index + 1} description`,
        type: 'FUNCTIONAL',
        level: 'SYSTEM',
        state: 'PROPOSED',
        module: {
          id: 'module-payments',
          name: 'Pagos',
          parent: {
            id: 'module-root',
            name: 'Operacion',
          },
        },
      })),
      directRelations: [
        {
          id: 'relation-1',
          type: 'DEPENDS_ON',
          sourceRequirementId: 'rq-current',
          targetRequirementId: 'rq-1',
          sourceRequirement: {
            id: 'rq-current',
            code: 'RQ-00',
            title: 'Registrar pago',
            description: 'El sistema debe registrar pagos aprobados.',
          },
          targetRequirement: {
            id: 'rq-1',
            code: 'RQ-01',
            title: 'Validar pago',
            description: 'El sistema debe validar pagos.',
          },
        },
      ],
    });

    await aiService.suggestRequirementStructure({ projectId: 'project-1', requirementId: 'rq-current' });

    const call = generateTextMock.mock.calls.at(-1)?.[0] as { model: string; prompt: string; system: string };

    expect(call.model).toBe('low-model');
    expect(call.system).toContain('suggest only useful relationship or grouping insights');
    expect(call.prompt).toContain('Current requirement:');
    expect(call.prompt).toContain('moduleId=module-payments');
    expect(call.prompt).toContain('requirementId=rq-40');
    expect(call.prompt).not.toContain('requirementId=rq-41');
    expect(call.prompt).toContain('direction=outgoing | type=DEPENDS_ON | relatedRequirementId=rq-1');
  });
});

describe('project clarifying questions', () => {
  beforeAll(async () => {
    aiService = await import('./ai.service');
  });

  beforeEach(() => {
    vi.clearAllMocks();
    projectRepoMock.findActiveLanguageById.mockResolvedValue({
      id: 'language-1',
      name: 'Spanish',
      nativeName: 'Espanol',
    });
    projectRepoMock.findActiveProjectTypeById.mockResolvedValue({
      id: 'project-type-1',
      name: 'Aplicacion web',
      description: null,
    });
    generateTextMock.mockResolvedValue({ text: JSON.stringify({ elements: [] }) });
  });

  it('instructs the model to choose single-choice or multi-choice questions', async () => {
    await aiService.generateClarifyingQuestions({
      name: 'Proyecto demo',
      projectTypeId: 'project-type-1',
      languageId: 'language-1',
      description: 'Sistema para gestionar solicitudes.',
      problemStatement: 'El proceso actual se realiza manualmente.',
      objectives: ['Reducir tiempos de respuesta'],
      scopeIncluded: ['Gestion de solicitudes'],
      scopeExcluded: [],
      assumptions: [],
      dependencies: [],
      restrictions: [],
      roles: [{ name: 'Administrador', objective: 'Configura el sistema' }],
      stakeholders: [],
    });

    const system = latestSystem();

    expect(system).toContain('singleChoice');
    expect(system).toContain('multiChoice');
  });

  it('normalizes generated questions through the project clarifying schema', async () => {
    generateTextMock.mockResolvedValue({
      text: JSON.stringify({
        elements: [
          {
            id: 'q1',
            question: 'Que plataformas debe cubrir?',
            options: [
              { id: 'web', label: 'Web' },
              { id: 'mobile', label: 'Movil' },
            ],
          },
        ],
      }),
    });

    const questions = await aiService.generateClarifyingQuestions({
      name: 'Proyecto demo',
      projectTypeId: 'project-type-1',
      languageId: 'language-1',
      description: 'Sistema para gestionar solicitudes.',
      problemStatement: 'El proceso actual se realiza manualmente.',
      objectives: ['Reducir tiempos de respuesta'],
      scopeIncluded: ['Gestion de solicitudes'],
      scopeExcluded: [],
      assumptions: [],
      dependencies: [],
      restrictions: [],
      roles: [{ name: 'Administrador', objective: 'Configura el sistema' }],
      stakeholders: [],
    });

    expect(questions[0]?.kind).toBe('singleChoice');
  });

  it('formats multiple clarifying answer options for initial project data prompts', () => {
    const prompt = aiService.buildInitialProjectDataPrompt({
      context: {
        name: 'Proyecto demo',
        description: 'Sistema para gestionar solicitudes.',
        problemStatement: 'El proceso actual se realiza manualmente.',
        language: { id: 'language-1', code: 'es', name: 'Spanish', nativeName: 'Espanol' },
        projectType: { id: 'project-type-1', code: 'web', name: 'Aplicacion web', description: null },
        objectives: [{ id: 'objective-1', text: 'Reducir tiempos de respuesta', sortOrder: 1 }],
        scopeIncluded: [{ id: 'scope-1', description: 'Gestion de solicitudes', sortOrder: 1 }],
        scopeExcluded: [],
        assumptions: [],
        dependencies: [],
        restrictions: [],
        roles: [{ id: 'role-1', name: 'Administrador', objective: 'Configura el sistema', sortOrder: 1 }],
        stakeholders: [],
        clarifyingQuestions: [
          {
            id: 'question-1',
            externalQuestionId: 'q1',
            question: 'Que plataformas debe cubrir?',
            kind: 'multiChoice',
            selectedOptionExternalId: null,
            selectedOptionExternalIds: ['web', 'mobile'],
            freeTextAnswer: null,
            sortOrder: 1,
            options: [
              { id: 'option-1', externalOptionId: 'web', label: 'Web', sortOrder: 1 },
              { id: 'option-2', externalOptionId: 'mobile', label: 'Movil', sortOrder: 2 },
            ],
          },
        ],
        businessRequirementCategories: [],
        requirementSourceTypes: [],
      } as unknown as Parameters<typeof aiService.buildInitialProjectDataPrompt>[0]['context'],
    });

    expect(prompt).toContain('Answer: Web, Movil');
    expect(prompt).toContain('- Gestion de solicitudes');
  });
});

describe('requirement short title generation', () => {
  beforeAll(async () => {
    aiService = await import('./ai.service');
  });

  beforeEach(() => {
    vi.clearAllMocks();
    generateTextMock.mockResolvedValue({ output: { title: 'Control de acceso' } });
    streamTextMock.mockReturnValue({ textStream: ['Control ', 'de acceso.'] });
  });

  it('generates a short title from requirement context', async () => {
    const title = await aiService.generateRequirementShortTitle({
      kind: 'requirement',
      description: 'El sistema debe bloquear la cuenta tras cinco intentos fallidos.',
      type: 'FUNCTIONAL',
      level: 'SYSTEM',
      moduleName: 'Autenticacion',
      justification: 'Reduce accesos no autorizados.',
    });

    const prompt = latestPrompt();

    expect(title).toBe('Control de acceso');
    expect(prompt).toContain('Requirement kind: System/software requirement');
    expect(prompt).toContain('Module/submodule: Autenticacion');
    expect(prompt).toContain('Generate one short title.');
  });

  it('streams a short title and normalizes the final value', async () => {
    const chunks: Array<{ delta: string; title: string }> = [];

    const title = await aiService.streamRequirementShortTitle(
      {
        kind: 'requirement',
        description: 'El sistema debe bloquear la cuenta tras cinco intentos fallidos.',
      },
      (chunk) => {
        chunks.push(chunk);
      },
    );

    expect(title).toBe('Control de acceso');
    expect(chunks).toEqual([
      { delta: 'Control ', title: 'Control' },
      { delta: 'de acceso.', title: 'Control de acceso' },
    ]);
    expect(streamTextMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'low-model',
        temperature: 0.2,
      }),
    );
  });
});
