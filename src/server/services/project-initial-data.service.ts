import { ProjectInitialDataStage, ProjectInitialDataStatus } from '#/generated/prisma/client';
import type {
  ClarifyingAnswerInput,
  ClarifyingQuestionInput,
  CompleteProjectClarifyingQuestionsInput,
  ProjectScopedInput,
} from '#/server/schemas/project.schema';
import type { EnsureProjectInitialDataResult, ProjectInitialDataStatusResult } from '#/server/schemas/ai.schema';
import * as projectRepo from '#/server/repositories/projects.repository';
import { generateClarifyingQuestionsForProject, generateInitialProjectData } from '#/server/services/ai.service';
import { scheduleProjectInitialDataQualityEvaluations } from '#/server/services/project.service';
import { extractTextFromPdfBuffer } from '#/server/services/pdf.service';
import { downloadBytesFromGcs } from '#/server/services/storage.service';
import { logServerError, logServerInfo } from '#/server/logging';

const defaultGenerationTimeoutMs = 5 * 60_000;
const defaultGenerationPollIntervalMs = 1_000;
const defaultGenerationStaleAfterMs = 10 * 60_000;
const defaultClarifyingQuestionMaxAttempts = 3;
const defaultClarifyingQuestionRetryDelaysMs = [600, 1_200];

type EnsureProjectInitialDataOptions = {
  waitFn?: (ms: number) => Promise<void>;
  now?: () => Date;
  timeoutMs?: number;
  pollIntervalMs?: number;
  staleAfterMs?: number;
  generateFn?: typeof generateInitialProjectData;
  generateClarifyingQuestionsFn?: typeof generateClarifyingQuestionsForProject;
  clarifyingQuestionMaxAttempts?: number;
};

const initialDataLogScope = 'project-initial-data';

const initialDataStageDetails: Record<ProjectInitialDataStage, { message: string; progress: number }> = {
  [ProjectInitialDataStage.IDLE]: {
    message: 'Preparando base inicial del proyecto...',
    progress: 0,
  },
  [ProjectInitialDataStage.GENERATING_CLARIFYING_QUESTIONS]: {
    message: 'Preparando preguntas aclaratorias...',
    progress: 12,
  },
  [ProjectInitialDataStage.AWAITING_CLARIFICATION]: {
    message: 'Responde las preguntas aclaratorias para mejorar la base inicial.',
    progress: 18,
  },
  [ProjectInitialDataStage.CLARIFICATION_COMPLETE]: {
    message: 'Aclaraciones completadas.',
    progress: 18,
  },
  [ProjectInitialDataStage.CHECKING_EXISTING_CONTENT]: {
    message: 'Revisando datos existentes...',
    progress: 10,
  },
  [ProjectInitialDataStage.READING_PDF]: {
    message: 'Leyendo PDF importado...',
    progress: 20,
  },
  [ProjectInitialDataStage.BUILDING_CONTEXT]: {
    message: 'Preparando contexto del proyecto...',
    progress: 35,
  },
  [ProjectInitialDataStage.GENERATING_INITIAL_DATA]: {
    message: 'Generando glosario, requerimientos de negocio, modulos y requerimientos...',
    progress: 55,
  },
  [ProjectInitialDataStage.PERSISTING_INITIAL_DATA]: {
    message: 'Guardando base inicial del proyecto...',
    progress: 82,
  },
  [ProjectInitialDataStage.FINALIZING]: {
    message: 'Actualizando workspace...',
    progress: 95,
  },
  [ProjectInitialDataStage.DONE]: {
    message: 'Base inicial lista.',
    progress: 100,
  },
  [ProjectInitialDataStage.FAILED]: {
    message: 'No se pudo preparar la base inicial.',
    progress: 100,
  },
  [ProjectInitialDataStage.SKIPPED]: {
    message: 'Generacion inicial omitida.',
    progress: 100,
  },
};

function createInitialDataTraceId(projectId: string) {
  return `pid-${projectId.slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function elapsedMs(startedAtMs: number) {
  return Date.now() - startedAtMs;
}

function logInitialData(event: string, dims: Record<string, unknown>) {
  logServerInfo(initialDataLogScope, event, dims);
}

function logInitialDataError(event: string, error: unknown, dims: Record<string, unknown>) {
  logServerError(initialDataLogScope, event, error, dims);
}

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

function sanitizeInitialDataError(error: unknown) {
  if (error instanceof Error) {
    return error.message.replace(/\s+/g, ' ').trim().slice(0, 500);
  }

  return 'No se pudo generar la base inicial del proyecto.';
}

function resultFromStatus(
  status: ProjectInitialDataStatus,
  input: { generated?: boolean; warningMessage?: string | null } = {},
): EnsureProjectInitialDataResult {
  return {
    status,
    generated: input.generated ?? false,
    warnings: input.warningMessage ? [input.warningMessage] : [],
  };
}

function formatInitialDataStatus(
  project: NonNullable<Awaited<ReturnType<typeof projectRepo.findProjectInitialDataStatus>>>,
): ProjectInitialDataStatusResult {
  return {
    status: project.initialDataStatus,
    stage: project.initialDataStage,
    stageMessage: project.initialDataStageMessage ?? initialDataStageDetails[project.initialDataStage].message,
    progress: project.initialDataProgress,
    error: project.initialDataStatus === ProjectInitialDataStatus.FAILED ? project.initialDataError : null,
    warnings:
      project.initialDataStatus === ProjectInitialDataStatus.GENERATED && project.initialDataError
        ? [project.initialDataError]
        : [],
    startedAt: project.initialDataStartedAt,
    generatedAt: project.initialDataGeneratedAt,
    stageUpdatedAt: project.initialDataStageUpdatedAt,
  };
}

async function setProjectInitialDataStage(
  projectId: string,
  stage: ProjectInitialDataStage,
  startedAt?: Date,
  traceId?: string,
) {
  const details = initialDataStageDetails[stage];
  const updated = await projectRepo.updateProjectInitialDataStage(
    projectId,
    {
      stage,
      message: details.message,
      progress: details.progress,
    },
    startedAt,
  );

  logInitialData('stage.update', {
    traceId,
    projectId,
    stage,
    progress: details.progress,
    updated,
  });
}

async function assertProjectInitialDataAccess(userId: string, projectId: string) {
  const project = await projectRepo.findProjectInitialDataAccess(projectId);

  if (!project) {
    throw new Error('Project not found');
  }

  if (project.ownerId !== userId) {
    throw new Error('Forbidden');
  }

  if (project.deletedAt !== null) {
    throw new Error('Project is deleted');
  }

  return project;
}

async function getImportedPdfText(projectId: string, traceId: string, warnings: string[]) {
  const startedAtMs = Date.now();
  logInitialData('pdf.lookup.start', { traceId, projectId });

  const importFile = await projectRepo.findLatestProjectImportFile(projectId);
  if (!importFile) {
    logInitialData('pdf.lookup.none', { traceId, projectId, elapsedMs: elapsedMs(startedAtMs) });
    return null;
  }

  logInitialData('pdf.lookup.found', {
    traceId,
    projectId,
    fileId: importFile.id,
    fileName: importFile.fileName,
    mimeType: importFile.mimeType,
    sizeBytes: importFile.sizeBytes.toString(),
  });

  try {
    const downloadStartedAtMs = Date.now();
    logInitialData('pdf.download.start', {
      traceId,
      projectId,
      fileId: importFile.id,
      bucket: importFile.bucket,
      objectKey: importFile.objectKey,
    });

    const buffer = await downloadBytesFromGcs({
      bucket: importFile.bucket,
      objectKey: importFile.objectKey,
    });
    logInitialData('pdf.download.done', {
      traceId,
      projectId,
      fileId: importFile.id,
      bytes: buffer.byteLength,
      elapsedMs: elapsedMs(downloadStartedAtMs),
    });

    const extractStartedAtMs = Date.now();
    const pdfText = await extractTextFromPdfBuffer(buffer);
    logInitialData('pdf.extract.done', {
      traceId,
      projectId,
      fileId: importFile.id,
      textChars: pdfText.length,
      elapsedMs: elapsedMs(extractStartedAtMs),
      totalElapsedMs: elapsedMs(startedAtMs),
    });

    return pdfText;
  } catch (error) {
    logInitialDataError('pdf.failed', error, {
      traceId,
      projectId,
      fileId: importFile.id,
      fileName: importFile.fileName,
      elapsedMs: elapsedMs(startedAtMs),
    });
    warnings.push('No se pudo leer el PDF importado. La base inicial se genero con el resto del contexto.');
    return null;
  }
}

function getClarifyingQuestionRetryDelayMs(attempt: number) {
  const delayIndex = Math.min(Math.max(attempt - 1, 0), defaultClarifyingQuestionRetryDelaysMs.length - 1);
  return defaultClarifyingQuestionRetryDelaysMs[delayIndex];
}

async function generateClarifyingQuestionsWithRetries(input: {
  projectId: string;
  pdfText?: string | null;
  traceId: string;
  options: EnsureProjectInitialDataOptions;
}) {
  const maxAttempts = input.options.clarifyingQuestionMaxAttempts ?? defaultClarifyingQuestionMaxAttempts;
  const generateFn = input.options.generateClarifyingQuestionsFn ?? generateClarifyingQuestionsForProject;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    logInitialData('clarifying_questions.attempt.start', {
      traceId: input.traceId,
      projectId: input.projectId,
      attempt,
      maxAttempts,
    });

    try {
      const questions = await generateFn({
        projectId: input.projectId,
        pdfText: input.pdfText,
        traceId: input.traceId,
      });
      logInitialData('clarifying_questions.attempt.done', {
        traceId: input.traceId,
        projectId: input.projectId,
        attempt,
        questionCount: questions.length,
      });
      return questions;
    } catch (error) {
      lastError = error;
      const willRetry = attempt < maxAttempts;
      logInitialDataError('clarifying_questions.attempt.failed', error, {
        traceId: input.traceId,
        projectId: input.projectId,
        attempt,
        maxAttempts,
        retrying: willRetry,
      });

      if (!willRetry) {
        break;
      }

      await (input.options.waitFn ?? wait)(getClarifyingQuestionRetryDelayMs(attempt));
    }
  }

  throw lastError instanceof Error ? lastError : new Error('No se pudieron generar preguntas aclaratorias.');
}

function normalizeProjectClarifyingQuestion(
  question: projectRepo.ProjectClarifyingQuestionRecord,
): ClarifyingQuestionInput {
  return {
    id: question.externalQuestionId,
    question: question.question,
    kind: question.kind === 'multiChoice' ? 'multiChoice' : 'singleChoice',
    options: question.options.map((option) => ({
      id: option.externalOptionId,
      label: option.label,
    })),
  };
}

function validateClarifyingAnswers(questions: ClarifyingQuestionInput[], answers: ClarifyingAnswerInput[]) {
  const questionsById = new Map(
    questions.map((question) => [
      question.id,
      {
        kind: question.kind,
        options: new Set(question.options.map((option) => option.id)),
      },
    ]),
  );

  for (const answer of answers) {
    const question = questionsById.get(answer.questionId);

    if (!question) {
      throw new Error('La respuesta hace referencia a una pregunta aclaratoria inexistente.');
    }

    if (question.kind === 'singleChoice' && answer.selectedOptionIds.length > 1) {
      throw new Error('Una pregunta de seleccion unica solo admite una opcion.');
    }

    const selectedOptionIds = new Set<string>();
    for (const selectedOptionId of answer.selectedOptionIds) {
      if (selectedOptionIds.has(selectedOptionId)) {
        throw new Error('No se permiten opciones seleccionadas duplicadas.');
      }

      selectedOptionIds.add(selectedOptionId);

      if (!question.options.has(selectedOptionId)) {
        throw new Error('La opcion seleccionada no pertenece a la pregunta aclaratoria.');
      }
    }

    if (answer.freeText.trim() && answer.selectedOptionIds.length > 0) {
      throw new Error('La respuesta libre no puede combinarse con opciones seleccionadas.');
    }
  }
}

async function prepareProjectInitialClarifications(input: {
  projectId: string;
  traceId: string;
  generationStartedAt: Date;
  staleBefore: Date;
  options: EnsureProjectInitialDataOptions;
}) {
  const claimed = await projectRepo.claimProjectInitialDataClarificationGeneration(
    input.projectId,
    input.staleBefore,
    input.generationStartedAt,
  );

  logInitialData('clarifying_questions.claim.done', {
    traceId: input.traceId,
    projectId: input.projectId,
    claimed,
  });

  if (!claimed) {
    return waitForProjectInitialData(input.projectId, input.traceId, input.options);
  }

  const warnings: string[] = [];
  const pdfText = await getImportedPdfText(input.projectId, input.traceId, warnings);

  let questions: ClarifyingQuestionInput[];

  try {
    questions = await generateClarifyingQuestionsWithRetries({
      projectId: input.projectId,
      pdfText,
      traceId: input.traceId,
      options: input.options,
    });
  } catch (error) {
    logInitialDataError('clarifying_questions.failed_after_retries', error, {
      traceId: input.traceId,
      projectId: input.projectId,
    });
    await projectRepo.markProjectInitialDataClarificationsCompleted(input.projectId);
    return null;
  }

  if (questions.length === 0) {
    await projectRepo.markProjectInitialDataClarificationsCompleted(input.projectId);
    logInitialData('clarifying_questions.none', { traceId: input.traceId, projectId: input.projectId });
    return null;
  }

  await projectRepo.persistProjectInitialClarifyingQuestions(input.projectId, questions, input.generationStartedAt);
  logInitialData('clarifying_questions.awaiting_answers', {
    traceId: input.traceId,
    projectId: input.projectId,
    questionCount: questions.length,
  });

  return resultFromStatus(ProjectInitialDataStatus.CLARIFYING);
}

async function waitForProjectInitialData(
  projectId: string,
  traceId: string,
  options: EnsureProjectInitialDataOptions = {},
) {
  const waitFn = options.waitFn ?? wait;
  const timeoutMs = options.timeoutMs ?? defaultGenerationTimeoutMs;
  const pollIntervalMs = options.pollIntervalMs ?? defaultGenerationPollIntervalMs;
  const start = Date.now();
  let lastLoggedStatus: ProjectInitialDataStatus | null = null;
  let nextHeartbeatAtMs = 0;

  logInitialData('wait.start', { traceId, projectId, timeoutMs, pollIntervalMs });

  while (Date.now() - start < timeoutMs) {
    await waitFn(pollIntervalMs);
    const status = await projectRepo.findProjectInitialDataStatus(projectId);
    const elapsed = elapsedMs(start);

    if (!status) {
      logInitialData('wait.project_missing', { traceId, projectId, elapsedMs: elapsed });
      throw new Error('Project not found');
    }

    const shouldLogHeartbeat = elapsed >= nextHeartbeatAtMs || status.initialDataStatus !== lastLoggedStatus;
    if (shouldLogHeartbeat) {
      logInitialData('wait.status', {
        traceId,
        projectId,
        status: status.initialDataStatus,
        stage: status.initialDataStage,
        progress: status.initialDataProgress,
        generationStartedAt: status.initialDataStartedAt?.toISOString() ?? null,
        generatedAt: status.initialDataGeneratedAt?.toISOString() ?? null,
        hasError: Boolean(status.initialDataError),
        elapsedMs: elapsed,
      });
      lastLoggedStatus = status.initialDataStatus;
      nextHeartbeatAtMs = elapsed + 15_000;
    }

    if (status.initialDataStatus === ProjectInitialDataStatus.GENERATED) {
      logInitialData('wait.done', { traceId, projectId, status: status.initialDataStatus, elapsedMs: elapsed });
      return resultFromStatus(ProjectInitialDataStatus.GENERATED, {
        warningMessage: status.initialDataError,
      });
    }

    if (status.initialDataStatus === ProjectInitialDataStatus.SKIPPED) {
      logInitialData('wait.done', { traceId, projectId, status: status.initialDataStatus, elapsedMs: elapsed });
      return resultFromStatus(ProjectInitialDataStatus.SKIPPED);
    }

    if (status.initialDataStatus === ProjectInitialDataStatus.CLARIFYING) {
      logInitialData('wait.done', { traceId, projectId, status: status.initialDataStatus, elapsedMs: elapsed });
      return resultFromStatus(ProjectInitialDataStatus.CLARIFYING);
    }

    if (status.initialDataStatus === ProjectInitialDataStatus.FAILED) {
      logInitialData('wait.failed', {
        traceId,
        projectId,
        elapsedMs: elapsed,
        errorMessage: status.initialDataError,
      });
      throw new Error(status.initialDataError ?? 'No se pudo generar la base inicial del proyecto.');
    }
  }

  logInitialData('wait.timeout', { traceId, projectId, timeoutMs, elapsedMs: elapsedMs(start) });
  throw new Error('La base inicial del proyecto sigue generandose. Intenta abrirlo de nuevo en un momento.');
}

export async function ensureProjectInitialData(
  userId: string,
  input: ProjectScopedInput,
  options: EnsureProjectInitialDataOptions = {},
): Promise<EnsureProjectInitialDataResult> {
  const traceId = createInitialDataTraceId(input.projectId);
  const ensureStartedAtMs = Date.now();
  logInitialData('ensure.start', { traceId, projectId: input.projectId });

  const project = await assertProjectInitialDataAccess(userId, input.projectId);
  logInitialData('ensure.access_ok', {
    traceId,
    projectId: input.projectId,
    status: project.initialDataStatus,
    hasError: Boolean(project.initialDataError),
    generatedAt: project.initialDataGeneratedAt?.toISOString() ?? null,
    clarificationsCompletedAt: project.initialDataClarificationsCompletedAt?.toISOString() ?? null,
  });

  if (project.initialDataStatus === ProjectInitialDataStatus.GENERATED) {
    logInitialData('ensure.short_circuit', {
      traceId,
      projectId: input.projectId,
      status: project.initialDataStatus,
      elapsedMs: elapsedMs(ensureStartedAtMs),
    });
    return resultFromStatus(ProjectInitialDataStatus.GENERATED, {
      warningMessage: project.initialDataError,
    });
  }

  if (project.initialDataStatus === ProjectInitialDataStatus.SKIPPED) {
    logInitialData('ensure.short_circuit', {
      traceId,
      projectId: input.projectId,
      status: project.initialDataStatus,
      elapsedMs: elapsedMs(ensureStartedAtMs),
    });
    return resultFromStatus(ProjectInitialDataStatus.SKIPPED);
  }

  if (
    project.initialDataStatus === ProjectInitialDataStatus.CLARIFYING &&
    project.initialDataStage !== ProjectInitialDataStage.GENERATING_CLARIFYING_QUESTIONS
  ) {
    logInitialData('ensure.short_circuit', {
      traceId,
      projectId: input.projectId,
      status: project.initialDataStatus,
      stage: project.initialDataStage,
      elapsedMs: elapsedMs(ensureStartedAtMs),
    });
    return resultFromStatus(ProjectInitialDataStatus.CLARIFYING);
  }

  const now = options.now ?? (() => new Date());
  const staleAfterMs = options.staleAfterMs ?? defaultGenerationStaleAfterMs;
  const generationStartedAt = now();
  const staleBefore = new Date(generationStartedAt.getTime() - staleAfterMs);

  if (!project.initialDataClarificationsCompletedAt) {
    const contentCheckStartedAtMs = Date.now();
    const hasContent = await projectRepo.hasProjectInitialDataContent(input.projectId);
    logInitialData('clarifying_questions.content_check.done', {
      traceId,
      projectId: input.projectId,
      hasContent,
      elapsedMs: elapsedMs(contentCheckStartedAtMs),
    });

    if (hasContent) {
      await projectRepo.markProjectInitialDataSkipped(input.projectId);
      logInitialData('clarifying_questions.skipped_existing_content', {
        traceId,
        projectId: input.projectId,
        elapsedMs: elapsedMs(ensureStartedAtMs),
      });
      return resultFromStatus(ProjectInitialDataStatus.SKIPPED, {
        warningMessage: 'La generacion inicial se omitio porque el proyecto ya contiene datos.',
      });
    }

    const clarificationResult = await prepareProjectInitialClarifications({
      projectId: input.projectId,
      traceId,
      generationStartedAt,
      staleBefore,
      options,
    });

    if (clarificationResult) {
      return clarificationResult;
    }
  }

  logInitialData('claim.start', {
    traceId,
    projectId: input.projectId,
    previousStatus: project.initialDataStatus,
    staleBefore: staleBefore.toISOString(),
    startedAt: generationStartedAt.toISOString(),
  });

  const claimed = await projectRepo.claimProjectInitialDataGeneration(
    input.projectId,
    staleBefore,
    generationStartedAt,
  );
  logInitialData('claim.done', { traceId, projectId: input.projectId, claimed });

  if (!claimed) {
    logInitialData('ensure.concurrent_generation_detected', {
      traceId,
      projectId: input.projectId,
      previousStartedAt: project.initialDataStartedAt?.toISOString() ?? null,
    });
    return waitForProjectInitialData(input.projectId, traceId, options);
  }

  const warnings: string[] = [];

  try {
    const contentCheckStartedAtMs = Date.now();
    const hasContent = await projectRepo.hasProjectInitialDataContent(input.projectId);
    logInitialData('content_check.done', {
      traceId,
      projectId: input.projectId,
      hasContent,
      elapsedMs: elapsedMs(contentCheckStartedAtMs),
    });

    if (hasContent) {
      await projectRepo.markProjectInitialDataSkipped(input.projectId);
      logInitialData('ensure.skipped_existing_content', {
        traceId,
        projectId: input.projectId,
        elapsedMs: elapsedMs(ensureStartedAtMs),
      });
      return resultFromStatus(ProjectInitialDataStatus.SKIPPED, {
        warningMessage: 'La generacion inicial se omitio porque el proyecto ya contiene datos.',
      });
    }

    await setProjectInitialDataStage(
      input.projectId,
      ProjectInitialDataStage.READING_PDF,
      generationStartedAt,
      traceId,
    );
    const pdfText = await getImportedPdfText(input.projectId, traceId, warnings);
    const generationStartedAtMs = Date.now();
    logInitialData('ai_generation.start', {
      traceId,
      projectId: input.projectId,
      hasPdfText: Boolean(pdfText?.trim()),
      pdfTextChars: pdfText?.length ?? 0,
    });

    const generated = await (options.generateFn ?? generateInitialProjectData)({
      projectId: input.projectId,
      pdfText,
      traceId,
      reportStage: (stage) => setProjectInitialDataStage(input.projectId, stage, generationStartedAt, traceId),
    });
    logInitialData('ai_generation.done', {
      traceId,
      projectId: input.projectId,
      glossaryTerms: generated.glossaryTerms.length,
      businessRequirements: generated.businessRequirements.length,
      modules: generated.modules.length,
      submodules: generated.modules.reduce((total, module) => total + module.submodules.length, 0),
      requirements: generated.requirements.length,
      acceptanceCriteria: generated.requirements.reduce(
        (total, requirement) => total + requirement.acceptanceCriteria.length,
        0,
      ),
      elapsedMs: elapsedMs(generationStartedAtMs),
    });

    const persistStartedAtMs = Date.now();
    logInitialData('persist.start', { traceId, projectId: input.projectId });
    await setProjectInitialDataStage(
      input.projectId,
      ProjectInitialDataStage.PERSISTING_INITIAL_DATA,
      generationStartedAt,
      traceId,
    );
    await projectRepo.persistProjectInitialData(input.projectId, generated, generationStartedAt, traceId);
    logInitialData('persist.done', {
      traceId,
      projectId: input.projectId,
      elapsedMs: elapsedMs(persistStartedAtMs),
    });

    const warningMessage = warnings.length > 0 ? warnings.join(' ') : null;
    await setProjectInitialDataStage(input.projectId, ProjectInitialDataStage.FINALIZING, generationStartedAt, traceId);
    await projectRepo.markProjectInitialDataGenerated(input.projectId, warningMessage, generationStartedAt);
    scheduleProjectInitialDataQualityEvaluations(input.projectId);
    logInitialData('ensure.generated', {
      traceId,
      projectId: input.projectId,
      warnings: warnings.length,
      elapsedMs: elapsedMs(ensureStartedAtMs),
    });

    return resultFromStatus(ProjectInitialDataStatus.GENERATED, {
      generated: true,
      warningMessage,
    });
  } catch (error) {
    const message = sanitizeInitialDataError(error);
    logInitialDataError('ensure.failed', error, {
      traceId,
      projectId: input.projectId,
      persistedMessage: message,
      elapsedMs: elapsedMs(ensureStartedAtMs),
    });
    try {
      await projectRepo.markProjectInitialDataFailed(input.projectId, message, generationStartedAt);
      logInitialData('ensure.mark_failed.done', { traceId, projectId: input.projectId });
    } catch (markError) {
      logInitialDataError('ensure.mark_failed.failed', markError, { traceId, projectId: input.projectId });
    }
    throw new Error(message);
  }
}

export async function getProjectInitialDataStatus(
  userId: string,
  input: ProjectScopedInput,
): Promise<ProjectInitialDataStatusResult> {
  const project = await assertProjectInitialDataAccess(userId, input.projectId);
  return formatInitialDataStatus(project);
}

export async function getProjectClarifyingQuestions(userId: string, input: ProjectScopedInput) {
  await assertProjectInitialDataAccess(userId, input.projectId);
  const questions = await projectRepo.findProjectClarifyingQuestions(input.projectId);
  return questions.map(normalizeProjectClarifyingQuestion);
}

export async function completeProjectClarifyingQuestions(
  userId: string,
  input: CompleteProjectClarifyingQuestionsInput,
): Promise<ProjectInitialDataStatusResult> {
  const project = await assertProjectInitialDataAccess(userId, input.projectId);

  if (project.initialDataStatus === ProjectInitialDataStatus.GENERATED) {
    return formatInitialDataStatus(project);
  }

  if (project.initialDataStatus === ProjectInitialDataStatus.SKIPPED) {
    return formatInitialDataStatus(project);
  }

  const questions = (await projectRepo.findProjectClarifyingQuestions(input.projectId)).map(
    normalizeProjectClarifyingQuestion,
  );
  validateClarifyingAnswers(questions, input.answers);
  const status = await projectRepo.completeProjectInitialClarifications(input.projectId, input.answers);

  if (!status) {
    throw new Error('Project not found');
  }

  return formatInitialDataStatus(status);
}

export async function resetProjectGeneratedWorkspaceData(
  userId: string,
  input: ProjectScopedInput,
): Promise<EnsureProjectInitialDataResult> {
  const traceId = createInitialDataTraceId(input.projectId);
  logInitialData('reset_generated_workspace.start', { traceId, projectId: input.projectId });

  await assertProjectInitialDataAccess(userId, input.projectId);
  await projectRepo.resetProjectGeneratedWorkspaceData(input.projectId, {
    status: ProjectInitialDataStatus.SKIPPED,
    stage: ProjectInitialDataStage.SKIPPED,
    message: 'Base inicial reiniciada. Puedes volver a ejecutar la generacion inicial.',
    progress: 100,
    generatedAt: null,
  });

  logInitialData('reset_generated_workspace.done', { traceId, projectId: input.projectId });
  return resultFromStatus(ProjectInitialDataStatus.SKIPPED);
}

export async function rerunProjectInitialData(
  userId: string,
  input: ProjectScopedInput,
  options: EnsureProjectInitialDataOptions = {},
): Promise<EnsureProjectInitialDataResult> {
  const traceId = createInitialDataTraceId(input.projectId);
  logInitialData('rerun.start', { traceId, projectId: input.projectId });

  await assertProjectInitialDataAccess(userId, input.projectId);
  await projectRepo.resetProjectGeneratedWorkspaceData(input.projectId, {
    status: ProjectInitialDataStatus.PENDING,
    stage: ProjectInitialDataStage.IDLE,
    message: initialDataStageDetails[ProjectInitialDataStage.IDLE].message,
    progress: initialDataStageDetails[ProjectInitialDataStage.IDLE].progress,
    generatedAt: null,
  });

  logInitialData('rerun.reset_done', { traceId, projectId: input.projectId });
  return ensureProjectInitialData(userId, input, options);
}

export async function skipProjectInitialData(userId: string, input: ProjectScopedInput) {
  const traceId = createInitialDataTraceId(input.projectId);
  logInitialData('skip.start', { traceId, projectId: input.projectId });

  const project = await assertProjectInitialDataAccess(userId, input.projectId);

  if (project.initialDataStatus === ProjectInitialDataStatus.GENERATED) {
    logInitialData('skip.generated_short_circuit', { traceId, projectId: input.projectId });
    return resultFromStatus(ProjectInitialDataStatus.GENERATED, {
      warningMessage: project.initialDataError,
    });
  }

  await projectRepo.markProjectInitialDataSkipped(input.projectId);
  logInitialData('skip.done', { traceId, projectId: input.projectId, previousStatus: project.initialDataStatus });
  return resultFromStatus(ProjectInitialDataStatus.SKIPPED);
}
