import * as assistantRepo from '#/server/repositories/assistant.repository';
import {
  assistantClarificationAnswerSchema,
  assistantClarificationQuestionSchema,
} from '#/server/schemas/assistant.schema';

type AssistantDbState = NonNullable<Awaited<ReturnType<typeof assistantRepo.findThreadState>>>;

function mapClarification(clarification: AssistantDbState['clarifications'][number]) {
  return {
    id: clarification.id,
    assistantMessageId: clarification.assistantMessageId,
    status: clarification.status,
    title: clarification.title,
    summary: clarification.summary,
    questions: assistantClarificationQuestionSchema.array().parse(clarification.questions),
    answers:
      clarification.answers == null ? null : assistantClarificationAnswerSchema.array().parse(clarification.answers),
    createdAt: clarification.createdAt.toISOString(),
    updatedAt: clarification.updatedAt.toISOString(),
  };
}

export function mapAssistantState(state: AssistantDbState) {
  const proposalsByMessageId = new Map<string, string[]>();
  const messages = [...state.messages].sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());

  state.proposals.forEach((proposal) => {
    if (!proposal.assistantMessageId) {
      return;
    }

    proposalsByMessageId.set(proposal.assistantMessageId, [
      ...(proposalsByMessageId.get(proposal.assistantMessageId) ?? []),
      proposal.id,
    ]);
  });
  const pendingClarification = state.clarifications.find((clarification) => clarification.status === 'PENDING') ?? null;

  return {
    threadId: state.id,
    messages: messages.map((message) => ({
      id: message.id,
      role: message.role === 'USER' ? ('user' as const) : ('assistant' as const),
      content: message.content,
      createdAt: message.createdAt.toISOString(),
      proposalIds: proposalsByMessageId.get(message.id) ?? [],
      status: message.role === 'USER' ? message.status : ('COMPLETED' as const),
      errorMessage: message.role === 'USER' ? message.errorMessage : null,
    })),
    proposals: state.proposals.map((proposal) => ({
      id: proposal.id,
      assistantMessageId: proposal.assistantMessageId,
      title: proposal.title,
      summary: proposal.summary,
      status: proposal.status,
      createdAt: proposal.createdAt.toISOString(),
      updatedAt: proposal.updatedAt.toISOString(),
      changes: proposal.changes.map((change) => ({
        id: change.id,
        proposalId: change.proposalId,
        sequence: change.sequence,
        status: change.status,
        operationType: change.operationType,
        entityType: change.entityType,
        entityId: change.entityId,
        title: change.title,
        summary: change.summary,
        operation: change.operation,
        before: change.beforeJson,
        after: change.afterJson,
        dependsOnChangeIds: change.dependsOnChangeIds,
        error: change.error,
        createdAt: change.createdAt.toISOString(),
        updatedAt: change.updatedAt.toISOString(),
      })),
    })),
    pendingClarification: pendingClarification ? mapClarification(pendingClarification) : null,
  };
}

export async function loadMappedAssistantState(threadId: string) {
  const state = await assistantRepo.findThreadState(threadId);
  if (!state) {
    throw new Error('No se pudo cargar el hilo del asistente.');
  }

  return mapAssistantState(state);
}
