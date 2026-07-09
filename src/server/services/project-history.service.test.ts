import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { RequirementState } from '#/generated/prisma/client';
import type {
  createBusinessRequirement as createBusinessRequirementType,
  createRequirementAcceptanceCriterion as createRequirementAcceptanceCriterionType,
  createProjectRequirement as createProjectRequirementType,
  getRequirementHistory as getRequirementHistoryType,
  streamRequirementPostCreate as streamRequirementPostCreateType,
  updateProjectRequirement as updateProjectRequirementType,
  updateRequirementAcceptanceCriterion as updateRequirementAcceptanceCriterionType,
} from './project.service';

const projectRepoMock = {
  findById: vi.fn(),
  touchProject: vi.fn(),
  findProjectModuleById: vi.fn(),
  findRequirementCodes: vi.fn(),
  createProjectRequirement: vi.fn(),
  updateProjectRequirement: vi.fn(),
  updateProjectRequirementTitle: vi.fn(),
  findRequirementById: vi.fn(),
  findWorkspaceRequirementById: vi.fn(),
  findModulesWorkspaceByProjectId: vi.fn(),
  findAcceptanceCriterionById: vi.fn(),
  createRequirementAcceptanceCriterion: vi.fn(),
  updateRequirementAcceptanceCriterion: vi.fn(),
  upsertRequirementQualityAnalysis: vi.fn(),
  createRequirementHistoryEvent: vi.fn(),
  createRequirementAiSuggestions: vi.fn(),
  findPendingRequirementAiSuggestions: vi.fn(),
  dismissRequirementAiSuggestion: vi.fn(),
  findRequirementManualHistoryEvents: vi.fn(),
  findRequirementAssistantHistoryEvents: vi.fn(),
  findBusinessRequirementCodes: vi.fn(),
  createBusinessRequirement: vi.fn(),
  updateBusinessRequirementTitle: vi.fn(),
  updateBusinessRequirementCategory: vi.fn(),
  findBusinessRequirementsWorkspaceByProjectId: vi.fn(),
  findBusinessRequirementById: vi.fn(),
  upsertBusinessRequirementQualityAnalysis: vi.fn(),
};

const aiServiceMock = {
  analyzeBusinessRequirementQuality: vi.fn(),
  analyzeRequirementQuality: vi.fn(),
  analyzeProjectRequirementSetQuality: vi.fn(),
  askBusinessRequirementsAssistant: vi.fn(),
  generateRequirementShortTitle: vi.fn(),
  streamRequirementShortTitle: vi.fn(),
  suggestRequirementStructure: vi.fn(),
  suggestRequirementCorrection: vi.fn(),
  suggestBusinessRequirementCategory: vi.fn(),
};

vi.mock('#/server/repositories/projects.repository', () => projectRepoMock);
vi.mock('#/server/services/storage.service', () => ({
  uploadBytesToGcs: vi.fn(),
}));
vi.mock('#/server/services/ai.service', () => aiServiceMock);

let createProjectRequirement: typeof createProjectRequirementType;
let createBusinessRequirement: typeof createBusinessRequirementType;
let createRequirementAcceptanceCriterion: typeof createRequirementAcceptanceCriterionType;
let updateProjectRequirement: typeof updateProjectRequirementType;
let updateRequirementAcceptanceCriterion: typeof updateRequirementAcceptanceCriterionType;
let getRequirementHistory: typeof getRequirementHistoryType;
let streamRequirementPostCreate: typeof streamRequirementPostCreateType;

const ids = {
  user: 'c123456789012345678901234',
  project: 'c123456789012345678901235',
  module: 'c123456789012345678901236',
  requirement: 'c123456789012345678901237',
  criterion: 'c123456789012345678901238',
  destinationSubmodule: 'c123456789012345678901239',
  rootModule: 'c123456789012345678901240',
};

function buildBusinessRequirement() {
  return {
    id: 'c123456789012345678901241',
    code: 'RB-01',
    title: 'Titulo generado',
    description: 'El negocio necesita controlar el acceso al sistema.',
    version: 1,
    priority: null,
    risk: null,
    state: RequirementState.PROPOSED,
    categoryId: null,
    categoryLabel: null,
    sourceTypeId: null,
    sourceTypeLabel: null,
    scopeAreaIds: [],
    scopeLabels: [],
    derivedRequirementSummaries: [],
    qualityAnalysis: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

function buildRequirement(overrides: Partial<Awaited<ReturnType<typeof createProjectRequirementType>>> = {}) {
  return {
    id: ids.requirement,
    code: 'RF-01',
    title: 'Inicio de sesion',
    description: 'El sistema permite iniciar sesion.',
    moduleId: ids.module,
    parentModuleId: null,
    type: 'Funcional',
    level: 'Software',
    priority: 'Media',
    risk: 'Medio',
    difficulty: 'Media',
    state: 'Propuesto',
    version: 1,
    derivedFromBusinessRequirementId: null,
    parentRequirementId: null,
    childRequirementIds: [],
    relatedRequirementIds: [],
    relations: [],
    acceptanceCriteria: [{ id: ids.criterion, code: 'CA-01', text: 'Valida credenciales.' }],
    justification: 'Permite acceso controlado.',
    qualityStatus: {
      verified: true,
      issues: [],
      summary: 'Completo',
      score: 5,
      state: 'ready' as const,
    },
    qualityAnalysis: null,
    aiSuggestions: [],
    historySummary: 'Historial',
    ...overrides,
  };
}

beforeAll(async () => {
  ({
    createProjectRequirement,
    createBusinessRequirement,
    createRequirementAcceptanceCriterion,
    updateProjectRequirement,
    updateRequirementAcceptanceCriterion,
    getRequirementHistory,
    streamRequirementPostCreate,
  } = await import('./project.service'));
});

beforeEach(() => {
  vi.clearAllMocks();
  projectRepoMock.findById.mockResolvedValue({ id: ids.project, ownerId: ids.user, deletedAt: null });
  projectRepoMock.touchProject.mockResolvedValue({ id: ids.project, updatedAt: new Date() });
  projectRepoMock.findProjectModuleById.mockResolvedValue({ id: ids.module, parentId: 'root-module', name: 'Acceso' });
  projectRepoMock.findRequirementById.mockResolvedValue({
    id: ids.requirement,
    projectId: ids.project,
    moduleId: ids.module,
    derivedFromRequirementId: null,
  });
  aiServiceMock.generateRequirementShortTitle.mockResolvedValue('Titulo generado');
  aiServiceMock.streamRequirementShortTitle.mockImplementation(async (_input, onDelta) => {
    await onDelta?.({ delta: 'Titulo ', title: 'Titulo' });
    await onDelta?.({ delta: 'generado', title: 'Titulo generado' });
    return 'Titulo generado';
  });
  aiServiceMock.suggestBusinessRequirementCategory.mockResolvedValue({ categoryCode: null });
  aiServiceMock.analyzeRequirementQuality.mockResolvedValue({
    overallScore: 5,
    isPassing: true,
    summary: 'Completo',
    attributes: [],
  });
  aiServiceMock.analyzeBusinessRequirementQuality.mockResolvedValue({
    overallScore: 5,
    isPassing: true,
    summary: 'Completo',
    attributes: [],
  });
  aiServiceMock.suggestRequirementStructure.mockResolvedValue({
    relationSuggestions: [],
    groupingSuggestions: [],
  });
  projectRepoMock.findPendingRequirementAiSuggestions.mockResolvedValue([]);
  projectRepoMock.createRequirementAiSuggestions.mockResolvedValue([]);
});

describe('project requirement history service', () => {
  it('registers a manual history event when a requirement is created', async () => {
    const requirement = buildRequirement();
    projectRepoMock.findRequirementCodes.mockResolvedValue([]);
    projectRepoMock.createProjectRequirement.mockResolvedValue({ id: ids.requirement });
    projectRepoMock.findWorkspaceRequirementById.mockResolvedValue(requirement);

    await createProjectRequirement(
      ids.user,
      {
        projectId: ids.project,
        moduleId: ids.module,
        input: {
          title: requirement.title,
          description: requirement.description,
          type: 'Funcional',
          level: 'Software',
          priority: 'Media',
          risk: 'Medio',
          difficulty: 'Media',
          status: 'Propuesto',
          derivedFromBusinessRequirementId: null,
          derivedFromRequirementId: null,
          justification: requirement.justification,
        },
      },
      { analyzeQuality: false },
    );

    expect(projectRepoMock.createRequirementHistoryEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        operationType: 'requirement.create',
        requirementId: ids.requirement,
        userId: ids.user,
        afterJson: expect.objectContaining({
          code: 'RF-01',
          version: 1,
          acceptanceCriteria: [{ code: 'CA-01', text: 'Valida credenciales.' }],
        }),
      }),
    );
  });

  it('creates a manual requirement without waiting for generated title', async () => {
    const requirement = buildRequirement({ title: 'Sin título' });
    projectRepoMock.findRequirementCodes.mockResolvedValue([]);
    projectRepoMock.createProjectRequirement.mockResolvedValue({ id: ids.requirement });
    projectRepoMock.findWorkspaceRequirementById.mockResolvedValue(requirement);

    await createProjectRequirement(
      ids.user,
      {
        projectId: ids.project,
        moduleId: ids.module,
        input: {
          title: null,
          description: requirement.description,
          type: 'Funcional',
          level: 'Software',
          priority: 'Media',
          risk: 'Medio',
          difficulty: 'Media',
          status: 'Propuesto',
          derivedFromBusinessRequirementId: null,
          derivedFromRequirementId: null,
          justification: requirement.justification,
        },
      },
      { analyzeQuality: false },
    );

    expect(aiServiceMock.generateRequirementShortTitle).not.toHaveBeenCalled();
    expect(projectRepoMock.createProjectRequirement).toHaveBeenCalledWith(
      ids.project,
      'RF-01',
      expect.objectContaining({
        title: null,
      }),
    );
  });

  it('creates a manual business requirement without waiting for generated title', async () => {
    const businessRequirement = { ...buildBusinessRequirement(), title: null };
    projectRepoMock.findBusinessRequirementCodes.mockResolvedValue([]);
    projectRepoMock.createBusinessRequirement.mockResolvedValue({ id: businessRequirement.id });
    projectRepoMock.findBusinessRequirementsWorkspaceByProjectId.mockResolvedValue({
      businessRequirements: [businessRequirement],
      requirementSetQualityAnalysis: null,
    });

    await createBusinessRequirement(ids.user, {
      projectId: ids.project,
      input: {
        title: null,
        description: businessRequirement.description,
        priority: null,
        risk: null,
        categoryId: null,
        sourceTypeId: null,
        state: RequirementState.PROPOSED,
      },
    });

    expect(aiServiceMock.generateRequirementShortTitle).not.toHaveBeenCalled();
    expect(projectRepoMock.createBusinessRequirement).toHaveBeenCalledWith(
      ids.project,
      'RB-01',
      expect.objectContaining({
        title: null,
      }),
      null,
    );
  });

  it('streams generated title and quality analysis after requirement creation', async () => {
    const initialRequirement = buildRequirement({ title: 'Sin título', qualityAnalysis: null });
    const titledRequirement = buildRequirement({ title: 'Titulo generado', qualityAnalysis: null });
    projectRepoMock.findWorkspaceRequirementById
      .mockResolvedValueOnce(initialRequirement)
      .mockResolvedValueOnce(titledRequirement)
      .mockResolvedValueOnce(titledRequirement);
    projectRepoMock.updateProjectRequirementTitle.mockResolvedValue({ count: 1 });
    projectRepoMock.upsertRequirementQualityAnalysis.mockResolvedValue({ id: 'analysis-id' });
    const events: Array<{ event: string; data: unknown }> = [];

    await streamRequirementPostCreate(
      ids.user,
      {
        projectId: ids.project,
        target: 'requirement',
        requirementId: ids.requirement,
        generateTitle: true,
      },
      (event, data) => {
        events.push({ event, data });
      },
    );

    expect(events.map((item) => item.event)).toEqual([
      'title-start',
      'title-delta',
      'title-delta',
      'title-done',
      'quality-start',
      'quality-done',
      'done',
    ]);
    expect(aiServiceMock.streamRequirementShortTitle).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'requirement',
        description: initialRequirement.description,
        moduleName: 'Acceso',
      }),
      expect.any(Function),
      expect.objectContaining({ signal: undefined }),
    );
    expect(projectRepoMock.updateProjectRequirementTitle).toHaveBeenCalledWith(
      ids.project,
      ids.requirement,
      'Titulo generado',
    );
    expect(aiServiceMock.analyzeRequirementQuality).toHaveBeenCalledWith({
      projectId: ids.project,
      requirementId: ids.requirement,
    });
  });

  it('streams pending IA suggestions after normal requirement creation when requested', async () => {
    const requirement = buildRequirement({ title: 'Inicio de sesion', qualityAnalysis: null });
    const relatedRequirement = buildRequirement({
      id: 'c123456789012345678901250',
      code: 'RF-02',
      title: 'Validar credenciales',
      description: 'El sistema valida credenciales activas.',
    });
    const requirementWithSuggestions = buildRequirement({
      aiSuggestions: [
        {
          id: 'c123456789012345678901251',
          kind: 'RELATION',
          status: 'PENDING',
          title: 'Relacion sugerida',
          message: 'Revisar relacion con RF-02.',
          fingerprint: 'relation:fingerprint',
          details: null,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        },
      ],
    });
    projectRepoMock.findWorkspaceRequirementById
      .mockResolvedValueOnce(requirement)
      .mockResolvedValueOnce(requirement)
      .mockResolvedValueOnce(requirementWithSuggestions);
    projectRepoMock.upsertRequirementQualityAnalysis.mockResolvedValue({ id: 'analysis-id' });
    projectRepoMock.findModulesWorkspaceByProjectId.mockResolvedValue({
      modules: [],
      requirements: [requirement, relatedRequirement],
    });
    aiServiceMock.suggestRequirementStructure.mockResolvedValue({
      relationSuggestions: [
        {
          targetRequirementId: relatedRequirement.id,
          direction: 'outgoing',
          relationType: 'RELATES_TO',
          title: 'Relacion sugerida',
          message: 'Revisar relacion con RF-02.',
          rationale: 'Comparten el flujo de autenticacion.',
        },
      ],
      groupingSuggestions: [],
    });
    const events: Array<{ event: string; data: unknown }> = [];

    await streamRequirementPostCreate(
      ids.user,
      {
        projectId: ids.project,
        target: 'requirement',
        requirementId: ids.requirement,
        generateTitle: false,
        suggestStructure: true,
      },
      (event, data) => {
        events.push({ event, data });
      },
    );

    expect(events.map((item) => item.event)).toEqual([
      'quality-start',
      'quality-done',
      'suggestions-start',
      'suggestions-done',
      'done',
    ]);
    expect(aiServiceMock.suggestRequirementStructure).toHaveBeenCalledWith({
      projectId: ids.project,
      requirementId: ids.requirement,
    });
    expect(projectRepoMock.createRequirementAiSuggestions).toHaveBeenCalledWith(ids.project, ids.requirement, [
      expect.objectContaining({
        kind: 'RELATION',
        fingerprint: `relation:${ids.requirement}:${relatedRequirement.id}:RELATES_TO`,
      }),
    ]);
  });

  it('streams business requirement quality without regenerating an existing title', async () => {
    const businessRequirement = buildBusinessRequirement();
    projectRepoMock.findBusinessRequirementById.mockResolvedValue(businessRequirement);
    projectRepoMock.findBusinessRequirementsWorkspaceByProjectId.mockResolvedValue({
      businessRequirements: [businessRequirement],
      requirementSetQualityAnalysis: null,
    });
    projectRepoMock.upsertBusinessRequirementQualityAnalysis.mockResolvedValue({ id: 'business-analysis-id' });
    const events: Array<{ event: string; data: unknown }> = [];

    await streamRequirementPostCreate(
      ids.user,
      {
        projectId: ids.project,
        target: 'businessRequirement',
        businessRequirementId: businessRequirement.id,
        generateTitle: false,
      },
      (event, data) => {
        events.push({ event, data });
      },
    );

    expect(events.map((item) => item.event)).toEqual(['quality-start', 'quality-done', 'done']);
    expect(aiServiceMock.streamRequirementShortTitle).not.toHaveBeenCalled();
    expect(aiServiceMock.analyzeBusinessRequirementQuality).toHaveBeenCalledWith({
      projectId: ids.project,
      businessRequirementId: businessRequirement.id,
    });
    expect(aiServiceMock.suggestRequirementStructure).not.toHaveBeenCalled();
  });

  it('registers changed fields when a requirement is updated', async () => {
    const before = buildRequirement();
    const after = buildRequirement({ description: 'El sistema permite iniciar sesion con credenciales validas.' });
    projectRepoMock.findWorkspaceRequirementById.mockResolvedValueOnce(before).mockResolvedValueOnce(after);
    projectRepoMock.updateProjectRequirement.mockResolvedValue(undefined);

    await updateProjectRequirement(ids.user, {
      projectId: ids.project,
      requirementId: ids.requirement,
      input: {
        title: after.title,
        description: after.description,
        type: 'Funcional',
        level: 'Software',
        priority: 'Media',
        risk: 'Medio',
        difficulty: 'Media',
        status: 'Propuesto',
        derivedFromBusinessRequirementId: null,
        derivedFromRequirementId: null,
        justification: after.justification,
      },
    });

    expect(projectRepoMock.createRequirementHistoryEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        operationType: 'requirement.update',
        changedFields: ['description'],
      }),
    );
  });

  it('does not register a manual event when there are no comparable changes', async () => {
    const requirement = buildRequirement();
    projectRepoMock.findWorkspaceRequirementById.mockResolvedValueOnce(requirement).mockResolvedValueOnce(requirement);
    projectRepoMock.updateProjectRequirement.mockResolvedValue(undefined);

    await updateProjectRequirement(ids.user, {
      projectId: ids.project,
      requirementId: ids.requirement,
      input: {
        title: requirement.title,
        description: requirement.description,
        type: 'Funcional',
        level: 'Software',
        priority: 'Media',
        risk: 'Medio',
        difficulty: 'Media',
        status: 'Propuesto',
        derivedFromBusinessRequirementId: null,
        derivedFromRequirementId: null,
        justification: requirement.justification,
      },
    });

    expect(projectRepoMock.createRequirementHistoryEvent).not.toHaveBeenCalled();
  });

  it('accepts moving a requirement to another submodule', async () => {
    const before = buildRequirement();
    const after = buildRequirement({
      moduleId: ids.destinationSubmodule,
      parentModuleId: ids.rootModule,
    });
    projectRepoMock.findProjectModuleById.mockResolvedValueOnce({
      id: ids.destinationSubmodule,
      parentId: ids.rootModule,
    });
    projectRepoMock.findWorkspaceRequirementById.mockResolvedValueOnce(before).mockResolvedValueOnce(after);
    projectRepoMock.updateProjectRequirement.mockResolvedValue(undefined);

    const updated = await updateProjectRequirement(ids.user, {
      projectId: ids.project,
      requirementId: ids.requirement,
      moduleId: ids.destinationSubmodule,
      input: {
        title: before.title,
        description: before.description,
        type: 'Funcional',
        level: 'Software',
        priority: 'Media',
        risk: 'Medio',
        difficulty: 'Media',
        status: 'Propuesto',
        derivedFromBusinessRequirementId: null,
        derivedFromRequirementId: null,
        justification: before.justification,
      },
    });

    expect(updated.moduleId).toBe(ids.destinationSubmodule);
    expect(projectRepoMock.findProjectModuleById).toHaveBeenCalledWith(ids.project, ids.destinationSubmodule);
    expect(projectRepoMock.updateProjectRequirement).toHaveBeenCalledWith(
      ids.project,
      ids.requirement,
      expect.objectContaining({
        description: before.description,
        moduleId: ids.destinationSubmodule,
      }),
      undefined,
    );
  });

  it('rejects moving a requirement to a root module', async () => {
    const before = buildRequirement();
    projectRepoMock.findProjectModuleById.mockResolvedValueOnce({
      id: ids.rootModule,
      parentId: null,
    });

    await expect(
      updateProjectRequirement(ids.user, {
        projectId: ids.project,
        requirementId: ids.requirement,
        moduleId: ids.rootModule,
        input: {
          title: before.title,
          description: before.description,
          type: 'Funcional',
          level: 'Software',
          priority: 'Media',
          risk: 'Medio',
          difficulty: 'Media',
          status: 'Propuesto',
          derivedFromBusinessRequirementId: null,
          derivedFromRequirementId: null,
          justification: before.justification,
        },
      }),
    ).rejects.toThrow('moverse dentro');

    expect(projectRepoMock.updateProjectRequirement).not.toHaveBeenCalled();
  });

  it('registers criterion text edits', async () => {
    const before = buildRequirement();
    const after = buildRequirement({
      acceptanceCriteria: [{ id: ids.criterion, code: 'CA-01', text: 'Debe validar credenciales activas.' }],
    });
    projectRepoMock.findAcceptanceCriterionById.mockResolvedValue({
      id: ids.criterion,
      requirementId: ids.requirement,
    });
    projectRepoMock.findWorkspaceRequirementById.mockResolvedValueOnce(before).mockResolvedValueOnce(after);
    projectRepoMock.updateRequirementAcceptanceCriterion.mockResolvedValue(undefined);

    await updateRequirementAcceptanceCriterion(ids.user, {
      projectId: ids.project,
      requirementId: ids.requirement,
      criterionId: ids.criterion,
      text: 'Debe validar credenciales activas.',
    });

    expect(projectRepoMock.createRequirementHistoryEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        operationType: 'acceptanceCriterion.update',
        changedFields: ['criterionText'],
        beforeJson: expect.objectContaining({
          acceptanceCriteria: [{ code: 'CA-01', text: 'Valida credenciales.' }],
        }),
        afterJson: expect.objectContaining({
          acceptanceCriteria: [{ code: 'CA-01', text: 'Debe validar credenciales activas.' }],
        }),
      }),
    );
  });

  it('registers criterion creation', async () => {
    const after = buildRequirement({
      acceptanceCriteria: [
        { id: ids.criterion, code: 'CA-01', text: 'Valida credenciales.' },
        { id: 'c123456789012345678901239', code: 'CA-02', text: '' },
      ],
    });
    projectRepoMock.createRequirementAcceptanceCriterion.mockResolvedValue({ id: 'c123456789012345678901239' });
    projectRepoMock.findWorkspaceRequirementById.mockResolvedValue(after);

    await createRequirementAcceptanceCriterion(ids.user, {
      projectId: ids.project,
      requirementId: ids.requirement,
    });

    expect(projectRepoMock.createRequirementHistoryEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        operationType: 'acceptanceCriterion.create',
        changedFields: ['criterionCode', 'criterionText'],
        afterJson: expect.objectContaining({
          acceptanceCriteria: [
            { code: 'CA-01', text: 'Valida credenciales.' },
            { code: 'CA-02', text: '' },
          ],
        }),
      }),
    );
  });

  it('combines manual and assistant events by descending date', async () => {
    projectRepoMock.findRequirementManualHistoryEvents.mockResolvedValue([
      {
        id: 'manual-1',
        source: 'MANUAL',
        operationType: 'requirement.update',
        title: 'Manual',
        summary: 'Cambio manual',
        beforeJson: { description: 'Antes' },
        afterJson: { description: 'Despues' },
        changedFields: ['description'],
        createdAt: new Date('2026-04-29T10:00:00.000Z'),
        user: { name: 'Analista', email: 'analista@example.com' },
      },
    ]);
    projectRepoMock.findRequirementAssistantHistoryEvents.mockResolvedValue([
      {
        id: 'assistant-1',
        operationType: 'requirement.update',
        entityType: 'requirement',
        entityId: ids.requirement,
        title: 'Asistente',
        summary: 'Cambio asistido',
        operation: { type: 'requirement.update', requirementId: ids.requirement },
        beforeJson: { description: 'Anterior' },
        afterJson: { description: 'Posterior' },
        createdAt: new Date('2026-04-29T09:00:00.000Z'),
        updatedAt: new Date('2026-04-29T11:00:00.000Z'),
        actionLogs: [
          {
            createdAt: new Date('2026-04-29T11:00:00.000Z'),
            user: { name: 'Analista', email: 'analista@example.com' },
          },
        ],
      },
    ]);

    const history = await getRequirementHistory(ids.user, {
      projectId: ids.project,
      requirementId: ids.requirement,
    });

    expect(history.map((event) => event.id)).toEqual(['assistant:assistant-1', 'manual-1']);
    expect(history[0]?.snapshot).toMatchObject({ description: 'Posterior' });
    expect(history[1]?.snapshot).toMatchObject({ description: 'Despues' });
  });
});
