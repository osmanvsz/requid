import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangleIcon,
  BookTextIcon,
  CheckIcon,
  Loader2Icon,
  PanelLeftIcon,
  PenLineIcon,
  RefreshCwIcon,
  SkipForwardIcon,
  SparklesIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '#/components/ui/button';
import { Checkbox } from '#/components/ui/checkbox';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '#/components/ui/empty';
import { Progress } from '#/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '#/components/ui/radio-group';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '#/components/ui/resizable';
import { ScrollArea } from '#/components/ui/scroll-area';
import { Sidebar, SidebarInset, SidebarProvider, SidebarRail } from '#/components/ui/sidebar';

import {
  initialDataWorkspaceQueryKeys,
  projectInitialDataStatusQueryKey,
  usePersistedWorkspaceSections,
  useWorkspaceBootstrap,
} from '#/hooks/project-workspace/use-workspace-persistence';
import { ProjectWorkspaceCenter } from './ProjectWorkspaceCenter';
import { ProjectWorkspaceLoadingScreen } from './ProjectWorkspaceLoadingScreen';
import { ProjectWorkspaceRightPanel } from './right-panel/ProjectWorkspaceRightPanel';
import ProjectWorkspaceSidebar from './sidebar/ProjectWorkspaceSidebar';
import {
  ProjectWorkspaceProvider,
  useProjectWorkspaceStore,
} from '#/hooks/project-workspace/use-project-workspace-store';
import { WorkspaceSyncProvider } from '#/hooks/project-workspace/use-workspace-sync';
import { useViewport } from '#/hooks/project-workspace/use-viewport';
import { createWorkspaceSearchIndex } from './utils';
import type { WorkspaceSection } from './types';
import {
  completeProjectClarifyingQuestionsFn,
  ensureProjectInitialDataFn,
  getProjectClarifyingQuestionsFn,
  getProjectInitialDataStatusFn,
  skipProjectInitialDataFn,
} from '#/server/fn/projects.fn';
import { cn } from '#/lib/utils';

const DESKTOP_MIN_WIDTH = 1280;
const DESKTOP_MIN_HEIGHT = 720;
const WORKSPACE_VIEW_STORAGE_PREFIX = 'project-workspace:view';
const SIDEBAR_CLOSE_ANIMATION_MS = 200;

function getSafeProjectWorkspaceErrorMessage(error: Error | null | undefined, fallback: string) {
  return getSafeProjectWorkspaceMessage(error?.message, fallback);
}

function getSafeProjectWorkspaceMessage(value: string | null | undefined, fallback: string) {
  const message = value?.trim();
  if (!message || message.includes('\n') || message.includes('PrismaClient') || /^[A-Z_]+:/.test(message)) {
    return fallback;
  }

  return message;
}

export function ProjectWorkspace({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const ensureRequestedRef = useRef(false);
  const refreshedGeneratedWorkspaceRef = useRef(false);
  const previousInitialDataStatusRef = useRef<string | undefined>(undefined);
  const [isRefreshingGeneratedWorkspace, setIsRefreshingGeneratedWorkspace] = useState(false);
  const initialDataStatusQuery = useQuery({
    queryKey: projectInitialDataStatusQueryKey(projectId),
    queryFn: () => getProjectInitialDataStatusFn({ data: { projectId } }),
    retry: false,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      const stage = query.state.data?.stage;
      return status === 'PENDING' ||
        status === 'GENERATING' ||
        (status === 'CLARIFYING' && stage === 'GENERATING_CLARIFYING_QUESTIONS')
        ? 1_000
        : false;
    },
  });

  const shouldLoadClarifyingQuestions =
    initialDataStatusQuery.data?.status === 'CLARIFYING' &&
    initialDataStatusQuery.data.stage === 'AWAITING_CLARIFICATION';

  const clarifyingQuestionsQuery = useQuery({
    queryKey: ['project-clarifying-questions', projectId],
    queryFn: () => getProjectClarifyingQuestionsFn({ data: { projectId } }),
    enabled: shouldLoadClarifyingQuestions,
    retry: false,
  });

  const ensureInitialDataMutation = useMutation({
    mutationFn: () => ensureProjectInitialDataFn({ data: { projectId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: projectInitialDataStatusQueryKey(projectId) });
    },
    onError: async () => {
      await queryClient.invalidateQueries({ queryKey: projectInitialDataStatusQueryKey(projectId) });
    },
  });

  const skipInitialDataMutation = useMutation({
    mutationFn: () => skipProjectInitialDataFn({ data: { projectId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: projectInitialDataStatusQueryKey(projectId) });
      toast.info('Generacion inicial omitida');
    },
    onError: (error) => {
      console.error('Cannot skip initial project data generation.', error);
      toast.error('No se pudo omitir la generacion inicial');
    },
  });

  const completeClarifyingQuestionsMutation = useMutation({
    mutationFn: (answers: ProjectClarifyingAnswerInput[]) =>
      completeProjectClarifyingQuestionsFn({
        data: {
          projectId,
          answers,
        },
      }),
    onSuccess: async () => {
      ensureRequestedRef.current = false;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: projectInitialDataStatusQueryKey(projectId) }),
        queryClient.invalidateQueries({ queryKey: ['project-clarifying-questions', projectId] }),
      ]);
    },
    onError: (error) => {
      console.error('Cannot complete project clarifying questions.', error);
      toast.error('No se pudieron guardar las aclaraciones');
    },
  });

  const initialDataStatus = initialDataStatusQuery.data?.status;

  useEffect(() => {
    ensureRequestedRef.current = false;
    refreshedGeneratedWorkspaceRef.current = false;
    previousInitialDataStatusRef.current = undefined;
    setIsRefreshingGeneratedWorkspace(false);
  }, [projectId]);

  useEffect(() => {
    return () => {
      queryClient.removeQueries({ queryKey: ['project-workspace', projectId] });
      queryClient.removeQueries({ queryKey: ['project-clarifying-questions', projectId] });
      try {
        window.localStorage.removeItem(`${WORKSPACE_VIEW_STORAGE_PREFIX}:${projectId}`);
      } catch {
        // Ignore errors when storing (private mode, quota, etc.)
      }
    };
  }, [projectId, queryClient]);

  useEffect(() => {
    const isGeneratingClarifyingQuestions =
      initialDataStatus === 'CLARIFYING' && initialDataStatusQuery.data?.stage === 'GENERATING_CLARIFYING_QUESTIONS';

    if (initialDataStatus !== 'PENDING' && initialDataStatus !== 'GENERATING' && !isGeneratingClarifyingQuestions) {
      return;
    }

    if (ensureRequestedRef.current || ensureInitialDataMutation.isPending) {
      return;
    }

    ensureRequestedRef.current = true;
    ensureInitialDataMutation.mutate();
  }, [ensureInitialDataMutation, initialDataStatus, initialDataStatusQuery.data?.stage]);

  useEffect(() => {
    if (!initialDataStatus) {
      return;
    }

    const previousStatus = previousInitialDataStatusRef.current;
    previousInitialDataStatusRef.current = initialDataStatus;
    const generatedAfterActiveRun =
      initialDataStatus === 'GENERATED' && (previousStatus === 'PENDING' || previousStatus === 'GENERATING');

    if (!generatedAfterActiveRun) {
      return;
    }

    if (refreshedGeneratedWorkspaceRef.current) {
      return;
    }

    refreshedGeneratedWorkspaceRef.current = true;
    setIsRefreshingGeneratedWorkspace(true);
    void Promise.all(
      initialDataWorkspaceQueryKeys(projectId).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    ).finally(() => {
      setIsRefreshingGeneratedWorkspace(false);
    });
  }, [initialDataStatus, projectId, queryClient]);

  const overlayState = getInitialDataOverlayState({
    statusData: initialDataStatusQuery.data,
    statusError: initialDataStatusQuery.error,
    ensureError: ensureInitialDataMutation.error,
    isStatusPending: initialDataStatusQuery.isPending,
    isRetrying: ensureInitialDataMutation.isPending,
    isSkipping: skipInitialDataMutation.isPending,
    isRefreshingGeneratedWorkspace,
  });

  const clarificationOverlayState = getClarificationOverlayState({
    statusData: initialDataStatusQuery.data,
    questions: clarifyingQuestionsQuery.data,
    isQuestionsLoading: clarifyingQuestionsQuery.isLoading,
    questionsError: clarifyingQuestionsQuery.error,
    isCompleting: completeClarifyingQuestionsMutation.isPending,
  });

  return (
    <ProjectWorkspaceDataLoader
      projectId={projectId}
      overlayState={overlayState}
      clarificationOverlayState={clarificationOverlayState}
      onRetry={() => {
        ensureRequestedRef.current = true;
        ensureInitialDataMutation.reset();
        ensureInitialDataMutation.mutate();
      }}
      onSkip={() => skipInitialDataMutation.mutate()}
      onRetryClarifyingQuestions={() => clarifyingQuestionsQuery.refetch()}
      onCompleteClarifyingQuestions={(answers) => completeClarifyingQuestionsMutation.mutate(answers)}
    />
  );
}

type InitialDataOverlayState =
  | {
      kind: 'loading';
      title: string;
      message: string;
      progress: number;
    }
  | {
      kind: 'error';
      title: string;
      message: string;
    }
  | null;

type InitialDataStatusPayload = Awaited<ReturnType<typeof getProjectInitialDataStatusFn>>;
type ProjectClarifyingQuestion = Awaited<ReturnType<typeof getProjectClarifyingQuestionsFn>>[number];
type ProjectClarifyingAnswerInput = {
  questionId: string;
  selectedOptionIds: string[];
  freeText: string;
};

type ClarificationOverlayState =
  | {
      kind: 'loading';
    }
  | {
      kind: 'error';
      message: string;
      canContinue: boolean;
    }
  | {
      kind: 'questions';
      questions: ProjectClarifyingQuestion[];
      isCompleting: boolean;
    }
  | null;

function getInitialDataOverlayState(input: {
  statusData: InitialDataStatusPayload | undefined;
  statusError: Error | null;
  ensureError: Error | null;
  isStatusPending: boolean;
  isRetrying: boolean;
  isSkipping: boolean;
  isRefreshingGeneratedWorkspace: boolean;
}): InitialDataOverlayState {
  if (input.isSkipping) {
    return {
      kind: 'loading',
      title: 'Abriendo workspace',
      message: 'Omitiendo generacion inicial...',
      progress: 95,
    };
  }

  if (input.isRefreshingGeneratedWorkspace) {
    return {
      kind: 'loading',
      title: 'Actualizando workspace',
      message: 'Cargando la base inicial generada...',
      progress: 98,
    };
  }

  if (input.isRetrying) {
    return {
      kind: 'loading',
      title: 'Preparando base inicial',
      message: input.statusData?.stageMessage ?? 'Reintentando generacion inicial...',
      progress: input.statusData?.progress ?? 10,
    };
  }

  if (input.statusData?.status === 'FAILED') {
    return {
      kind: 'error',
      title: 'No se pudo preparar la base inicial',
      message: getSafeProjectWorkspaceMessage(
        input.statusData.error,
        'No se pudo generar la base inicial del proyecto.',
      ),
    };
  }

  if (input.statusError && !input.statusData) {
    return {
      kind: 'error',
      title: 'No se pudo consultar la preparacion inicial',
      message: getSafeProjectWorkspaceErrorMessage(input.statusError, 'No se pudo consultar el estado del proyecto.'),
    };
  }

  if (input.ensureError && !input.statusData) {
    return {
      kind: 'error',
      title: 'No se pudo preparar la base inicial',
      message: getSafeProjectWorkspaceErrorMessage(input.ensureError, 'No se pudo preparar la base inicial.'),
    };
  }

  if (!input.statusData && input.isStatusPending) {
    return {
      kind: 'loading',
      title: 'Preparando base inicial',
      message: 'Consultando estado de generacion...',
      progress: 5,
    };
  }

  if (input.statusData?.status === 'CLARIFYING' && input.statusData.stage === 'GENERATING_CLARIFYING_QUESTIONS') {
    return {
      kind: 'loading',
      title: 'Preparando aclaraciones',
      message: input.statusData.stageMessage ?? 'Generando preguntas aclaratorias...',
      progress: input.statusData.progress,
    };
  }

  if (input.statusData?.status === 'PENDING' || input.statusData?.status === 'GENERATING') {
    return {
      kind: 'loading',
      title: 'Preparando base inicial',
      message: input.statusData.stageMessage ?? 'Generando base inicial del proyecto...',
      progress: input.statusData.progress,
    };
  }

  return null;
}

function getClarificationOverlayState(input: {
  statusData: InitialDataStatusPayload | undefined;
  questions: ProjectClarifyingQuestion[] | undefined;
  isQuestionsLoading: boolean;
  questionsError: Error | null;
  isCompleting: boolean;
}): ClarificationOverlayState {
  if (input.statusData?.status !== 'CLARIFYING' || input.statusData.stage !== 'AWAITING_CLARIFICATION') {
    return null;
  }

  if (input.questionsError) {
    return {
      kind: 'error',
      message: getSafeProjectWorkspaceErrorMessage(input.questionsError, 'No se pudieron cargar las aclaraciones.'),
      canContinue: true,
    };
  }

  if (!input.questions || input.isQuestionsLoading) {
    return { kind: 'loading' };
  }

  return {
    kind: 'questions',
    questions: input.questions,
    isCompleting: input.isCompleting,
  };
}

function ProjectWorkspaceDataLoader({
  projectId,
  overlayState,
  clarificationOverlayState,
  onRetry,
  onSkip,
  onRetryClarifyingQuestions,
  onCompleteClarifyingQuestions,
}: {
  projectId: string;
  overlayState: InitialDataOverlayState;
  clarificationOverlayState: ClarificationOverlayState;
  onRetry: () => void;
  onSkip: () => void;
  onRetryClarifyingQuestions: () => void;
  onCompleteClarifyingQuestions: (answers: ProjectClarifyingAnswerInput[]) => void;
}) {
  const { workspace, progress, error } = useWorkspaceBootstrap(projectId);

  if (error) {
    return (
      <div className="dark h-svh bg-background text-foreground">
        <div className="flex h-full items-center justify-center px-6">
          <Empty className="max-w-xl border-border/70 bg-card/60">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BookTextIcon />
              </EmptyMedia>
              <EmptyTitle>No se pudo cargar el proyecto</EmptyTitle>
              <EmptyDescription>
                {getSafeProjectWorkspaceErrorMessage(error, 'No se pudo cargar la informacion del proyecto.')}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </div>
      </div>
    );
  }

  if (!workspace) {
    return (
      <div className="dark h-svh bg-background text-foreground">
        <ProjectWorkspaceLoadingScreen progress={progress} />
      </div>
    );
  }

  return (
    <div className="dark h-svh bg-background text-foreground">
      <ProjectWorkspaceProvider key={projectId} workspace={workspace}>
        <WorkspaceSyncProvider>
          <div className="relative h-full min-h-0">
            <ProjectWorkspaceInteractionFrame blocked={overlayState !== null || clarificationOverlayState !== null}>
              <ProjectWorkspaceShell />
            </ProjectWorkspaceInteractionFrame>
            {overlayState ? <ProjectInitialDataOverlay state={overlayState} onRetry={onRetry} onSkip={onSkip} /> : null}
            {clarificationOverlayState ? (
              <ProjectClarifyingQuestionsOverlay
                state={clarificationOverlayState}
                onRetry={onRetryClarifyingQuestions}
                onContinue={onCompleteClarifyingQuestions}
              />
            ) : null}
          </div>
        </WorkspaceSyncProvider>
      </ProjectWorkspaceProvider>
    </div>
  );
}

function ProjectWorkspaceInteractionFrame({ blocked, children }: { blocked: boolean; children: ReactNode }) {
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) {
      return;
    }

    if (blocked) {
      frame.setAttribute('inert', '');
      frame.setAttribute('aria-hidden', 'true');
      return;
    }

    frame.removeAttribute('inert');
    frame.removeAttribute('aria-hidden');
  }, [blocked]);

  return (
    <div ref={frameRef} className="h-full min-h-0">
      {children}
    </div>
  );
}

function ProjectInitialDataOverlay({
  state,
  onRetry,
  onSkip,
}: {
  state: NonNullable<InitialDataOverlayState>;
  onRetry: () => void;
  onSkip: () => void;
}) {
  const isError = state.kind === 'error';

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/72 px-6 backdrop-blur-[2px]">
      <div
        aria-live="polite"
        className="w-full max-w-md rounded-lg border border-border/80 bg-card/95 px-6 py-6 text-card-foreground shadow-2xl"
      >
        <div className="mb-5 flex items-start gap-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
            {isError ? <AlertTriangleIcon className="size-5 text-destructive" /> : <SparklesIcon className="size-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold tracking-tight">{state.title}</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{state.message}</p>
          </div>
        </div>

        {state.kind === 'loading' ? (
          <div className="space-y-3">
            <Progress value={state.progress} className="h-1.5 bg-muted" />
            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-2">
                <Loader2Icon className="size-3.5 animate-spin" />
                Generacion en curso
              </span>
              <span>{state.progress}%</span>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onRetry}>
              <RefreshCwIcon data-icon="inline-start" />
              Reintentar
            </Button>
            <Button type="button" variant="outline" onClick={onSkip}>
              <SkipForwardIcon data-icon="inline-start" />
              Abrir sin base inicial
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

type DraftClarifyingAnswer = {
  selectedOptionIds: string[];
  freeText: string;
};

function createClarifyingDraft(questions: ProjectClarifyingQuestion[]) {
  return Object.fromEntries(
    questions.map((question) => [
      question.id,
      {
        selectedOptionIds: [],
        freeText: '',
      },
    ]),
  ) as Record<string, DraftClarifyingAnswer>;
}

function isClarifyingQuestionAnswered(
  question: ProjectClarifyingQuestion,
  draft: Record<string, DraftClarifyingAnswer>,
) {
  const answer = draft[question.id] ?? { selectedOptionIds: [], freeText: '' };
  return Boolean(answer.freeText.trim() || answer.selectedOptionIds.length);
}

function buildClarifyingAnswers(
  questions: ProjectClarifyingQuestion[],
  draft: Record<string, DraftClarifyingAnswer>,
): ProjectClarifyingAnswerInput[] {
  return questions.map((question) => {
    const answer = draft[question.id] ?? { selectedOptionIds: [], freeText: '' };
    return {
      questionId: question.id,
      selectedOptionIds: answer.freeText.trim() ? [] : answer.selectedOptionIds,
      freeText: answer.freeText.trim(),
    };
  });
}

function ProjectClarifyingQuestionsOverlay({
  state,
  onRetry,
  onContinue,
}: {
  state: NonNullable<ClarificationOverlayState>;
  onRetry: () => void;
  onContinue: (answers: ProjectClarifyingAnswerInput[]) => void;
}) {
  const questions = state.kind === 'questions' ? state.questions : [];
  const [draft, setDraft] = useState<Record<string, DraftClarifyingAnswer>>(() => createClarifyingDraft(questions));

  useEffect(() => {
    setDraft(createClarifyingDraft(questions));
  }, [questions]);

  if (state.kind === 'loading') {
    return (
      <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/72 px-6 backdrop-blur-[2px]">
        <div
          aria-live="polite"
          className="w-full max-w-md rounded-lg border border-border/80 bg-card/95 px-6 py-6 text-card-foreground shadow-2xl"
        >
          <div className="flex items-start gap-4">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
              <Loader2Icon className="size-5 animate-spin" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold tracking-tight">Cargando aclaraciones</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Preparando las preguntas antes de generar la base inicial.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/72 px-6 backdrop-blur-[2px]">
        <div className="w-full max-w-md rounded-lg border border-border/80 bg-card/95 px-6 py-6 text-card-foreground shadow-2xl">
          <div className="mb-5 flex items-start gap-4">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
              <AlertTriangleIcon className="size-5 text-destructive" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold tracking-tight">No se pudieron cargar las aclaraciones</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{state.message}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={onRetry}>
              <RefreshCwIcon data-icon="inline-start" />
              Reintentar
            </Button>
            <Button type="button" onClick={() => onContinue([])}>
              <SkipForwardIcon data-icon="inline-start" />
              Continuar
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const answeredCount = questions.filter((question) => isClarifyingQuestionAnswered(question, draft)).length;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/72 px-3 py-4 backdrop-blur-[2px] sm:px-6 sm:py-6">
      <div
        aria-live="polite"
        className="flex h-[min(720px,calc(100svh-32px))] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-border/80 bg-card/95 text-card-foreground shadow-2xl sm:h-[min(720px,calc(100svh-48px))]"
      >
        <div className="flex shrink-0 items-start gap-4 border-b border-border/80 px-6 py-5">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
            <SparklesIcon className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold tracking-tight">Aclaraciones del proyecto</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Puedes responder las preguntas utiles o continuar sin respuestas.
            </p>
          </div>
          <div className="shrink-0 rounded-md border px-2 py-1 text-xs text-muted-foreground">
            {answeredCount}/{questions.length}
          </div>
        </div>

        <ScrollArea className="min-h-0 flex-1 overflow-hidden">
          <div className="flex flex-col gap-6 px-6 py-5">
            {questions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay preguntas aclaratorias pendientes.</p>
            ) : (
              questions.map((question, index) => {
                const answer = draft[question.id] ?? { selectedOptionIds: [], freeText: '' };
                const hasCustomText = answer.freeText.trim().length > 0;
                const selectedOptionIds = hasCustomText ? [] : answer.selectedOptionIds;

                return (
                  <div key={question.id} className="flex flex-col gap-3">
                    <p className="text-sm font-medium leading-6">
                      <span className="mr-2 inline-flex size-5 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                        {index + 1}
                      </span>
                      {question.question}
                    </p>

                    {question.kind === 'multiChoice' ? (
                      <div className="flex flex-col gap-1.5">
                        {question.options.map((option) => {
                          const isSelected = selectedOptionIds.includes(option.id);
                          const optionInputId = `project-clarifying-${question.id}-${option.id}`;

                          return (
                            <label
                              key={option.id}
                              htmlFor={optionInputId}
                              className={cn(
                                'flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 transition-colors select-none',
                                isSelected ? 'border-primary/60 bg-primary/5' : 'border-border hover:bg-accent/50',
                                state.isCompleting && 'pointer-events-none opacity-60',
                              )}
                            >
                              <Checkbox
                                id={optionInputId}
                                checked={isSelected}
                                disabled={state.isCompleting}
                                onCheckedChange={(checked) => {
                                  const nextSelectedOptionIds =
                                    checked === true
                                      ? [...selectedOptionIds, option.id]
                                      : selectedOptionIds.filter((id) => id !== option.id);
                                  setDraft((current) => ({
                                    ...current,
                                    [question.id]: {
                                      selectedOptionIds: nextSelectedOptionIds,
                                      freeText: '',
                                    },
                                  }));
                                }}
                              />
                              <span className="text-sm">{option.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <RadioGroup
                        value={selectedOptionIds[0] ?? ''}
                        onValueChange={(value) => {
                          setDraft((current) => ({
                            ...current,
                            [question.id]: {
                              selectedOptionIds: value ? [value] : [],
                              freeText: '',
                            },
                          }));
                        }}
                        className="gap-1.5"
                        disabled={state.isCompleting}
                      >
                        {question.options.map((option) => {
                          const isSelected = selectedOptionIds[0] === option.id;
                          const optionInputId = `project-clarifying-${question.id}-${option.id}`;

                          return (
                            <label
                              key={option.id}
                              htmlFor={optionInputId}
                              className={cn(
                                'flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 transition-colors select-none',
                                isSelected ? 'border-primary/60 bg-primary/5' : 'border-border hover:bg-accent/50',
                                state.isCompleting && 'pointer-events-none opacity-60',
                              )}
                            >
                              <RadioGroupItem value={option.id} id={optionInputId} />
                              <span className="text-sm">{option.label}</span>
                            </label>
                          );
                        })}
                      </RadioGroup>
                    )}

                    <label
                      className={cn(
                        'flex items-center gap-3 rounded-md border px-3 py-2.5 transition-colors',
                        hasCustomText ? 'border-primary/60 bg-primary/5' : 'border-dashed border-border',
                        state.isCompleting && 'pointer-events-none opacity-60',
                      )}
                    >
                      <PenLineIcon className="size-3.5 shrink-0 text-muted-foreground" />
                      <input
                        type="text"
                        value={answer.freeText}
                        onChange={(event) => {
                          setDraft((current) => ({
                            ...current,
                            [question.id]: {
                              selectedOptionIds: [],
                              freeText: event.target.value,
                            },
                          }));
                        }}
                        placeholder="Otra respuesta..."
                        disabled={state.isCompleting}
                        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                      />
                    </label>
                  </div>
                );
              })
            )}
          </div>
        </ScrollArea>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border/80 px-6 py-4">
          <Button type="button" variant="outline" onClick={() => onContinue([])} disabled={state.isCompleting}>
            <SkipForwardIcon data-icon="inline-start" />
            Omitir
          </Button>
          <Button
            type="button"
            onClick={() => onContinue(buildClarifyingAnswers(questions, draft))}
            disabled={state.isCompleting}
          >
            {state.isCompleting ? (
              <>
                <Loader2Icon data-icon="inline-start" className="animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <CheckIcon data-icon="inline-start" />
                Continuar
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ProjectWorkspaceShell() {
  const viewport = useViewport();
  const isDesktopReady = viewport.width >= DESKTOP_MIN_WIDTH && viewport.height >= DESKTOP_MIN_HEIGHT;

  if (!isDesktopReady) {
    return <UnsupportedWorkspaceState viewport={viewport} />;
  }

  return <ProjectWorkspaceDesktopShell />;
}

function ProjectWorkspaceDesktopShell() {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const sidebarOpen = useProjectWorkspaceStore((state) => state.sidebarOpen);
  const setSidebarOpen = useProjectWorkspaceStore((state) => state.setSidebarOpen);
  const activeSection = useProjectWorkspaceStore((state) => state.activeSection);
  const selectedModuleId = useProjectWorkspaceStore((state) => state.selectedModuleId);
  const focusedSubmoduleId = useProjectWorkspaceStore((state) => state.focusedSubmoduleId);
  const selectedRequirementId = useProjectWorkspaceStore((state) => state.selectedRequirementId);
  const selectedGlossaryTermId = useProjectWorkspaceStore((state) => state.selectedGlossaryTermId);
  const selectedRoleId = useProjectWorkspaceStore((state) => state.selectedRoleId);
  const selectedBusinessRequirementId = useProjectWorkspaceStore((state) => state.selectedBusinessRequirementId);
  const selectModule = useProjectWorkspaceStore((state) => state.selectModule);
  const focusSubmodule = useProjectWorkspaceStore((state) => state.focusSubmodule);
  const selectRequirement = useProjectWorkspaceStore((state) => state.selectRequirement);
  const selectGlossaryTerm = useProjectWorkspaceStore((state) => state.selectGlossaryTerm);
  const selectRole = useProjectWorkspaceStore((state) => state.selectRole);
  const selectBusinessRequirement = useProjectWorkspaceStore((state) => state.selectBusinessRequirement);
  const setActiveSection = useProjectWorkspaceStore((state) => state.setActiveSection);
  const hasRestoredViewRef = useRef(false);

  usePersistedWorkspaceSections(workspace.project.id);

  useEffect(() => {
    if (hasRestoredViewRef.current) {
      return;
    }

    hasRestoredViewRef.current = true;

    const storageKey = `${WORKSPACE_VIEW_STORAGE_PREFIX}:${workspace.project.id}`;
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return;
    }

    try {
      const parsed = JSON.parse(raw) as {
        activeSection?: WorkspaceSection;
        selectedModuleId?: string | null;
        focusedSubmoduleId?: string | null;
        selectedRequirementId?: string | null;
        selectedGlossaryTermId?: string | null;
        selectedRoleId?: string | null;
        selectedBusinessRequirementId?: string | null;
      };

      if (parsed.activeSection === 'overview') {
        setActiveSection('overview');
        return;
      }

      if (parsed.activeSection === 'module') {
        if (parsed.selectedRequirementId && Object.hasOwn(workspace.requirementsById, parsed.selectedRequirementId)) {
          selectRequirement(parsed.selectedRequirementId);
          return;
        }

        if (parsed.focusedSubmoduleId && Object.hasOwn(workspace.modulesById, parsed.focusedSubmoduleId)) {
          focusSubmodule(parsed.focusedSubmoduleId);
          return;
        }

        if (parsed.selectedModuleId && Object.hasOwn(workspace.modulesById, parsed.selectedModuleId)) {
          selectModule(parsed.selectedModuleId);
        }
        return;
      }

      if (parsed.activeSection === 'glossary') {
        if (
          parsed.selectedGlossaryTermId &&
          Object.hasOwn(workspace.glossaryTermsById, parsed.selectedGlossaryTermId)
        ) {
          selectGlossaryTerm(parsed.selectedGlossaryTermId);
        }
        return;
      }

      if (parsed.activeSection === 'roles') {
        if (parsed.selectedRoleId && Object.hasOwn(workspace.rolesById, parsed.selectedRoleId)) {
          selectRole(parsed.selectedRoleId);
        }
        return;
      }

      if (
        parsed.activeSection === 'businessRequirements' &&
        parsed.selectedBusinessRequirementId &&
        Object.hasOwn(workspace.businessRequirementsById, parsed.selectedBusinessRequirementId)
      ) {
        selectBusinessRequirement(parsed.selectedBusinessRequirementId);
      }
    } catch {
      // Ignore malformed payloads and keep default initial state.
    }
  }, [
    focusSubmodule,
    selectBusinessRequirement,
    selectGlossaryTerm,
    selectModule,
    selectRequirement,
    selectRole,
    setActiveSection,
    workspace,
  ]);

  useEffect(() => {
    const storageKey = `${WORKSPACE_VIEW_STORAGE_PREFIX}:${workspace.project.id}`;
    const payload = JSON.stringify({
      activeSection,
      selectedModuleId,
      focusedSubmoduleId,
      selectedRequirementId,
      selectedGlossaryTermId,
      selectedRoleId,
      selectedBusinessRequirementId,
    });
    window.localStorage.setItem(storageKey, payload);
  }, [
    activeSection,
    focusedSubmoduleId,
    selectedBusinessRequirementId,
    selectedGlossaryTermId,
    selectedModuleId,
    selectedRequirementId,
    selectedRoleId,
    workspace.project.id,
  ]);

  const searchIndex = useMemo(() => createWorkspaceSearchIndex(workspace, ''), [workspace]);

  return (
    <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen}>
      <Sidebar className="border-r border-sidebar-border/80">
        <ProjectWorkspaceSidebar searchIndex={searchIndex} />
        <SidebarRail />
      </Sidebar>

      <CollapsedSidebarOpenButton open={sidebarOpen} onOpenSidebar={() => setSidebarOpen(true)} />

      <SidebarInset className="h-svh overflow-hidden">
        {/* <ProjectWorkspaceHeader /> */}
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
          <ResizablePanelGroup orientation="horizontal" className="min-w-0 overflow-hidden">
            <ResizablePanel defaultSize="70%" minSize="52%" className="min-w-0 overflow-hidden">
              <ProjectWorkspaceCenter searchIndex={searchIndex} />
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={270} minSize={270} maxSize={400} className="min-w-0 overflow-hidden">
              <ProjectWorkspaceRightPanel />
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

function CollapsedSidebarOpenButton({ open, onOpenSidebar }: { open: boolean; onOpenSidebar: () => void }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setVisible(false);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setVisible(true);
    }, SIDEBAR_CLOSE_ANIMATION_MS);

    return () => window.clearTimeout(timeoutId);
  }, [open]);

  if (!visible) {
    return null;
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label="Abrir sidebar"
      title="Abrir sidebar"
      className={cn(
        'fixed top-4 left-4 z-30 size-9 rounded-md border-border/80 bg-card/95 text-card-foreground shadow-xl backdrop-blur-sm',
        'animate-in fade-in-0 zoom-in-95 duration-200',
        'hover:bg-card focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
      )}
      onClick={onOpenSidebar}
    >
      <PanelLeftIcon className="size-4" />
    </Button>
  );
}

function UnsupportedWorkspaceState({ viewport }: { viewport: { width: number; height: number } }) {
  return (
    <div className="flex h-full items-center justify-center px-6">
      <Empty className="max-w-xl border-border/70 bg-card/60">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BookTextIcon />
          </EmptyMedia>
          <EmptyTitle>Disponible solo en escritorio por ahora</EmptyTitle>
          <EmptyDescription>
            Esta vista requiere al menos {DESKTOP_MIN_WIDTH}x{DESKTOP_MIN_HEIGHT} para mostrar módulos, detalle y panel
            lateral sin perder controles críticos.
          </EmptyDescription>
        </EmptyHeader>
        <div className="text-sm text-muted-foreground">
          Resolución actual: {viewport.width}x{viewport.height}
        </div>
      </Empty>
    </div>
  );
}
