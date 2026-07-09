'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { ChevronDownIcon, FileDiffIcon, LoaderCircleIcon, RefreshCwIcon, SparklesIcon, Trash2Icon } from 'lucide-react';
import { useStickToBottomContext } from 'use-stick-to-bottom';

import {
  Artifact,
  ArtifactActions,
  ArtifactContent,
  ArtifactDescription,
  ArtifactTitle,
} from '#/components/ai-elements/artifact';
import { Conversation, ConversationContent, ConversationScrollButton } from '#/components/ai-elements/conversation';
import {
  Message,
  MessageAction,
  MessageActions,
  MessageContent,
  MessageResponse,
} from '#/components/ai-elements/message';
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
} from '#/components/ai-elements/prompt-input';
import type { PromptInputMessage } from '#/components/ai-elements/prompt-input';
import { Suggestion, Suggestions } from '#/components/ai-elements/suggestion';
import { Task, TaskContent, TaskItem, TaskTrigger } from '#/components/ai-elements/task';
import { Alert, AlertDescription, AlertTitle } from '#/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog';
import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '#/components/ui/collapsible';
import { Separator } from '#/components/ui/separator';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import {
  useAnswerProjectAssistantClarificationMutation,
  useApplyAssistantProposalChangesMutation,
  useClearProjectAssistantThreadMutation,
  useDismissProjectAssistantClarificationMutation,
  useRejectAssistantProposalChangesMutation,
  useRetryProjectAssistantMessageMutation,
  useSendProjectAssistantMessageMutation,
  useUndoAssistantProposalChangesMutation,
} from '#/hooks/project-workspace/use-workspace-persistence';
import { useProjectAssistantStateQuery } from '#/hooks/project-workspace/use-workspace-queries';
import { assistantChatPromptMaxLength } from '#/lib/assistant/constants';
import { cn } from '#/lib/utils';
import type { AssistantProposal, AssistantState } from './types';
import AssistantClarificationCard from './clarification-card';
import AssistantProposalReviewDialog from './proposal-review';
import type { ProposalLabelResolver } from './field-presentation';

function getProposalCounts(proposal: AssistantProposal) {
  return {
    pending: proposal.changes.filter((change) => change.status === 'PENDING').length,
    applied: proposal.changes.filter((change) => change.status === 'APPLIED').length,
    undone: proposal.changes.filter((change) => change.status === 'UNDONE').length,
    rejected: proposal.changes.filter((change) => change.status === 'REJECTED').length,
    failed: proposal.changes.filter((change) => change.status === 'FAILED').length,
  };
}

function getAssistantSuggestions(activeSection: string) {
  const shared = ['Revisar calidad del proyecto', 'Detectar inconsistencias y proponer mejoras'];

  if (activeSection === 'overview') {
    return ['Completar informacion general', 'Crear alcance inicial', ...shared];
  }

  if (activeSection === 'module') {
    return ['Crear requerimientos iniciales', 'Completar este modulo', 'Organizar submodulos', ...shared];
  }

  if (activeSection === 'businessRequirements') {
    return ['Crear requerimientos derivados', 'Mejorar estos requerimientos de negocio', ...shared];
  }

  if (activeSection === 'glossary') {
    return ['Crear terminos del glosario', 'Detectar terminos faltantes', ...shared];
  }

  if (activeSection === 'roles') {
    return ['Crear roles iniciales', 'Completar objetivos de roles', ...shared];
  }

  return shared;
}

function AssistantConversationAutoScroll({ messages }: { messages: { id: string }[] }) {
  const rightPanelTab = useProjectWorkspaceStore((state) => state.rightPanelTab);
  const { scrollToBottom } = useStickToBottomContext();
  const lastMessageId = messages.at(-1)?.id ?? '';
  const prevTabRef = useRef(rightPanelTab);
  const prevLastMessageIdRef = useRef(lastMessageId);

  useLayoutEffect(() => {
    const switchedToAssistant = rightPanelTab === 'assistant' && prevTabRef.current !== 'assistant';
    const newTailMessage = lastMessageId !== prevLastMessageIdRef.current;

    if (switchedToAssistant || newTailMessage) {
      void scrollToBottom('instant');
    }

    prevTabRef.current = rightPanelTab;
    prevLastMessageIdRef.current = lastMessageId;
  }, [rightPanelTab, lastMessageId, scrollToBottom]);

  return null;
}

function AssistantGenerationTask() {
  return (
    <Task className="w-full rounded-md border bg-muted/30 p-3" defaultOpen>
      <TaskTrigger title="Preparando propuesta" />
      <TaskContent>
        <TaskItem status="in_progress">Generando respuesta del asistente</TaskItem>
        <TaskItem>Validando estructura y cambios propuestos</TaskItem>
        <TaskItem>Reintentando automaticamente si la salida no es valida</TaskItem>
      </TaskContent>
    </Task>
  );
}

function AssistantProposalArtifact({
  proposal,
  onReview,
  compact = false,
}: {
  proposal: AssistantProposal;
  onReview: (proposal: AssistantProposal) => void;
  compact?: boolean;
}) {
  const counts = getProposalCounts(proposal);
  const hasPendingActions = counts.pending > 0 || counts.failed > 0;
  const isResolved = !hasPendingActions;

  return (
    <Collapsible className="min-w-0" defaultOpen={hasPendingActions}>
      <Artifact
        className={cn(
          'min-w-0 bg-card/90',
          compact ? 'shadow-none' : null,
          isResolved ? 'border-border/60 bg-muted/20' : null,
        )}
      >
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className={cn(
              'group flex w-full items-center gap-1 border-b bg-muted/50 text-left transition-colors',
              'hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2',
              compact ? 'px-3 py-3' : 'px-4 py-3',
            )}
          >
            <div className="flex size-7 shrink-0 items-center justify-center">
              <FileDiffIcon className="size-4 text-muted-foreground" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <ArtifactTitle className="truncate">{proposal.title}</ArtifactTitle>
              </div>
            </div>
            <ChevronDownIcon className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent
          className={cn(
            'outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-top-1 data-[state=open]:animate-in data-[state=open]:slide-in-from-top-1',
          )}
        >
          <ArtifactContent className={cn('flex flex-col gap-2', compact ? 'px-3 py-2' : 'px-4 py-3')}>
            <ArtifactDescription className="line-clamp-3 text-xs leading-5">{proposal.summary}</ArtifactDescription>
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              {counts.pending > 0 ? (
                <span>
                  {counts.pending} pendiente{counts.pending === 1 ? '' : 's'}
                </span>
              ) : null}
              {counts.applied > 0 ? (
                <span>
                  {counts.applied} aplicado{counts.applied === 1 ? '' : 's'}
                </span>
              ) : null}
              {counts.rejected > 0 ? (
                <span>
                  {counts.rejected} rechazado{counts.rejected === 1 ? '' : 's'}
                </span>
              ) : null}
              {counts.undone > 0 ? (
                <span>
                  {counts.undone} deshecho{counts.undone === 1 ? '' : 's'}
                </span>
              ) : null}
              {counts.failed > 0 ? <span>{counts.failed} con error</span> : null}
              {isResolved ? <span>Sin acciones pendientes</span> : null}
            </div>
            <ArtifactActions className="w-full shrink-0">
              <Button
                className="w-full"
                size="sm"
                variant={hasPendingActions ? 'outline' : 'ghost'}
                onClick={() => onReview(proposal)}
              >
                <FileDiffIcon className="size-4" data-icon="inline-start" />
                Ver cambios
              </Button>
            </ArtifactActions>
          </ArtifactContent>
        </CollapsibleContent>
      </Artifact>
    </Collapsible>
  );
}

export function AssistantPanel() {
  const [draft, setDraft] = useState('');
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [reviewProposalId, setReviewProposalId] = useState<string | null>(null);
  const [selectedChangeIds, setSelectedChangeIds] = useState<string[]>([]);
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const labelResolver = useMemo<ProposalLabelResolver>(
    () => ({
      moduleName: (id) => {
        if (!Object.hasOwn(workspace.modulesById, id)) return null;
        return workspace.modulesById[id].name;
      },
      requirementName: (id) => {
        if (!Object.hasOwn(workspace.requirementsById, id)) return null;
        const r = workspace.requirementsById[id];
        return `${r.code}: ${r.title}`;
      },
      businessRequirementName: (id) => {
        if (!Object.hasOwn(workspace.businessRequirementsById, id)) return null;
        const br = workspace.businessRequirementsById[id];
        const title = br.title?.trim() || br.text.trim() || 'Sin título';
        return `${br.code}: ${title}`;
      },
      categoryName: (id) => {
        const c = workspace.businessRequirementCatalogs.categories.find((x) => x.id === id);
        return c ? c.name : null;
      },
      sourceTypeName: (id) => {
        const s = workspace.businessRequirementCatalogs.sourceTypes.find((x) => x.id === id);
        return s ? s.name : null;
      },
      projectTypeName: (id) => {
        const p = workspace.overview.projectTypes.find((x) => x.id === id);
        return p ? p.name : null;
      },
      glossaryTermName: (id) => {
        if (!Object.hasOwn(workspace.glossaryTermsById, id)) return null;
        return workspace.glossaryTermsById[id].term;
      },
      businessRequirementStateLabel: (code) => {
        if (code == null || code === '') return null;
        const s = workspace.businessRequirementCatalogs.states.find((x) => x.value === code);
        return s ? s.label : null;
      },
    }),
    [workspace],
  );
  const activeSection = useProjectWorkspaceStore((state) => state.activeSection);
  const selectedModuleId = useProjectWorkspaceStore((state) => state.selectedModuleId);
  const focusedSubmoduleId = useProjectWorkspaceStore((state) => state.focusedSubmoduleId);
  const selectedRequirementId = useProjectWorkspaceStore((state) => state.selectedRequirementId);
  const selectedBusinessRequirementId = useProjectWorkspaceStore((state) => state.selectedBusinessRequirementId);
  const selectedGlossaryTermId = useProjectWorkspaceStore((state) => state.selectedGlossaryTermId);
  const selectedRoleId = useProjectWorkspaceStore((state) => state.selectedRoleId);
  const assistantQuery = useProjectAssistantStateQuery(workspace.project.id);
  const sendMessageMutation = useSendProjectAssistantMessageMutation(workspace.project.id);
  const retryMessageMutation = useRetryProjectAssistantMessageMutation(workspace.project.id);
  const clearThreadMutation = useClearProjectAssistantThreadMutation(workspace.project.id);
  const answerClarificationMutation = useAnswerProjectAssistantClarificationMutation(workspace.project.id);
  const dismissClarificationMutation = useDismissProjectAssistantClarificationMutation(workspace.project.id);
  const applyChangesMutation = useApplyAssistantProposalChangesMutation(workspace.project.id);
  const rejectChangesMutation = useRejectAssistantProposalChangesMutation(workspace.project.id);
  const undoChangesMutation = useUndoAssistantProposalChangesMutation(workspace.project.id);

  const assistantState = assistantQuery.data as AssistantState | undefined;
  const messages = assistantState?.messages ?? [];
  const pendingClarification = assistantState?.pendingClarification ?? null;
  const proposals = assistantState?.proposals ?? [];
  const pendingProposals = proposals.filter((proposal) =>
    proposal.changes.some((change) => change.status === 'PENDING' || change.status === 'FAILED'),
  );
  const reviewProposal = proposals.find((proposal) => proposal.id === reviewProposalId) ?? null;
  const isClarificationPending = answerClarificationMutation.isPending || dismissClarificationMutation.isPending;
  const isSending =
    sendMessageMutation.isPending || retryMessageMutation.isPending || answerClarificationMutation.isPending;
  const hasThreadContent = messages.length > 0 || proposals.length > 0 || Boolean(pendingClarification);
  const suggestions = getAssistantSuggestions(activeSection);
  const showSuggestions = !pendingClarification && !isSending && !draft.trim();

  const buildAssistantContext = () => ({
    activeSection,
    selectedModuleId,
    focusedSubmoduleId,
    selectedRequirementId,
    selectedBusinessRequirementId,
    selectedGlossaryTermId,
    selectedRoleId,
  });

  const openReview = (proposal: AssistantProposal) => {
    const pendingChangeIds = proposal.changes
      .filter((change) => change.status === 'PENDING' || change.status === 'FAILED')
      .map((change) => change.id);
    setReviewProposalId(proposal.id);
    setSelectedChangeIds(
      pendingChangeIds.length > 0
        ? pendingChangeIds
        : proposal.changes.filter((change) => change.status === 'APPLIED').map((change) => change.id),
    );
  };

  const submitMessage = (rawPrompt: string) => {
    const prompt = rawPrompt.trim();
    if (!prompt || prompt.length > assistantChatPromptMaxLength) {
      return;
    }

    if (pendingClarification || isSending) {
      return;
    }

    setDraft('');
    sendMessageMutation.mutate({
      prompt,
      context: buildAssistantContext(),
    });
  };

  const handleDraftKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) {
      return;
    }

    event.preventDefault();
    submitMessage(draft);
  };

  const promptTooLong = draft.length > assistantChatPromptMaxLength;

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <Conversation className="min-h-0 flex-1">
        <AssistantConversationAutoScroll messages={messages} />
        <ConversationContent className="gap-6 px-4 py-4">
          {assistantQuery.isPending ? (
            <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-3 text-sm text-muted-foreground">
              <LoaderCircleIcon className="animate-spin" data-icon="inline-start" />
              Cargando historial...
            </div>
          ) : null}

          {assistantQuery.isError ? (
            <Alert variant="destructive">
              <AlertTitle>No se pudo cargar el asistente</AlertTitle>
              <AlertDescription>Ocurrio un error cargando el historial. Intenta recargar la vista.</AlertDescription>
            </Alert>
          ) : null}

          {messages.length === 0 && !assistantQuery.isPending && !assistantQuery.isError ? (
            <Alert>
              <SparklesIcon data-icon="inline-start" />
              <AlertTitle>Listo para ayudarte</AlertTitle>
              <AlertDescription>
                Pide crear, editar, eliminar o analizar elementos del proyecto. Los cambios quedaran como propuesta.
              </AlertDescription>
            </Alert>
          ) : null}

          {messages.map((message) => {
            const isUser = message.role === 'user';
            const inlineProposals = !isUser
              ? proposals.filter((proposal) => proposal.assistantMessageId === message.id)
              : [];

            return (
              <Message key={message.id} from={isUser ? 'user' : 'assistant'}>
                <MessageContent>
                  <MessageResponse>{message.content}</MessageResponse>
                  {isUser && message.status === 'FAILED' ? (
                    <div className="mt-3 space-y-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                      <p className="font-medium">No se pudo obtener la respuesta del asistente.</p>
                      <MessageActions className="mt-0">
                        <MessageAction
                          disabled={retryMessageMutation.isPending || Boolean(pendingClarification)}
                          label="Reintentar"
                          onClick={() => retryMessageMutation.mutate(message.id)}
                        >
                          <RefreshCwIcon className="size-3" data-icon="inline-start" />
                          Reintentar
                        </MessageAction>
                      </MessageActions>
                    </div>
                  ) : null}
                  {/* <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-3 text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                    <span>{isUser ? 'Tu' : 'Asistente'}</span>
                    <span>{formatTime(message.createdAt)}</span>
                  </div> */}

                  {inlineProposals.length > 0 ? (
                    <div className="mt-2 flex min-w-0 flex-col gap-2">
                      {inlineProposals.map((proposal) => (
                        <AssistantProposalArtifact
                          compact
                          key={proposal.id}
                          onReview={openReview}
                          proposal={proposal}
                        />
                      ))}
                    </div>
                  ) : null}
                </MessageContent>
              </Message>
            );
          })}

          {isSending ? (
            <Message from="assistant">
              <MessageContent>
                <AssistantGenerationTask />
              </MessageContent>
            </Message>
          ) : null}

        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <Separator />

      <div className="flex min-w-0 flex-col gap-3 px-4 py-4">
        {hasThreadContent ? (
          <div className="flex min-w-0 justify-end">
            <Button
              className="shrink-0"
              disabled={isSending || clearThreadMutation.isPending}
              onClick={() => setClearDialogOpen(true)}
              size="sm"
              type="button"
              variant="ghost"
            >
              <Trash2Icon className="size-4" data-icon="inline-start" />
              Limpiar
            </Button>
          </div>
        ) : null}

        {pendingClarification ? (
          <AssistantClarificationCard
            clarification={pendingClarification}
            isPending={isClarificationPending}
            onAnswer={(answers) => {
              answerClarificationMutation.mutate({
                clarificationRequestId: pendingClarification.id,
                answers,
                context: buildAssistantContext(),
              });
            }}
            onDismiss={() => {
              dismissClarificationMutation.mutate({
                clarificationRequestId: pendingClarification.id,
              });
            }}
          />
        ) : null}

        {showSuggestions ? (
          <Suggestions>
            {suggestions.map((suggestion) => (
              <Suggestion
                key={suggestion}
                onClick={(value) => submitMessage(value)}
                suggestion={suggestion}
                variant="secondary"
              />
            ))}
          </Suggestions>
        ) : null}

        <PromptInput
          className="gap-3"
          onSubmit={(message: PromptInputMessage, event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            submitMessage(message.text || draft);
          }}
        >
          <PromptInputTextarea
            className="w-full field-sizing-fixed"
            disabled={Boolean(pendingClarification) || isSending}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleDraftKeyDown}
            placeholder={
              pendingClarification
                ? 'Responde la aclaracion pendiente para continuar.'
                : 'Crea, edita o analiza elementos del proyecto.'
            }
            rows={4}
            value={draft}
          />
          <PromptInputFooter className="flex w-full items-center justify-between gap-3">
            <p className={cn('text-xs', promptTooLong ? 'text-destructive' : 'text-muted-foreground')}>
              {draft.length}/{assistantChatPromptMaxLength}
            </p>
            <PromptInputSubmit
              disabled={!draft.trim() || Boolean(pendingClarification) || isSending || promptTooLong}
              status={isSending ? 'submitted' : 'ready'}
            />
          </PromptInputFooter>
        </PromptInput>
      </div>

      <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/15">
              <Trash2Icon className="text-destructive" />
            </AlertDialogMedia>
            <AlertDialogTitle>Limpiar historial</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminaran los mensajes, aclaraciones y propuestas de este hilo. Los cambios ya aplicados al proyecto
              se mantienen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={clearThreadMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={clearThreadMutation.isPending || isSending}
              onClick={() => {
                clearThreadMutation.mutate(undefined, {
                  onSuccess: () => {
                    setClearDialogOpen(false);
                    setReviewProposalId(null);
                    setSelectedChangeIds([]);
                  },
                });
              }}
              variant="destructive"
            >
              Limpiar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AssistantProposalReviewDialog
        labelResolver={labelResolver}
        isPending={applyChangesMutation.isPending || rejectChangesMutation.isPending || undoChangesMutation.isPending}
        pendingAction={
          undoChangesMutation.isPending
            ? 'undo'
            : applyChangesMutation.isPending
              ? 'apply'
              : rejectChangesMutation.isPending
                ? 'reject'
                : null
        }
        onApply={(changeIds) => {
          if (!reviewProposal) return;
          applyChangesMutation.mutate(
            {
              proposalId: reviewProposal.id,
              changeIds,
            },
            {
              onSuccess: () => setReviewProposalId(null),
            },
          );
        }}
        onOpenChange={(open) => {
          if (!open) {
            setReviewProposalId(null);
          }
        }}
        onReject={(changeIds) => {
          if (!reviewProposal) return;
          rejectChangesMutation.mutate(
            {
              proposalId: reviewProposal.id,
              changeIds,
            },
            {
              onSuccess: () => setReviewProposalId(null),
            },
          );
        }}
        onUndo={(changeIds) => {
          if (!reviewProposal) return;
          undoChangesMutation.mutate(
            {
              proposalId: reviewProposal.id,
              changeIds,
            },
            {
              onSuccess: () => setReviewProposalId(null),
            },
          );
        }}
        proposal={reviewProposal}
        selectedChangeIds={selectedChangeIds}
        setSelectedChangeIds={setSelectedChangeIds}
      />
    </div>
  );
}
