import type { ModelMessage } from 'ai';
import {
  AssistantActionType,
  AssistantClarificationStatus,
  AssistantProposalChangeStatus,
  AssistantProposalStatus,
} from '#/server/repositories/assistant.repository';
import * as assistantRepo from '#/server/repositories/assistant.repository';
import * as projectRepo from '#/server/repositories/projects.repository';
import {
  assistantAgentOutputSchema,
  assistantAgentResponseSchema,
  assistantClarificationAnswerSchema,
  assistantClarificationRequestContentSchema,
  assistantContextSchema,
  assistantOperationSchema,
} from '#/server/schemas/assistant.schema';
import type {
  AnswerProjectAssistantClarificationInput,
  AssistantClarificationAnswer,
  AssistantClarificationQuestion,
  AssistantChangeSelectionInput,
  ClearProjectAssistantThreadInput,
  AssistantOperation,
  DismissProjectAssistantClarificationInput,
  GetProjectAssistantStateInput,
  RetryProjectAssistantMessageInput,
  SendProjectAssistantMessageInput,
} from '#/server/schemas/assistant.schema';
import {
  buildAssistantPrompt,
  buildClarificationAnswerPrompt,
  createProjectAssistantAgent,
} from '#/server/services/assistant/agent';
import { normalizeAgentOutput } from '#/server/services/assistant/agent-output';
import { applyOperation, getCreatedEntityId } from '#/server/services/assistant/change-apply';
import { buildPersistableChanges } from '#/server/services/assistant/change-preview';
import { undoOperation } from '#/server/services/assistant/change-undo';
import { buildProjectSnapshot } from '#/server/services/assistant/snapshot';
import { loadMappedAssistantState } from '#/server/services/assistant/state-mapper';
import { logServerError, logServerInfo } from '#/server/logging';

async function findOwnedProject(userId: string, projectId: string) {
  const project = await projectRepo.findById(projectId);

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

export type AssistantThreadState = NonNullable<Awaited<ReturnType<typeof assistantRepo.findThreadState>>>;

const agentHistoryMessageLimit = 20;
const agentMessageCharLimit = 6_000;

function getQualityTargetForAppliedOperation(
  operation: AssistantOperation,
  result: unknown,
  tempIdMap: Map<string, string>,
) {
  if (operation.type === 'requirement.create') {
    const requirementId =
      (result && typeof result === 'object' && 'id' in result && typeof result.id === 'string' ? result.id : null) ??
      (operation.tempId ? tempIdMap.get(operation.tempId) : null);
    return requirementId ? ({ target: 'requirement', requirementId } as const) : null;
  }

  if (operation.type === 'requirement.update') {
    return { target: 'requirement', requirementId: operation.requirementId } as const;
  }

  if (operation.type === 'businessRequirement.create') {
    const businessRequirement =
      result && typeof result === 'object' && 'businessRequirement' in result ? result.businessRequirement : null;
    const businessRequirementId =
      businessRequirement &&
      typeof businessRequirement === 'object' &&
      'id' in businessRequirement &&
      typeof businessRequirement.id === 'string'
        ? businessRequirement.id
        : operation.tempId
          ? tempIdMap.get(operation.tempId)
          : null;
    return businessRequirementId ? ({ target: 'businessRequirement', businessRequirementId } as const) : null;
  }

  if (operation.type === 'businessRequirement.update') {
    return { target: 'businessRequirement', businessRequirementId: operation.businessRequirementId } as const;
  }

  return null;
}

function createAssistantTraceId(action: string) {
  return `${action}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const assistantStructuredHistoryTail = 3;
const assistantGenerationMaxAttempts = 3;
const assistantGenerationRetryDelaysMs = [350, 800] as const;

function logAssistant(event: string, dims: Record<string, unknown>) {
  logServerInfo('assistant', event, dims);
}

function logAssistantError(event: string, error: unknown, dims: Record<string, unknown> = {}) {
  logServerError('assistant', event, error, dims);
}

function sanitizePersistedAgentError(error: unknown) {
  if (error instanceof Error) {
    return error.message.replace(/\s+/g, ' ').trim().slice(0, 400);
  }

  return 'No se pudo generar la respuesta del asistente.';
}

async function recordAssistantAuditEvent(input: {
  projectId: string;
  userId: string;
  change: {
    id: string;
    proposalId: string;
    operationType: string;
    entityType: string;
    entityId: string | null;
    beforeJson: unknown | null;
    afterJson: unknown | null;
  };
  action: 'apply' | 'reject' | 'undo' | 'fail';
  error?: string | null;
}) {
  await projectRepo.createAuditEvent({
    projectId: input.projectId,
    userId: input.userId,
    entityType: input.change.entityType,
    entityId: input.change.entityId,
    operationType:
      input.action === 'apply' ? input.change.operationType : `${input.change.operationType}.${input.action}`,
    source: 'ASSISTANT',
    beforeJson: input.action === 'undo' ? input.change.afterJson : input.change.beforeJson,
    afterJson: input.action === 'undo' ? input.change.beforeJson : input.change.afterJson,
    metadata: {
      proposalId: input.change.proposalId,
      changeId: input.change.id,
      action: input.action,
      error: input.error ?? null,
    },
  });
}

async function wait(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function getAssistantGenerationRetryDelayMs(attempt: number) {
  const delayIndex = Math.min(Math.max(attempt - 1, 0), assistantGenerationRetryDelaysMs.length - 1);
  const baseDelay = assistantGenerationRetryDelaysMs[delayIndex];
  const jitter = Math.floor(Math.random() * 120);
  return baseDelay + jitter;
}

export async function runAssistantGenerationWithRetries<T>(input: {
  traceId: string;
  projectId: string;
  maxAttempts?: number;
  attempt: (attempt: number) => Promise<T>;
  waitFn?: (ms: number) => Promise<void>;
  getDelayMs?: (attempt: number) => number;
}) {
  const maxAttempts = input.maxAttempts ?? assistantGenerationMaxAttempts;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    logAssistant('generate.attempt_started', {
      traceId: input.traceId,
      projectId: input.projectId,
      attempt,
      maxAttempts,
    });

    try {
      const result = await input.attempt(attempt);
      logAssistant('generate.attempt_succeeded', {
        traceId: input.traceId,
        projectId: input.projectId,
        attempt,
        maxAttempts,
      });
      return result;
    } catch (error) {
      lastError = error;
      const willRetry = attempt < maxAttempts;
      logAssistantError('generate.attempt_failed', error, {
        traceId: input.traceId,
        projectId: input.projectId,
        attempt,
        maxAttempts,
        retrying: willRetry,
      });

      if (!willRetry) {
        break;
      }

      const delayMs = input.getDelayMs?.(attempt) ?? getAssistantGenerationRetryDelayMs(attempt);
      await (input.waitFn ?? wait)(delayMs);
    }
  }

  logAssistantError('generate.failed_after_retries', lastError, {
    traceId: input.traceId,
    projectId: input.projectId,
    maxAttempts,
  });
  throw lastError instanceof Error ? lastError : new Error('No se pudo generar la respuesta del asistente.');
}

function truncateForAgent(value: string, maxLength = agentMessageCharLimit) {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength - 24)}\n[contenido truncado]`;
}

function buildProposalHistoryLine(proposal: AssistantThreadState['proposals'][number]) {
  return [
    `Proposal: ${proposal.title}`,
    `Status: ${proposal.status}`,
    `Summary: ${proposal.summary}`,
    `Changes: ${proposal.changes.length}`,
  ].join('\n');
}

function buildClarificationHistoryLine(clarification: AssistantThreadState['clarifications'][number]) {
  return [
    `Clarification: ${clarification.title}`,
    `Status: ${clarification.status}`,
    `Summary: ${clarification.summary}`,
  ].join('\n');
}

function buildAgentMessageContent(input: {
  state: AssistantThreadState;
  message: AssistantThreadState['messages'][number];
  currentMessageId: string;
  currentContent: string;
  assistantStructuredMessageIds: Set<string>;
}) {
  const baseContent = input.message.id === input.currentMessageId ? input.currentContent : input.message.content;

  if (input.message.role !== 'ASSISTANT' || !input.assistantStructuredMessageIds.has(input.message.id)) {
    return truncateForAgent(baseContent);
  }

  const relatedProposals = input.state.proposals.filter((proposal) => proposal.assistantMessageId === input.message.id);
  const relatedClarifications = input.state.clarifications.filter(
    (clarification) => clarification.assistantMessageId === input.message.id,
  );
  const metadata = [
    ...relatedProposals.map(buildProposalHistoryLine),
    ...relatedClarifications.map(buildClarificationHistoryLine),
  ];

  if (metadata.length === 0) {
    return truncateForAgent(baseContent);
  }

  return truncateForAgent([baseContent, 'Related structured state:', metadata.join('\n\n')].join('\n\n'));
}

export function buildAgentMessagesFromState(input: {
  state: AssistantThreadState;
  currentMessageId: string;
  currentContent: string;
}): ModelMessage[] {
  const messages = [...input.state.messages].sort(
    (left, right) => left.createdAt.getTime() - right.createdAt.getTime(),
  );
  const assistantIds = messages.filter((message) => message.role === 'ASSISTANT').map((message) => message.id);
  const assistantStructuredMessageIds = new Set(assistantIds.slice(-assistantStructuredHistoryTail));

  return messages.slice(-agentHistoryMessageLimit).map((message) => ({
    role: message.role === 'USER' ? 'user' : 'assistant',
    content: buildAgentMessageContent({
      state: input.state,
      message,
      currentMessageId: input.currentMessageId,
      currentContent: input.currentContent,
      assistantStructuredMessageIds,
    }),
  }));
}

async function buildAgentMessages(input: {
  threadId: string;
  currentMessageId: string;
  currentContent: string;
}): Promise<ModelMessage[]> {
  const state = await assistantRepo.findThreadState(input.threadId);
  if (!state) {
    throw new Error('No se pudo cargar el hilo del asistente.');
  }

  return buildAgentMessagesFromState({
    state,
    currentMessageId: input.currentMessageId,
    currentContent: input.currentContent,
  });
}

async function generateAssistantResponse(input: {
  projectId: string;
  threadId: string;
  userId: string;
  currentMessageId: string;
  currentContent: string;
  traceId: string;
}) {
  logAssistant('generate.start', {
    traceId: input.traceId,
    projectId: input.projectId,
    threadId: input.threadId,
    messageId: input.currentMessageId,
  });

  const snapshot = await buildProjectSnapshot(input.projectId);
  const messages = await buildAgentMessages({
    threadId: input.threadId,
    currentMessageId: input.currentMessageId,
    currentContent: input.currentContent,
  });

  logAssistant('generate.context_ready', {
    traceId: input.traceId,
    projectId: input.projectId,
    threadId: input.threadId,
    messageCount: messages.length,
    roles: messages.map((message) => message.role),
  });

  const { output, proposal } = await runAssistantGenerationWithRetries({
    traceId: input.traceId,
    projectId: input.projectId,
    attempt: async () => {
      const agent = createProjectAssistantAgent(snapshot);
      const result = await agent.generate({
        messages,
      });

      const rawOutput = assistantAgentOutputSchema.parse(result.output);
      const parsedOutput = assistantAgentResponseSchema.parse(normalizeAgentOutput(rawOutput, { snapshot }));

      return {
        output: parsedOutput,
        proposal:
          parsedOutput.proposal && parsedOutput.proposal.changes.length > 0
            ? {
                title: parsedOutput.proposal.title,
                summary: parsedOutput.proposal.summary,
                changes: buildPersistableChanges(snapshot, parsedOutput.proposal.changes),
              }
            : null,
      };
    },
  });

  await assistantRepo.createAssistantResponse({
    threadId: input.threadId,
    userId: input.userId,
    content: output.message,
    proposal,
    clarification: output.clarification,
    completeUserMessageId: input.currentMessageId,
  });

  const state = await loadMappedAssistantState(input.threadId);
  logAssistant('generate.done', {
    traceId: input.traceId,
    threadId: input.threadId,
    messages: state.messages.length,
    proposals: state.proposals.length,
  });

  return state;
}

function parseStoredClarification(clarification: { title: string; summary: string; questions: unknown }) {
  return assistantClarificationRequestContentSchema.parse({
    title: clarification.title,
    summary: clarification.summary,
    questions: clarification.questions,
  });
}

export function normalizeClarificationAnswers(
  clarification: ReturnType<typeof parseStoredClarification>,
  answers: AssistantClarificationAnswer[],
) {
  const answersByQuestionId = new Map<string, AssistantClarificationAnswer>();
  const knownQuestionIds = new Set(clarification.questions.map((question) => question.id));

  for (const answer of answers) {
    if (!knownQuestionIds.has(answer.questionId)) {
      throw new Error(`La pregunta "${answer.questionId}" no existe en esta aclaracion.`);
    }
    if (answersByQuestionId.has(answer.questionId)) {
      throw new Error('Hay respuestas duplicadas para una pregunta.');
    }
    answersByQuestionId.set(answer.questionId, {
      questionId: answer.questionId,
      text: answer.text?.trim() ? answer.text.trim() : null,
      optionIds: [...new Set(answer.optionIds)],
    });
  }

  const normalized: AssistantClarificationAnswer[] = [];

  for (const question of clarification.questions) {
    const answer = answersByQuestionId.get(question.id);
    const optionIds = answer?.optionIds ?? [];
    const text = answer?.text ?? null;

    if (!answer && question.required) {
      throw new Error(`Falta responder: ${question.label}`);
    }

    if (!answer) {
      continue;
    }

    if (question.kind === 'text') {
      if (optionIds.length > 0) {
        throw new Error(`La pregunta "${question.label}" no acepta opciones.`);
      }
      if (question.required && !text) {
        throw new Error(`Falta responder: ${question.label}`);
      }
    } else {
      const validOptionIds = new Set(question.options.map((option) => option.id));
      const invalidOptionId = optionIds.find((optionId) => !validOptionIds.has(optionId));
      if (invalidOptionId) {
        throw new Error(`La opcion "${invalidOptionId}" no es valida para "${question.label}".`);
      }
      if (question.kind === 'singleChoice' && optionIds.length > 1) {
        throw new Error(`La pregunta "${question.label}" solo acepta una opcion.`);
      }
      if (question.required && optionIds.length === 0) {
        throw new Error(`Falta responder: ${question.label}`);
      }
    }

    normalized.push({
      questionId: question.id,
      text,
      optionIds,
    });
  }

  return normalized;
}

function formatAnswerValue(question: AssistantClarificationQuestion, answer: AssistantClarificationAnswer | undefined) {
  if (!answer) {
    return 'Sin respuesta';
  }

  if (question.kind === 'text') {
    return answer.text ?? 'Sin respuesta';
  }

  const optionLabels = answer.optionIds
    .map((optionId) => question.options.find((option) => option.id === optionId)?.label)
    .filter((label): label is string => Boolean(label));

  return optionLabels.length > 0 ? optionLabels.join(', ') : 'Sin respuesta';
}

function buildClarificationAnswerMessage(
  clarification: ReturnType<typeof parseStoredClarification>,
  answers: AssistantClarificationAnswer[],
) {
  const answerByQuestionId = new Map(answers.map((answer) => [answer.questionId, answer]));
  return [
    'Respuestas de aclaracion:',
    ...clarification.questions.map(
      (question) => `- ${question.label}: ${formatAnswerValue(question, answerByQuestionId.get(question.id))}`,
    ),
  ].join('\n');
}

export { buildPersistableChanges } from '#/server/services/assistant/change-preview';
export { normalizeAgentOperation } from '#/server/services/assistant/agent-output';

export async function getProjectAssistantState(userId: string, input: GetProjectAssistantStateInput) {
  await findOwnedProject(userId, input.projectId);
  const thread = await assistantRepo.getOrCreateThread(input.projectId, userId);
  return loadMappedAssistantState(thread.id);
}

export async function clearProjectAssistantThread(userId: string, input: ClearProjectAssistantThreadInput) {
  await findOwnedProject(userId, input.projectId);
  const thread = await assistantRepo.getOrCreateThread(input.projectId, userId);
  await assistantRepo.clearThread(thread.id, userId);
  return loadMappedAssistantState(thread.id);
}

export async function sendProjectAssistantMessage(userId: string, input: SendProjectAssistantMessageInput) {
  const traceId = createAssistantTraceId('send');
  logAssistant('send.start', { traceId, projectId: input.projectId, promptLen: input.prompt.length });

  try {
    await findOwnedProject(userId, input.projectId);
    const thread = await assistantRepo.getOrCreateThread(input.projectId, userId);
    const pendingClarification = await assistantRepo.findPendingClarificationForThread(thread.id);

    if (pendingClarification) {
      throw new Error('Responde o descarta la aclaracion pendiente antes de enviar otra peticion.');
    }

    const userMessage = await assistantRepo.createUserMessage(thread.id, input.prompt, userId, input.context);

    try {
      return await generateAssistantResponse({
        projectId: input.projectId,
        threadId: thread.id,
        userId,
        currentMessageId: userMessage.id,
        currentContent: buildAssistantPrompt(input, input.context),
        traceId,
      });
    } catch (error) {
      await assistantRepo.markUserMessageFailed(userMessage.id, sanitizePersistedAgentError(error));
      logAssistantError('send.generate_failed', error, {
        traceId,
        projectId: input.projectId,
        messageId: userMessage.id,
      });
      return loadMappedAssistantState(thread.id);
    }
  } catch (error) {
    logAssistantError('send.failed', error, { traceId, projectId: input.projectId });
    throw error;
  }
}

export async function answerProjectAssistantClarification(
  userId: string,
  input: AnswerProjectAssistantClarificationInput,
) {
  const traceId = createAssistantTraceId('answer-clarification');
  logAssistant('answerClarification.start', {
    traceId,
    projectId: input.projectId,
    clarificationRequestId: input.clarificationRequestId,
  });

  try {
    await findOwnedProject(userId, input.projectId);

    const pendingClarification = await assistantRepo.findPendingClarificationForUserProject({
      projectId: input.projectId,
      userId,
      clarificationRequestId: input.clarificationRequestId,
    });

    if (!pendingClarification) {
      throw new Error('La aclaracion pendiente no existe o ya fue resuelta.');
    }

    const clarification = parseStoredClarification(pendingClarification);
    const answers = normalizeClarificationAnswers(clarification, input.answers);
    const content = buildClarificationAnswerMessage(clarification, answers);
    const assistantContext = {
      ...input.context,
      clarificationRequestIdForGeneration: pendingClarification.id,
    };

    const { message } = await assistantRepo.answerClarification({
      threadId: pendingClarification.threadId,
      clarificationRequestId: pendingClarification.id,
      userId,
      content,
      answers,
      assistantContext,
    });

    try {
      return await generateAssistantResponse({
        projectId: input.projectId,
        threadId: pendingClarification.threadId,
        userId,
        currentMessageId: message.id,
        currentContent: buildClarificationAnswerPrompt({
          projectId: input.projectId,
          clarification,
          answers,
          context: input.context,
        }),
        traceId,
      });
    } catch (error) {
      await assistantRepo.markUserMessageFailed(message.id, sanitizePersistedAgentError(error));
      logAssistantError('answerClarification.generate_failed', error, {
        traceId,
        projectId: input.projectId,
        messageId: message.id,
      });
      return loadMappedAssistantState(pendingClarification.threadId);
    }
  } catch (error) {
    logAssistantError('answerClarification.failed', error, {
      traceId,
      projectId: input.projectId,
      clarificationRequestId: input.clarificationRequestId,
    });
    throw error;
  }
}

export async function retryProjectAssistantMessage(userId: string, input: RetryProjectAssistantMessageInput) {
  const traceId = createAssistantTraceId('retry');
  logAssistant('retry.start', { traceId, projectId: input.projectId, messageId: input.messageId });

  try {
    await findOwnedProject(userId, input.projectId);
    const row = await assistantRepo.findUserMessageForRetry({
      messageId: input.messageId,
      projectId: input.projectId,
      userId,
    });

    if (!row) {
      throw new Error('El mensaje no existe o no se puede reintentar.');
    }

    await assistantRepo.resetUserMessageForRetry(input.messageId);

    const rawContext = row.assistantContext;
    const contextRecord = rawContext && typeof rawContext === 'object' && !Array.isArray(rawContext) ? rawContext : {};
    const record = contextRecord as { clarificationRequestIdForGeneration?: unknown };
    const clarificationRequestIdForGeneration =
      typeof record.clarificationRequestIdForGeneration === 'string'
        ? record.clarificationRequestIdForGeneration
        : null;
    const { clarificationRequestIdForGeneration: _omitGenId, ...contextForUi } = record;
    const uiContext = assistantContextSchema.parse(contextForUi);
    let currentContent: string;

    if (clarificationRequestIdForGeneration) {
      const clarificationRecord = await assistantRepo.findClarificationByIdForThread(
        row.threadId,
        clarificationRequestIdForGeneration,
      );

      if (
        !clarificationRecord ||
        clarificationRecord.status !== AssistantClarificationStatus.ANSWERED ||
        clarificationRecord.answers == null
      ) {
        throw new Error('No se pudo reintentar: la aclaracion ya no esta disponible.');
      }

      const clarification = parseStoredClarification(clarificationRecord);
      const answers = assistantClarificationAnswerSchema.array().parse(clarificationRecord.answers);
      currentContent = buildClarificationAnswerPrompt({
        projectId: input.projectId,
        clarification,
        answers,
        context: uiContext,
      });
    } else {
      currentContent = buildAssistantPrompt(
        { projectId: input.projectId, prompt: row.content, context: uiContext } as SendProjectAssistantMessageInput,
        uiContext,
      );
    }

    try {
      return await generateAssistantResponse({
        projectId: input.projectId,
        threadId: row.threadId,
        userId,
        currentMessageId: row.id,
        currentContent,
        traceId,
      });
    } catch (error) {
      await assistantRepo.markUserMessageFailed(row.id, sanitizePersistedAgentError(error));
      logAssistantError('retry.generate_failed', error, { traceId, messageId: row.id });
      return loadMappedAssistantState(row.threadId);
    }
  } catch (error) {
    logAssistantError('retry.failed', error, { traceId, projectId: input.projectId });
    throw error;
  }
}

export async function dismissProjectAssistantClarification(
  userId: string,
  input: DismissProjectAssistantClarificationInput,
) {
  const traceId = createAssistantTraceId('dismiss-clarification');
  logAssistant('dismissClarification.start', { traceId, projectId: input.projectId });

  try {
    await findOwnedProject(userId, input.projectId);
    const pendingClarification = await assistantRepo.findPendingClarificationForUserProject({
      projectId: input.projectId,
      userId,
      clarificationRequestId: input.clarificationRequestId,
    });

    if (!pendingClarification) {
      throw new Error('La aclaracion pendiente no existe o ya fue resuelta.');
    }

    if (pendingClarification.status !== AssistantClarificationStatus.PENDING) {
      throw new Error('La aclaracion ya fue resuelta.');
    }

    await assistantRepo.dismissClarification({
      threadId: pendingClarification.threadId,
      clarificationRequestId: pendingClarification.id,
      userId,
    });

    const state = await loadMappedAssistantState(pendingClarification.threadId);
    logAssistant('dismissClarification.done', { traceId, threadId: pendingClarification.threadId });
    return state;
  } catch (error) {
    logAssistantError('dismissClarification.failed', error, { traceId, projectId: input.projectId });
    throw error;
  }
}

async function refreshProposalStatus(proposalId: string) {
  const statuses = await assistantRepo.findProposalChangeStatuses(proposalId);
  const values = statuses.map((row) => row.status);

  if (values.length === 0) {
    return assistantRepo.updateProposalStatus(proposalId, AssistantProposalStatus.REJECTED);
  }

  const total = values.length;
  const count = (status: AssistantProposalChangeStatus) => values.filter((value) => value === status).length;
  const pendingCount = count(AssistantProposalChangeStatus.PENDING);
  const appliedCount = count(AssistantProposalChangeStatus.APPLIED);
  const undoneCount = count(AssistantProposalChangeStatus.UNDONE);
  const rejectedCount = count(AssistantProposalChangeStatus.REJECTED);
  const skippedCount = count(AssistantProposalChangeStatus.SKIPPED);
  const failedCount = count(AssistantProposalChangeStatus.FAILED);

  if (pendingCount === total) {
    return assistantRepo.updateProposalStatus(proposalId, AssistantProposalStatus.PENDING);
  }

  if (appliedCount === total) {
    return assistantRepo.updateProposalStatus(proposalId, AssistantProposalStatus.APPLIED);
  }

  if (undoneCount === total) {
    return assistantRepo.updateProposalStatus(proposalId, AssistantProposalStatus.UNDONE);
  }

  if (rejectedCount === total) {
    return assistantRepo.updateProposalStatus(proposalId, AssistantProposalStatus.REJECTED);
  }

  if (skippedCount === total) {
    return assistantRepo.updateProposalStatus(proposalId, AssistantProposalStatus.FAILED);
  }

  if (failedCount > 0 && appliedCount === 0 && pendingCount === 0) {
    return assistantRepo.updateProposalStatus(proposalId, AssistantProposalStatus.FAILED);
  }

  if (appliedCount > 0 && pendingCount === 0) {
    return assistantRepo.updateProposalStatus(proposalId, AssistantProposalStatus.PARTIALLY_APPLIED);
  }

  if (undoneCount > 0 && pendingCount === 0) {
    return assistantRepo.updateProposalStatus(proposalId, AssistantProposalStatus.PARTIALLY_UNDONE);
  }

  if (pendingCount === 0 && appliedCount === 0) {
    return assistantRepo.updateProposalStatus(proposalId, AssistantProposalStatus.REJECTED);
  }

  return assistantRepo.updateProposalStatus(proposalId, AssistantProposalStatus.PENDING);
}

export async function applyAssistantProposalChanges(userId: string, input: AssistantChangeSelectionInput) {
  await findOwnedProject(userId, input.projectId);
  const uniqueChangeIds = [...new Set(input.changeIds)];
  const changes = await assistantRepo.findSelectableChanges({
    projectId: input.projectId,
    userId,
    proposalId: input.proposalId,
    changeIds: uniqueChangeIds,
  });

  if (changes.length !== uniqueChangeIds.length) {
    throw new Error('Uno o más cambios seleccionados no existen en esta propuesta.');
  }

  const tempIdMap = new Map<string, string>();
  const results: Array<{ changeId: string; status: AssistantProposalChangeStatus; error: string | null }> = [];
  const qualityTargets = new Map<
    string,
    { target: 'requirement' | 'businessRequirement'; requirementId?: string; businessRequirementId?: string }
  >();
  const proposalChanges = await assistantRepo.findProposalChangeStatuses(input.proposalId);
  const statusById = new Map(proposalChanges.map((change) => [change.id, change.status]));

  proposalChanges.forEach((change) => {
    if (change.status !== AssistantProposalChangeStatus.APPLIED || !change.entityId) {
      return;
    }

    const operation = assistantOperationSchema.safeParse(change.operation);
    if (operation.success && 'tempId' in operation.data && operation.data.tempId) {
      tempIdMap.set(operation.data.tempId, change.entityId);
    }
  });

  for (const change of changes) {
    if (
      change.status !== AssistantProposalChangeStatus.PENDING &&
      change.status !== AssistantProposalChangeStatus.FAILED
    ) {
      results.push({ changeId: change.id, status: change.status, error: change.error });
      continue;
    }

    const missingDependencyId = change.dependsOnChangeIds.find(
      (dependencyId) => statusById.get(dependencyId) !== AssistantProposalChangeStatus.APPLIED,
    );

    if (missingDependencyId) {
      const message = 'Este cambio depende de otro cambio que todavia no se ha aplicado.';
      const skipUpdate = await assistantRepo.updateChangeStatus({
        changeId: change.id,
        status: AssistantProposalChangeStatus.SKIPPED,
        error: message,
      });
      if (skipUpdate.count > 0) {
        await assistantRepo.createActionLog({
          threadId: change.proposal.threadId,
          proposalId: change.proposalId,
          changeId: change.id,
          userId,
          action: AssistantActionType.CHANGE_FAILED,
          details: { operationType: change.operationType, blockedByChangeId: missingDependencyId, status: 'SKIPPED' },
        });
        statusById.set(change.id, AssistantProposalChangeStatus.SKIPPED);
      }

      results.push({ changeId: change.id, status: AssistantProposalChangeStatus.SKIPPED, error: message });
      continue;
    }

    try {
      const operation = assistantOperationSchema.parse(change.operation);
      const applied = await applyOperation(userId, input.projectId, operation, tempIdMap);
      const entityId = getCreatedEntityId(operation, applied);
      const target = getQualityTargetForAppliedOperation(operation, applied, tempIdMap);
      const appliedUpdate = await assistantRepo.updateChangeStatus({
        changeId: change.id,
        status: AssistantProposalChangeStatus.APPLIED,
        ...(entityId ? { entityId } : {}),
      });
      if (appliedUpdate.count > 0) {
        if ('tempId' in operation && operation.tempId && entityId) {
          tempIdMap.set(operation.tempId, entityId);
        }

        statusById.set(change.id, AssistantProposalChangeStatus.APPLIED);
        await assistantRepo.createActionLog({
          threadId: change.proposal.threadId,
          proposalId: change.proposalId,
          changeId: change.id,
          userId,
          action: AssistantActionType.CHANGE_APPLIED,
          details: { operationType: change.operationType },
        });
        await recordAssistantAuditEvent({
          projectId: input.projectId,
          userId,
          change: { ...change, entityId: entityId ?? change.entityId },
          action: 'apply',
        });
      }

      if (target) {
        const key =
          target.target === 'requirement'
            ? `requirement:${target.requirementId}`
            : `businessRequirement:${target.businessRequirementId}`;
        qualityTargets.set(key, target);
      }

      results.push({ changeId: change.id, status: AssistantProposalChangeStatus.APPLIED, error: null });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo aplicar el cambio.';
      const failedUpdate = await assistantRepo.updateChangeStatus({
        changeId: change.id,
        status: AssistantProposalChangeStatus.FAILED,
        error: message,
      });
      if (failedUpdate.count > 0) {
        statusById.set(change.id, AssistantProposalChangeStatus.FAILED);
        await assistantRepo.createActionLog({
          threadId: change.proposal.threadId,
          proposalId: change.proposalId,
          changeId: change.id,
          userId,
          action: AssistantActionType.CHANGE_FAILED,
          details: { operationType: change.operationType, error: message },
        });
        await recordAssistantAuditEvent({
          projectId: input.projectId,
          userId,
          change,
          action: 'fail',
          error: message,
        });
      }

      results.push({ changeId: change.id, status: AssistantProposalChangeStatus.FAILED, error: message });
    }
  }

  await refreshProposalStatus(input.proposalId);
  const thread = await assistantRepo.findThreadForUserProject(input.projectId, userId);
  if (!thread) {
    throw new Error('No se pudo cargar el hilo del asistente.');
  }

  return {
    results,
    qualityTargets: Array.from(qualityTargets.values()),
    state: await loadMappedAssistantState(thread.id),
  };
}

export async function rejectAssistantProposalChanges(userId: string, input: AssistantChangeSelectionInput) {
  await findOwnedProject(userId, input.projectId);
  const uniqueChangeIds = [...new Set(input.changeIds)];
  const changes = await assistantRepo.findSelectableChanges({
    projectId: input.projectId,
    userId,
    proposalId: input.proposalId,
    changeIds: uniqueChangeIds,
  });

  if (changes.length !== uniqueChangeIds.length) {
    throw new Error('Uno o más cambios seleccionados no existen en esta propuesta.');
  }

  for (const change of changes) {
    if (
      change.status !== AssistantProposalChangeStatus.PENDING &&
      change.status !== AssistantProposalChangeStatus.FAILED
    ) {
      continue;
    }

    const rejectedUpdate = await assistantRepo.updateChangeStatus({
      changeId: change.id,
      status: AssistantProposalChangeStatus.REJECTED,
    });
    if (rejectedUpdate.count > 0) {
      await assistantRepo.createActionLog({
        threadId: change.proposal.threadId,
        proposalId: change.proposalId,
        changeId: change.id,
        userId,
        action: AssistantActionType.CHANGE_REJECTED,
        details: { operationType: change.operationType },
      });
      await recordAssistantAuditEvent({
        projectId: input.projectId,
        userId,
        change,
        action: 'reject',
      });
    }
  }

  await refreshProposalStatus(input.proposalId);
  const thread = await assistantRepo.findThreadForUserProject(input.projectId, userId);
  if (!thread) {
    throw new Error('No se pudo cargar el hilo del asistente.');
  }

  return loadMappedAssistantState(thread.id);
}

export async function undoAssistantProposalChanges(userId: string, input: AssistantChangeSelectionInput) {
  await findOwnedProject(userId, input.projectId);
  const uniqueChangeIds = [...new Set(input.changeIds)];
  const changes = await assistantRepo.findSelectableChanges({
    projectId: input.projectId,
    userId,
    proposalId: input.proposalId,
    changeIds: uniqueChangeIds,
  });

  if (changes.length !== uniqueChangeIds.length) {
    throw new Error('Uno o mas cambios seleccionados no existen en esta propuesta.');
  }

  const proposalChanges = await assistantRepo.findProposalChangeStatuses(input.proposalId);
  const selectedIds = new Set(uniqueChangeIds);
  const appliedDependentsByDependency = new Map<string, string[]>();

  for (const change of proposalChanges) {
    if (change.status !== AssistantProposalChangeStatus.APPLIED || selectedIds.has(change.id)) {
      continue;
    }

    for (const dependencyId of change.dependsOnChangeIds) {
      appliedDependentsByDependency.set(dependencyId, [
        ...(appliedDependentsByDependency.get(dependencyId) ?? []),
        change.id,
      ]);
    }
  }

  const results: Array<{ changeId: string; status: AssistantProposalChangeStatus; error: string | null }> = [];

  for (const change of [...changes].reverse()) {
    if (change.status !== AssistantProposalChangeStatus.APPLIED) {
      results.push({ changeId: change.id, status: change.status, error: change.error });
      continue;
    }

    const blockingDependentId = appliedDependentsByDependency.get(change.id)?.find((id) => !selectedIds.has(id));
    if (blockingDependentId) {
      const message = 'Este cambio tiene otros cambios aplicados que dependen de el.';
      results.push({ changeId: change.id, status: AssistantProposalChangeStatus.FAILED, error: message });
      continue;
    }

    try {
      const operation = assistantOperationSchema.parse(change.operation);
      await undoOperation(userId, input.projectId, operation, change);
      const undoneUpdate = await assistantRepo.updateChangeStatus({
        changeId: change.id,
        status: AssistantProposalChangeStatus.UNDONE,
        fromStatuses: [AssistantProposalChangeStatus.APPLIED],
      });
      if (undoneUpdate.count > 0) {
        await assistantRepo.createActionLog({
          threadId: change.proposal.threadId,
          proposalId: change.proposalId,
          changeId: change.id,
          userId,
          action: AssistantActionType.CHANGE_UNDONE,
          details: { operationType: change.operationType },
        });
        await recordAssistantAuditEvent({
          projectId: input.projectId,
          userId,
          change,
          action: 'undo',
        });
      }
      results.push({ changeId: change.id, status: AssistantProposalChangeStatus.UNDONE, error: null });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo deshacer el cambio.';
      await assistantRepo.createActionLog({
        threadId: change.proposal.threadId,
        proposalId: change.proposalId,
        changeId: change.id,
        userId,
        action: AssistantActionType.CHANGE_FAILED,
        details: { operationType: change.operationType, undo: true, error: message },
      });
      results.push({ changeId: change.id, status: AssistantProposalChangeStatus.FAILED, error: message });
    }
  }

  await refreshProposalStatus(input.proposalId);
  const thread = await assistantRepo.findThreadForUserProject(input.projectId, userId);
  if (!thread) {
    throw new Error('No se pudo cargar el hilo del asistente.');
  }

  return {
    results,
    state: await loadMappedAssistantState(thread.id),
  };
}
