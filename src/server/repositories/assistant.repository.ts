import { prisma } from '#/db';
import {
  AssistantActionType,
  AssistantClarificationStatus,
  AssistantMessageRole,
  AssistantMessageStatus,
  AssistantProposalChangeStatus,
  AssistantProposalStatus,
  Prisma,
} from '#/generated/prisma/client';
import type {
  AssistantClarificationAnswer,
  AssistantClarificationRequestContent,
} from '#/server/schemas/assistant.schema';

export type PersistableAssistantChange = {
  title: string;
  summary: string;
  operationType: string;
  entityType: string;
  entityId: string | null;
  operation: unknown;
  beforeJson: unknown | null;
  afterJson: unknown | null;
  dependsOnChangeIds: string[];
};

export type PersistableAssistantClarification = AssistantClarificationRequestContent;

function asJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function getTempId(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const tempId = (value as { tempId?: unknown }).tempId;
  return typeof tempId === 'string' && tempId.length > 0 ? tempId : null;
}

export async function getOrCreateThread(projectId: string, userId: string) {
  return prisma.assistantThread.upsert({
    where: {
      projectId_userId: {
        projectId,
        userId,
      },
    },
    create: {
      projectId,
      userId,
      title: 'Asistente del proyecto',
    },
    update: {},
    select: {
      id: true,
      projectId: true,
      userId: true,
      title: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function findThreadForUserProject(projectId: string, userId: string) {
  return prisma.assistantThread.findUnique({
    where: {
      projectId_userId: {
        projectId,
        userId,
      },
    },
    select: {
      id: true,
      projectId: true,
      userId: true,
    },
  });
}

export async function clearThread(threadId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT id FROM "AssistantThread" WHERE id = $1 FOR UPDATE`, threadId);

    const pendingGeneration = await tx.assistantMessage.findFirst({
      where: {
        threadId,
        role: AssistantMessageRole.USER,
        status: AssistantMessageStatus.PENDING_RESPONSE,
      },
      select: { id: true },
    });

    if (pendingGeneration) {
      throw new Error('Espera a que termine la respuesta del asistente antes de limpiar el hilo.');
    }

    await tx.assistantActionLog.deleteMany({
      where: { threadId },
    });
    await tx.assistantClarificationRequest.deleteMany({
      where: { threadId },
    });
    await tx.assistantProposal.deleteMany({
      where: { threadId },
    });
    await tx.assistantMessage.deleteMany({
      where: { threadId },
    });

    return tx.assistantThread.update({
      where: { id: threadId },
      data: {
        userId,
      },
      select: {
        id: true,
      },
    });
  });
}

export async function findThreadState(threadId: string) {
  return prisma.assistantThread.findUnique({
    where: {
      id: threadId,
    },
    include: {
      messages: {
        orderBy: [{ createdAt: 'desc' }],
        take: 80,
      },
      proposals: {
        orderBy: [{ createdAt: 'desc' }],
        take: 30,
        include: {
          changes: {
            orderBy: [{ sequence: 'asc' }],
          },
        },
      },
      clarifications: {
        orderBy: [{ createdAt: 'desc' }],
        take: 30,
      },
    },
  });
}

export async function createUserMessage(threadId: string, content: string, userId: string, assistantContext?: unknown) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT id FROM "AssistantThread" WHERE id = $1 FOR UPDATE`, threadId);

    const pendingGeneration = await tx.assistantMessage.findFirst({
      where: {
        threadId,
        role: AssistantMessageRole.USER,
        status: AssistantMessageStatus.PENDING_RESPONSE,
      },
      select: { id: true },
    });

    if (pendingGeneration) {
      throw new Error('Espera a que termine la respuesta del asistente antes de enviar otro mensaje.');
    }

    const message = await tx.assistantMessage.create({
      data: {
        threadId,
        role: AssistantMessageRole.USER,
        content,
        status: AssistantMessageStatus.PENDING_RESPONSE,
        assistantContext: assistantContext === undefined ? Prisma.JsonNull : asJson(assistantContext),
      },
    });

    await tx.assistantActionLog.create({
      data: {
        threadId,
        userId,
        action: AssistantActionType.MESSAGE_CREATED,
        details: asJson({ messageId: message.id, role: message.role }),
      },
    });

    return message;
  });
}

export async function createAssistantResponse(input: {
  threadId: string;
  userId: string;
  content: string;
  proposal: {
    title: string;
    summary: string;
    changes: PersistableAssistantChange[];
  } | null;
  clarification: PersistableAssistantClarification | null;
  completeUserMessageId?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const assistantMessage = await tx.assistantMessage.create({
      data: {
        threadId: input.threadId,
        role: AssistantMessageRole.ASSISTANT,
        content: input.content,
        status: AssistantMessageStatus.COMPLETED,
      },
    });

    await tx.assistantActionLog.create({
      data: {
        threadId: input.threadId,
        userId: input.userId,
        action: AssistantActionType.MESSAGE_CREATED,
        details: asJson({ messageId: assistantMessage.id, role: assistantMessage.role }),
      },
    });

    let clarification = null;

    if (input.clarification) {
      clarification = await tx.assistantClarificationRequest.create({
        data: {
          threadId: input.threadId,
          assistantMessageId: assistantMessage.id,
          status: AssistantClarificationStatus.PENDING,
          title: input.clarification.title,
          summary: input.clarification.summary,
          questions: asJson(input.clarification.questions),
          answers: Prisma.JsonNull,
        },
      });

      await tx.assistantActionLog.create({
        data: {
          threadId: input.threadId,
          userId: input.userId,
          action: AssistantActionType.CLARIFICATION_CREATED,
          details: asJson({
            clarificationRequestId: clarification.id,
            questionCount: input.clarification.questions.length,
          }),
        },
      });
    }

    if (!input.proposal || input.proposal.changes.length === 0) {
      if (input.completeUserMessageId) {
        await tx.assistantMessage.update({
          where: { id: input.completeUserMessageId },
          data: {
            status: AssistantMessageStatus.COMPLETED,
            errorMessage: null,
          },
        });
      }

      return {
        assistantMessage,
        proposal: null,
        clarification,
      };
    }

    const proposal = await tx.assistantProposal.create({
      data: {
        threadId: input.threadId,
        assistantMessageId: assistantMessage.id,
        title: input.proposal.title,
        summary: input.proposal.summary,
        status: AssistantProposalStatus.PENDING,
      },
    });

    const tempChangeIds = new Map<string, string>();
    const changes = [];

    for (const [index, change] of input.proposal.changes.entries()) {
      const createdChange = await tx.assistantProposalChange.create({
        data: {
          proposalId: proposal.id,
          sequence: index + 1,
          status: AssistantProposalChangeStatus.PENDING,
          operationType: change.operationType,
          entityType: change.entityType,
          entityId: change.entityId,
          title: change.title,
          summary: change.summary,
          operation: asJson(change.operation),
          beforeJson: change.beforeJson == null ? Prisma.JsonNull : asJson(change.beforeJson),
          afterJson: change.afterJson == null ? Prisma.JsonNull : asJson(change.afterJson),
          dependsOnChangeIds: change.dependsOnChangeIds.map((id) => tempChangeIds.get(id) ?? id),
        },
      });

      const tempId = getTempId(change.operation);
      if (tempId) {
        tempChangeIds.set(tempId, createdChange.id);
      }

      changes.push(createdChange);
    }

    await tx.assistantActionLog.create({
      data: {
        threadId: input.threadId,
        proposalId: proposal.id,
        userId: input.userId,
        action: AssistantActionType.PROPOSAL_CREATED,
        details: asJson({
          proposalId: proposal.id,
          changeCount: changes.length,
        }),
      },
    });

    if (input.completeUserMessageId) {
      await tx.assistantMessage.update({
        where: { id: input.completeUserMessageId },
        data: {
          status: AssistantMessageStatus.COMPLETED,
          errorMessage: null,
        },
      });
    }

    return {
      assistantMessage,
      proposal: {
        ...proposal,
        changes,
      },
      clarification,
    };
  });
}

export async function markUserMessageFailed(messageId: string, errorMessage: string) {
  return prisma.assistantMessage.update({
    where: { id: messageId },
    data: {
      status: AssistantMessageStatus.FAILED,
      errorMessage,
    },
  });
}

export async function findUserMessageForRetry(input: { messageId: string; projectId: string; userId: string }) {
  return prisma.assistantMessage.findFirst({
    where: {
      id: input.messageId,
      role: AssistantMessageRole.USER,
      status: AssistantMessageStatus.FAILED,
      thread: {
        projectId: input.projectId,
        userId: input.userId,
      },
    },
    select: {
      id: true,
      threadId: true,
      content: true,
      assistantContext: true,
    },
  });
}

export async function resetUserMessageForRetry(messageId: string) {
  return prisma.$transaction(async (tx) => {
    const message = await tx.assistantMessage.findUnique({
      where: { id: messageId },
      select: { threadId: true, status: true },
    });

    if (!message || message.status !== AssistantMessageStatus.FAILED) {
      throw new Error('El mensaje no se puede reintentar.');
    }

    await tx.$executeRawUnsafe(`SELECT id FROM "AssistantThread" WHERE id = $1 FOR UPDATE`, message.threadId);

    const pendingGeneration = await tx.assistantMessage.findFirst({
      where: {
        threadId: message.threadId,
        role: AssistantMessageRole.USER,
        status: AssistantMessageStatus.PENDING_RESPONSE,
      },
      select: { id: true },
    });

    if (pendingGeneration) {
      throw new Error('Espera a que termine la respuesta del asistente antes de reintentar.');
    }

    return tx.assistantMessage.update({
      where: { id: messageId },
      data: {
        status: AssistantMessageStatus.PENDING_RESPONSE,
        errorMessage: null,
      },
    });
  });
}

export async function findClarificationByIdForThread(threadId: string, clarificationRequestId: string) {
  return prisma.assistantClarificationRequest.findFirst({
    where: {
      id: clarificationRequestId,
      threadId,
    },
  });
}

export async function findPendingClarificationForThread(threadId: string) {
  return prisma.assistantClarificationRequest.findFirst({
    where: {
      threadId,
      status: AssistantClarificationStatus.PENDING,
    },
    orderBy: [{ createdAt: 'desc' }],
  });
}

export async function findPendingClarificationForUserProject(input: {
  projectId: string;
  userId: string;
  clarificationRequestId: string;
}) {
  return prisma.assistantClarificationRequest.findFirst({
    where: {
      id: input.clarificationRequestId,
      status: AssistantClarificationStatus.PENDING,
      thread: {
        projectId: input.projectId,
        userId: input.userId,
      },
    },
    include: {
      thread: {
        select: {
          id: true,
          projectId: true,
          userId: true,
        },
      },
    },
  });
}

export async function answerClarification(input: {
  threadId: string;
  clarificationRequestId: string;
  userId: string;
  content: string;
  answers: AssistantClarificationAnswer[];
  assistantContext?: unknown;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT id FROM "AssistantThread" WHERE id = $1 FOR UPDATE`, input.threadId);

    const pendingGeneration = await tx.assistantMessage.findFirst({
      where: {
        threadId: input.threadId,
        role: AssistantMessageRole.USER,
        status: AssistantMessageStatus.PENDING_RESPONSE,
      },
      select: { id: true },
    });

    if (pendingGeneration) {
      throw new Error('Espera a que termine la respuesta del asistente antes de enviar otro mensaje.');
    }

    const clarification = await tx.assistantClarificationRequest.update({
      where: {
        id: input.clarificationRequestId,
      },
      data: {
        status: AssistantClarificationStatus.ANSWERED,
        answers: asJson(input.answers),
      },
    });

    const message = await tx.assistantMessage.create({
      data: {
        threadId: input.threadId,
        role: AssistantMessageRole.USER,
        content: input.content,
        status: AssistantMessageStatus.PENDING_RESPONSE,
        assistantContext: input.assistantContext === undefined ? Prisma.JsonNull : asJson(input.assistantContext),
      },
    });

    await tx.assistantActionLog.create({
      data: {
        threadId: input.threadId,
        userId: input.userId,
        action: AssistantActionType.MESSAGE_CREATED,
        details: asJson({ messageId: message.id, role: message.role, source: 'clarification_answer' }),
      },
    });

    await tx.assistantActionLog.create({
      data: {
        threadId: input.threadId,
        userId: input.userId,
        action: AssistantActionType.CLARIFICATION_ANSWERED,
        details: asJson({
          clarificationRequestId: input.clarificationRequestId,
          messageId: message.id,
          answerCount: input.answers.length,
        }),
      },
    });

    return { clarification, message };
  });
}

export async function dismissClarification(input: {
  threadId: string;
  clarificationRequestId: string;
  userId: string;
}) {
  return prisma.$transaction(async (tx) => {
    const clarification = await tx.assistantClarificationRequest.update({
      where: {
        id: input.clarificationRequestId,
      },
      data: {
        status: AssistantClarificationStatus.DISMISSED,
      },
    });

    await tx.assistantActionLog.create({
      data: {
        threadId: input.threadId,
        userId: input.userId,
        action: AssistantActionType.CLARIFICATION_DISMISSED,
        details: asJson({ clarificationRequestId: input.clarificationRequestId }),
      },
    });

    return clarification;
  });
}

export async function findSelectableChanges(input: {
  projectId: string;
  userId: string;
  proposalId: string;
  changeIds: string[];
}) {
  return prisma.assistantProposalChange.findMany({
    where: {
      id: {
        in: input.changeIds,
      },
      proposalId: input.proposalId,
      proposal: {
        thread: {
          projectId: input.projectId,
          userId: input.userId,
        },
      },
    },
    orderBy: [{ sequence: 'asc' }],
    include: {
      proposal: {
        select: {
          id: true,
          threadId: true,
          status: true,
        },
      },
    },
  });
}

export async function updateChangeStatus(input: {
  changeId: string;
  status: AssistantProposalChangeStatus;
  error?: string | null;
  entityId?: string | null;
  /** When set, only transition from these statuses (concurrency guard). */
  fromStatuses?: AssistantProposalChangeStatus[];
}) {
  const from = input.fromStatuses ?? [AssistantProposalChangeStatus.PENDING, AssistantProposalChangeStatus.FAILED];

  return prisma.assistantProposalChange.updateMany({
    where: {
      id: input.changeId,
      status: { in: from },
    },
    data: {
      status: input.status,
      error: input.error ?? null,
      ...(input.entityId !== undefined ? { entityId: input.entityId } : {}),
    },
  });
}

export async function updateProposalStatus(proposalId: string, status: AssistantProposalStatus) {
  return prisma.assistantProposal.update({
    where: {
      id: proposalId,
    },
    data: {
      status,
    },
  });
}

export async function findProposalChangeStatuses(proposalId: string) {
  return prisma.assistantProposalChange.findMany({
    where: {
      proposalId,
    },
    select: {
      id: true,
      status: true,
      entityId: true,
      operation: true,
      dependsOnChangeIds: true,
    },
  });
}

export async function createActionLog(input: {
  threadId: string;
  proposalId?: string | null;
  changeId?: string | null;
  userId: string;
  action: AssistantActionType;
  details?: unknown;
}) {
  return prisma.assistantActionLog.create({
    data: {
      threadId: input.threadId,
      proposalId: input.proposalId ?? null,
      changeId: input.changeId ?? null,
      userId: input.userId,
      action: input.action,
      details: input.details == null ? Prisma.JsonNull : asJson(input.details),
    },
  });
}

export {
  AssistantActionType,
  AssistantClarificationStatus,
  AssistantMessageStatus,
  AssistantProposalChangeStatus,
  AssistantProposalStatus,
};
