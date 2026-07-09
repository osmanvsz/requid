import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectInitialDataStage, ProjectInitialDataStatus } from '#/generated/prisma/client';
import type {
  ensureProjectInitialData as ensureProjectInitialDataType,
  completeProjectClarifyingQuestions as completeProjectClarifyingQuestionsType,
  getProjectInitialDataStatus as getProjectInitialDataStatusType,
  rerunProjectInitialData as rerunProjectInitialDataType,
  resetProjectGeneratedWorkspaceData as resetProjectGeneratedWorkspaceDataType,
  skipProjectInitialData as skipProjectInitialDataType,
} from './project-initial-data.service';

const projectRepoMock = {
  findProjectInitialDataAccess: vi.fn(),
  findProjectInitialDataStatus: vi.fn(),
  findProjectClarifyingQuestions: vi.fn(),
  claimProjectInitialDataClarificationGeneration: vi.fn(),
  persistProjectInitialClarifyingQuestions: vi.fn(),
  markProjectInitialDataClarificationsCompleted: vi.fn(),
  completeProjectInitialClarifications: vi.fn(),
  claimProjectInitialDataGeneration: vi.fn(),
  hasProjectInitialDataContent: vi.fn(),
  findLatestProjectImportFile: vi.fn(),
  persistProjectInitialData: vi.fn(),
  updateProjectInitialDataStage: vi.fn(),
  markProjectInitialDataGenerated: vi.fn(),
  markProjectInitialDataFailed: vi.fn(),
  markProjectInitialDataSkipped: vi.fn(),
  resetProjectGeneratedWorkspaceData: vi.fn(),
};

const aiServiceMock = {
  generateClarifyingQuestionsForProject: vi.fn(),
  generateInitialProjectData: vi.fn(),
};

vi.mock('#/server/repositories/projects.repository', () => projectRepoMock);
vi.mock('#/server/services/ai.service', () => aiServiceMock);
vi.mock('#/server/services/storage.service', () => ({
  downloadBytesFromGcs: vi.fn(),
}));
vi.mock('#/server/services/pdf.service', () => ({
  extractTextFromPdfBuffer: vi.fn(),
}));

let ensureProjectInitialData: typeof ensureProjectInitialDataType;
let completeProjectClarifyingQuestions: typeof completeProjectClarifyingQuestionsType;
let getProjectInitialDataStatus: typeof getProjectInitialDataStatusType;
let rerunProjectInitialData: typeof rerunProjectInitialDataType;
let resetProjectGeneratedWorkspaceData: typeof resetProjectGeneratedWorkspaceDataType;
let skipProjectInitialData: typeof skipProjectInitialDataType;

const userId = 'user-1';
const projectId = 'c123456789012345678901234';
const startedAt = new Date('2026-05-11T12:00:00.000Z');

const testStageProgress: Record<ProjectInitialDataStage, number> = {
  [ProjectInitialDataStage.IDLE]: 0,
  [ProjectInitialDataStage.GENERATING_CLARIFYING_QUESTIONS]: 12,
  [ProjectInitialDataStage.AWAITING_CLARIFICATION]: 18,
  [ProjectInitialDataStage.CLARIFICATION_COMPLETE]: 18,
  [ProjectInitialDataStage.CHECKING_EXISTING_CONTENT]: 10,
  [ProjectInitialDataStage.READING_PDF]: 20,
  [ProjectInitialDataStage.BUILDING_CONTEXT]: 35,
  [ProjectInitialDataStage.GENERATING_INITIAL_DATA]: 55,
  [ProjectInitialDataStage.PERSISTING_INITIAL_DATA]: 82,
  [ProjectInitialDataStage.FINALIZING]: 95,
  [ProjectInitialDataStage.DONE]: 100,
  [ProjectInitialDataStage.FAILED]: 100,
  [ProjectInitialDataStage.SKIPPED]: 100,
};

beforeAll(async () => {
  ({
    ensureProjectInitialData,
    completeProjectClarifyingQuestions,
    getProjectInitialDataStatus,
    rerunProjectInitialData,
    resetProjectGeneratedWorkspaceData,
    skipProjectInitialData,
  } = await import('./project-initial-data.service'));
});

function projectAccess(
  status: ProjectInitialDataStatus,
  error: string | null = null,
  stage: ProjectInitialDataStage = ProjectInitialDataStage.IDLE,
  clarificationsCompletedAt: Date | null = startedAt,
) {
  return {
    id: projectId,
    ownerId: userId,
    deletedAt: null,
    initialDataStatus: status,
    initialDataStage: stage,
    initialDataStageMessage: null,
    initialDataProgress: testStageProgress[stage],
    initialDataStageUpdatedAt: null,
    initialDataError: error,
    initialDataStartedAt: null,
    initialDataGeneratedAt: null,
    initialDataClarificationsCompletedAt: clarificationsCompletedAt,
  };
}

describe('ensureProjectInitialData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    projectRepoMock.findProjectInitialDataAccess.mockResolvedValue(projectAccess(ProjectInitialDataStatus.PENDING));
    projectRepoMock.findProjectClarifyingQuestions.mockResolvedValue([]);
    projectRepoMock.claimProjectInitialDataClarificationGeneration.mockResolvedValue(true);
    projectRepoMock.persistProjectInitialClarifyingQuestions.mockResolvedValue(null);
    projectRepoMock.markProjectInitialDataClarificationsCompleted.mockResolvedValue(null);
    projectRepoMock.completeProjectInitialClarifications.mockResolvedValue(
      projectAccess(ProjectInitialDataStatus.PENDING, null, ProjectInitialDataStage.CLARIFICATION_COMPLETE),
    );
    projectRepoMock.claimProjectInitialDataGeneration.mockResolvedValue(true);
    projectRepoMock.hasProjectInitialDataContent.mockResolvedValue(false);
    projectRepoMock.findLatestProjectImportFile.mockResolvedValue(null);
    projectRepoMock.persistProjectInitialData.mockResolvedValue(undefined);
    projectRepoMock.updateProjectInitialDataStage.mockResolvedValue(true);
    projectRepoMock.markProjectInitialDataGenerated.mockResolvedValue(null);
    projectRepoMock.markProjectInitialDataFailed.mockResolvedValue(null);
    projectRepoMock.markProjectInitialDataSkipped.mockResolvedValue(null);
    aiServiceMock.generateClarifyingQuestionsForProject.mockResolvedValue([]);
    aiServiceMock.generateInitialProjectData.mockResolvedValue({ generated: true });
  });

  it('returns without generating when the project is already generated', async () => {
    projectRepoMock.findProjectInitialDataAccess.mockResolvedValue(
      projectAccess(ProjectInitialDataStatus.GENERATED, 'Advertencia previa.'),
    );

    const result = await ensureProjectInitialData(userId, { projectId });

    expect(result).toEqual({
      status: ProjectInitialDataStatus.GENERATED,
      generated: false,
      warnings: ['Advertencia previa.'],
    });
    expect(projectRepoMock.claimProjectInitialDataGeneration).not.toHaveBeenCalled();
    expect(aiServiceMock.generateInitialProjectData).not.toHaveBeenCalled();
  });

  it('returns without generating when the project was skipped', async () => {
    projectRepoMock.findProjectInitialDataAccess.mockResolvedValue(projectAccess(ProjectInitialDataStatus.SKIPPED));

    const result = await ensureProjectInitialData(userId, { projectId });

    expect(result.status).toBe(ProjectInitialDataStatus.SKIPPED);
    expect(projectRepoMock.claimProjectInitialDataGeneration).not.toHaveBeenCalled();
    expect(aiServiceMock.generateInitialProjectData).not.toHaveBeenCalled();
  });

  it('claims, generates, persists, and marks the project as generated', async () => {
    const generatedPayload = {
      glossaryTerms: [],
      businessRequirements: [],
      modules: [],
      requirements: [],
    };
    aiServiceMock.generateInitialProjectData.mockResolvedValue(generatedPayload);

    const result = await ensureProjectInitialData(userId, { projectId }, { now: () => startedAt });

    expect(projectRepoMock.claimProjectInitialDataGeneration).toHaveBeenCalledWith(
      projectId,
      new Date('2026-05-11T11:50:00.000Z'),
      startedAt,
    );
    expect(projectRepoMock.persistProjectInitialData).toHaveBeenCalledWith(
      projectId,
      generatedPayload,
      startedAt,
      expect.any(String),
    );
    expect(projectRepoMock.updateProjectInitialDataStage).toHaveBeenCalledWith(
      projectId,
      {
        stage: ProjectInitialDataStage.READING_PDF,
        message: 'Leyendo PDF importado...',
        progress: 20,
      },
      startedAt,
    );
    expect(projectRepoMock.markProjectInitialDataGenerated).toHaveBeenCalledWith(projectId, null, startedAt);
    expect(result).toEqual({
      status: ProjectInitialDataStatus.GENERATED,
      generated: true,
      warnings: [],
    });
  });

  it('marks the project as failed when generation fails', async () => {
    aiServiceMock.generateInitialProjectData.mockRejectedValue(new Error('modelo no disponible'));

    await expect(ensureProjectInitialData(userId, { projectId }, { now: () => startedAt })).rejects.toThrow(
      'modelo no disponible',
    );

    expect(projectRepoMock.markProjectInitialDataFailed).toHaveBeenCalledWith(
      projectId,
      'modelo no disponible',
      startedAt,
    );
  });

  it('waits for a concurrent generation when it cannot claim the project', async () => {
    projectRepoMock.claimProjectInitialDataGeneration.mockResolvedValue(false);
    projectRepoMock.findProjectInitialDataStatus.mockResolvedValue({
      id: projectId,
      initialDataStatus: ProjectInitialDataStatus.GENERATED,
      initialDataStage: ProjectInitialDataStage.DONE,
      initialDataStageMessage: 'Base inicial lista.',
      initialDataProgress: 100,
      initialDataStageUpdatedAt: null,
      initialDataError: null,
      initialDataStartedAt: null,
      initialDataGeneratedAt: new Date(),
    });

    const result = await ensureProjectInitialData(userId, { projectId }, { waitFn: async () => undefined });

    expect(result.status).toBe(ProjectInitialDataStatus.GENERATED);
    expect(aiServiceMock.generateInitialProjectData).not.toHaveBeenCalled();
  });

  it('skips generation when the project already has initial content', async () => {
    projectRepoMock.hasProjectInitialDataContent.mockResolvedValue(true);

    const result = await ensureProjectInitialData(userId, { projectId }, { now: () => startedAt });

    expect(projectRepoMock.markProjectInitialDataSkipped).toHaveBeenCalledWith(projectId);
    expect(aiServiceMock.generateInitialProjectData).not.toHaveBeenCalled();
    expect(result.status).toBe(ProjectInitialDataStatus.SKIPPED);
  });

  it('generates clarifying questions first and waits for answers on first access', async () => {
    projectRepoMock.findProjectInitialDataAccess.mockResolvedValue(
      projectAccess(ProjectInitialDataStatus.PENDING, null, ProjectInitialDataStage.IDLE, null),
    );
    aiServiceMock.generateClarifyingQuestionsForProject.mockResolvedValue([
      {
        id: 'scope',
        question: 'Que alcance debe priorizarse?',
        kind: 'singleChoice',
        options: [
          { id: 'sales', label: 'Ventas' },
          { id: 'ops', label: 'Operaciones' },
        ],
      },
    ]);

    const result = await ensureProjectInitialData(userId, { projectId }, { now: () => startedAt });

    expect(projectRepoMock.claimProjectInitialDataClarificationGeneration).toHaveBeenCalledWith(
      projectId,
      new Date('2026-05-11T11:50:00.000Z'),
      startedAt,
    );
    expect(projectRepoMock.persistProjectInitialClarifyingQuestions).toHaveBeenCalledWith(
      projectId,
      expect.arrayContaining([expect.objectContaining({ id: 'scope' })]),
      startedAt,
    );
    expect(projectRepoMock.claimProjectInitialDataGeneration).not.toHaveBeenCalled();
    expect(aiServiceMock.generateInitialProjectData).not.toHaveBeenCalled();
    expect(result.status).toBe(ProjectInitialDataStatus.CLARIFYING);
  });

  it('continues directly to initial data generation when no clarifying questions are returned', async () => {
    const generatedPayload = {
      glossaryTerms: [],
      businessRequirements: [],
      modules: [],
      requirements: [],
    };
    projectRepoMock.findProjectInitialDataAccess.mockResolvedValue(
      projectAccess(ProjectInitialDataStatus.PENDING, null, ProjectInitialDataStage.IDLE, null),
    );
    aiServiceMock.generateClarifyingQuestionsForProject.mockResolvedValue([]);
    aiServiceMock.generateInitialProjectData.mockResolvedValue(generatedPayload);

    const result = await ensureProjectInitialData(userId, { projectId }, { now: () => startedAt });

    expect(projectRepoMock.markProjectInitialDataClarificationsCompleted).toHaveBeenCalledWith(projectId);
    expect(projectRepoMock.claimProjectInitialDataGeneration).toHaveBeenCalled();
    expect(projectRepoMock.persistProjectInitialData).toHaveBeenCalledWith(
      projectId,
      generatedPayload,
      startedAt,
      expect.any(String),
    );
    expect(result.status).toBe(ProjectInitialDataStatus.GENERATED);
  });

  it('tries clarifying question generation three times and then falls back to initial data generation', async () => {
    const generatedPayload = {
      glossaryTerms: [],
      businessRequirements: [],
      modules: [],
      requirements: [],
    };
    projectRepoMock.findProjectInitialDataAccess.mockResolvedValue(
      projectAccess(ProjectInitialDataStatus.PENDING, null, ProjectInitialDataStage.IDLE, null),
    );
    aiServiceMock.generateClarifyingQuestionsForProject.mockRejectedValue(
      new Error('modelo temporalmente no disponible'),
    );
    aiServiceMock.generateInitialProjectData.mockResolvedValue(generatedPayload);

    const result = await ensureProjectInitialData(
      userId,
      { projectId },
      { now: () => startedAt, waitFn: async () => undefined },
    );

    expect(aiServiceMock.generateClarifyingQuestionsForProject).toHaveBeenCalledTimes(3);
    expect(projectRepoMock.markProjectInitialDataClarificationsCompleted).toHaveBeenCalledWith(projectId);
    expect(aiServiceMock.generateInitialProjectData).toHaveBeenCalled();
    expect(result.status).toBe(ProjectInitialDataStatus.GENERATED);
  });
});

describe('getProjectInitialDataStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    projectRepoMock.findProjectInitialDataAccess.mockResolvedValue(
      projectAccess(ProjectInitialDataStatus.GENERATING, null, ProjectInitialDataStage.GENERATING_INITIAL_DATA),
    );
  });

  it('returns the persisted initial data stage for the project', async () => {
    const result = await getProjectInitialDataStatus(userId, { projectId });

    expect(result).toMatchObject({
      status: ProjectInitialDataStatus.GENERATING,
      stage: ProjectInitialDataStage.GENERATING_INITIAL_DATA,
      stageMessage: 'Generando glosario, requerimientos de negocio, modulos y requerimientos...',
      progress: 55,
      error: null,
      warnings: [],
    });
  });
});

describe('completeProjectClarifyingQuestions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    projectRepoMock.findProjectInitialDataAccess.mockResolvedValue(
      projectAccess(ProjectInitialDataStatus.CLARIFYING, null, ProjectInitialDataStage.AWAITING_CLARIFICATION, null),
    );
    projectRepoMock.findProjectClarifyingQuestions.mockResolvedValue([
      {
        id: 'question-row-1',
        externalQuestionId: 'scope',
        question: 'Que alcance debe priorizarse?',
        kind: 'multiChoice',
        selectedOptionExternalId: null,
        selectedOptionExternalIds: [],
        freeTextAnswer: null,
        sortOrder: 1,
        options: [
          { id: 'option-row-1', externalOptionId: 'sales', label: 'Ventas', sortOrder: 1 },
          { id: 'option-row-2', externalOptionId: 'ops', label: 'Operaciones', sortOrder: 2 },
        ],
      },
    ]);
    projectRepoMock.completeProjectInitialClarifications.mockResolvedValue(
      projectAccess(ProjectInitialDataStatus.PENDING, null, ProjectInitialDataStage.CLARIFICATION_COMPLETE, startedAt),
    );
  });

  it('saves partial answers and marks clarifications complete', async () => {
    const result = await completeProjectClarifyingQuestions(userId, {
      projectId,
      answers: [{ questionId: 'scope', selectedOptionIds: ['sales'], freeText: '' }],
    });

    expect(projectRepoMock.completeProjectInitialClarifications).toHaveBeenCalledWith(projectId, [
      { questionId: 'scope', selectedOptionIds: ['sales'], freeText: '' },
    ]);
    expect(result.status).toBe(ProjectInitialDataStatus.PENDING);
    expect(result.stage).toBe(ProjectInitialDataStage.CLARIFICATION_COMPLETE);
  });

  it('allows continuing without answers', async () => {
    const result = await completeProjectClarifyingQuestions(userId, { projectId, answers: [] });

    expect(projectRepoMock.completeProjectInitialClarifications).toHaveBeenCalledWith(projectId, []);
    expect(result.status).toBe(ProjectInitialDataStatus.PENDING);
  });
});

describe('skipProjectInitialData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    projectRepoMock.findProjectInitialDataAccess.mockResolvedValue(projectAccess(ProjectInitialDataStatus.FAILED));
    projectRepoMock.markProjectInitialDataSkipped.mockResolvedValue(null);
  });

  it('marks a non-generated project as skipped', async () => {
    const result = await skipProjectInitialData(userId, { projectId });

    expect(projectRepoMock.markProjectInitialDataSkipped).toHaveBeenCalledWith(projectId);
    expect(result.status).toBe(ProjectInitialDataStatus.SKIPPED);
  });

  it('does not skip an already generated project', async () => {
    projectRepoMock.findProjectInitialDataAccess.mockResolvedValue(projectAccess(ProjectInitialDataStatus.GENERATED));

    const result = await skipProjectInitialData(userId, { projectId });

    expect(projectRepoMock.markProjectInitialDataSkipped).not.toHaveBeenCalled();
    expect(result.status).toBe(ProjectInitialDataStatus.GENERATED);
  });
});

describe('resetProjectGeneratedWorkspaceData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    projectRepoMock.findProjectInitialDataAccess.mockResolvedValue(projectAccess(ProjectInitialDataStatus.GENERATED));
    projectRepoMock.resetProjectGeneratedWorkspaceData.mockResolvedValue(null);
  });

  it('clears generated workspace data and leaves initial generation skipped', async () => {
    const result = await resetProjectGeneratedWorkspaceData(userId, { projectId });

    expect(projectRepoMock.resetProjectGeneratedWorkspaceData).toHaveBeenCalledWith(projectId, {
      status: ProjectInitialDataStatus.SKIPPED,
      stage: ProjectInitialDataStage.SKIPPED,
      message: 'Base inicial reiniciada. Puedes volver a ejecutar la generacion inicial.',
      progress: 100,
      generatedAt: null,
    });
    expect(result.status).toBe(ProjectInitialDataStatus.SKIPPED);
  });
});

describe('rerunProjectInitialData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    projectRepoMock.findProjectInitialDataAccess
      .mockResolvedValueOnce(projectAccess(ProjectInitialDataStatus.GENERATED))
      .mockResolvedValueOnce(projectAccess(ProjectInitialDataStatus.PENDING));
    projectRepoMock.resetProjectGeneratedWorkspaceData.mockResolvedValue(null);
    projectRepoMock.claimProjectInitialDataGeneration.mockResolvedValue(true);
    projectRepoMock.hasProjectInitialDataContent.mockResolvedValue(false);
    projectRepoMock.findLatestProjectImportFile.mockResolvedValue(null);
    projectRepoMock.persistProjectInitialData.mockResolvedValue(undefined);
    projectRepoMock.updateProjectInitialDataStage.mockResolvedValue(true);
    projectRepoMock.markProjectInitialDataGenerated.mockResolvedValue(null);
    projectRepoMock.markProjectInitialDataFailed.mockResolvedValue(null);
    aiServiceMock.generateInitialProjectData.mockResolvedValue({
      glossaryTerms: [],
      businessRequirements: [],
      modules: [],
      requirements: [],
    });
  });

  it('clears existing generated data and runs generation again', async () => {
    const result = await rerunProjectInitialData(userId, { projectId }, { now: () => startedAt });

    expect(projectRepoMock.resetProjectGeneratedWorkspaceData).toHaveBeenCalledWith(projectId, {
      status: ProjectInitialDataStatus.PENDING,
      stage: ProjectInitialDataStage.IDLE,
      message: 'Preparando base inicial del proyecto...',
      progress: 0,
      generatedAt: null,
    });
    expect(projectRepoMock.claimProjectInitialDataGeneration).toHaveBeenCalled();
    expect(aiServiceMock.generateInitialProjectData).toHaveBeenCalled();
    expect(result.status).toBe(ProjectInitialDataStatus.GENERATED);
  });
});
