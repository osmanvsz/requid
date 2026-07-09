'use client';

import { useEffect, useMemo, useState } from 'react';
import { BotIcon, FileClockIcon, GitBranchIcon, HistoryIcon, PencilLineIcon } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '#/components/ui/alert';
import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '#/components/ui/empty';
import { ScrollArea } from '#/components/ui/scroll-area';
import { Separator } from '#/components/ui/separator';
import { Skeleton } from '#/components/ui/skeleton';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import { useRequirementHistoryQuery } from '#/hooks/project-workspace/use-workspace-queries';
import { useWorkspaceSync, workspaceSyncKeys } from '#/hooks/project-workspace/use-workspace-sync';
import { cn } from '#/lib/utils';
import type { RequirementHistoryRecord, RequirementHistorySnapshotRecord } from '#/server/schemas/project.schema';
import type { ProjectRequirementRecord, ProjectWorkspaceData } from '#/components/project-workspace/types';

function formatHistoryDate(value: string) {
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function sourceLabel(source: RequirementHistoryRecord['source']) {
  if (source === 'ASSISTANT') return 'Asistente';
  if (source === 'SYSTEM') return 'Sistema';
  return 'Manual';
}

function sourceVariant(source: RequirementHistoryRecord['source']): 'default' | 'secondary' | 'outline' {
  if (source === 'ASSISTANT') return 'secondary';
  if (source === 'SYSTEM') return 'outline';
  return 'default';
}

function operationActionLabel(operationType: string) {
  if (operationType.endsWith('.create')) return 'Creacion';
  if (operationType.endsWith('.delete')) return 'Eliminacion';
  return 'Actualizacion';
}

function operationEntityLabel(operationType: string) {
  if (operationType.startsWith('acceptanceCriterion.')) return 'Criterio';
  return null;
}

function versionLabel(event: RequirementHistoryRecord) {
  return event.snapshot?.version ? `Version ${event.snapshot.version}` : 'Version sin numero';
}

function displayValue(value: string | number | null | undefined, fallback = 'Sin valor') {
  if (value == null) return fallback;
  if (typeof value === 'number') return String(value);
  return value.trim() || fallback;
}

function snapshotMetaItems(snapshot: RequirementHistorySnapshotRecord) {
  return [
    ['Tipo', snapshot.type],
    ['Nivel', snapshot.level],
    ['Prioridad', snapshot.priority],
    ['Riesgo', snapshot.risk],
    ['Dificultad', snapshot.difficulty],
    ['Estado', snapshot.state],
  ] as const;
}

function formatDerivationLine(code: string | null | undefined, title: string | null | undefined) {
  const codePart = code?.trim() || null;
  const titlePart = title?.trim() || null;
  if (codePart && titlePart) {
    return `${codePart} · ${titlePart}`;
  }
  if (codePart) {
    return codePart;
  }
  if (titlePart) {
    return titlePart;
  }
  return null;
}

type DerivationCard = {
  title: string;
  line: string | null;
  referenceId: string | null;
  missing: boolean;
};

function resolveBusinessRequirementDerivation(
  snapshot: RequirementHistorySnapshotRecord,
  workspace: ProjectWorkspaceData,
): DerivationCard | null {
  const id = snapshot.derivedFromBusinessRequirementId;
  const fromSnapshot = formatDerivationLine(
    snapshot.derivedFromBusinessRequirementCode,
    snapshot.derivedFromBusinessRequirementTitle,
  );
  if (fromSnapshot) {
    return { title: 'Deriva de requerimiento de negocio', line: fromSnapshot, referenceId: id, missing: false };
  }
  if (id) {
    const br = workspace.businessRequirementsById[id];
    const fromWorkspace = formatDerivationLine(br.code, br.title ?? '');
    if (fromWorkspace) {
      return { title: 'Deriva de requerimiento de negocio', line: fromWorkspace, referenceId: id, missing: false };
    }
    return { title: 'Deriva de requerimiento de negocio', line: null, referenceId: id, missing: true };
  }
  return null;
}

function resolveParentRequirementDerivation(
  snapshot: RequirementHistorySnapshotRecord,
  workspace: ProjectWorkspaceData,
): DerivationCard | null {
  const id = snapshot.derivedFromRequirementId;
  const fromSnapshot = formatDerivationLine(snapshot.derivedFromRequirementCode, snapshot.derivedFromRequirementTitle);
  if (fromSnapshot) {
    return { title: 'Deriva de requerimiento padre', line: fromSnapshot, referenceId: id, missing: false };
  }
  if (id) {
    const req = workspace.requirementsById[id];
    const fromWorkspace = formatDerivationLine(req.code, req.title);
    if (fromWorkspace) {
      return { title: 'Deriva de requerimiento padre', line: fromWorkspace, referenceId: id, missing: false };
    }
    return { title: 'Deriva de requerimiento padre', line: null, referenceId: id, missing: true };
  }
  return null;
}

function HistorySkeleton() {
  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-0 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="border-b p-4 lg:border-r lg:border-b-0">
        <div className="flex flex-col gap-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="rounded-md border p-3">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="mt-3 h-4 w-full" />
              <Skeleton className="mt-2 h-3 w-2/3" />
            </div>
          ))}
        </div>
      </div>
      <div className="p-5">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="mt-4 h-36 w-full" />
      </div>
    </div>
  );
}

function HistoryDetail({ event }: { event: RequirementHistoryRecord | null }) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const derivationCards = useMemo(() => {
    const snapshot = event?.snapshot;
    if (!snapshot) {
      return [] as DerivationCard[];
    }
    const cards: DerivationCard[] = [];
    const business = resolveBusinessRequirementDerivation(snapshot, workspace);
    const parent = resolveParentRequirementDerivation(snapshot, workspace);
    if (business) {
      cards.push(business);
    }
    if (parent) {
      cards.push(parent);
    }
    return cards;
  }, [event, workspace]);

  if (!event) {
    return (
      <Empty className="h-full border-none bg-transparent">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <HistoryIcon />
          </EmptyMedia>
          <EmptyTitle>Selecciona una version</EmptyTitle>
          <EmptyDescription>El estado del requerimiento aparecera aqui.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const snapshot = event.snapshot;

  return (
    <ScrollArea className="h-full min-w-0">
      <div className="flex min-w-0 flex-col gap-4 p-5">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Badge variant="outline">{versionLabel(event)}</Badge>
            <Badge variant={sourceVariant(event.source)}>{sourceLabel(event.source)}</Badge>
            <Badge variant="outline">{operationActionLabel(event.operationType)}</Badge>
            {operationEntityLabel(event.operationType) ? (
              <Badge variant="outline">{operationEntityLabel(event.operationType)}</Badge>
            ) : null}
          </div>
          <div className="min-w-0">
            <h3 className="wrap-break-word text-base font-semibold">{event.title}</h3>
            <p className="mt-1 wrap-break-word text-sm leading-6 text-muted-foreground">{event.summary}</p>
          </div>
          <p className="text-xs text-muted-foreground">
            {formatHistoryDate(event.createdAt)}
            {event.actorName ? ` por ${event.actorName}` : ''}
          </p>
        </div>

        <Separator />

        {snapshot ? (
          <div className="flex min-w-0 flex-col gap-4">
            <section className="rounded-md border bg-muted/20 p-4">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-normal text-muted-foreground">
                    {displayValue(snapshot.code, 'Sin codigo')}
                  </p>
                  <h4 className="mt-1 wrap-break-word text-lg font-semibold">
                    {displayValue(snapshot.title, 'Sin titulo')}
                  </h4>
                </div>
                <Badge variant="secondary">{snapshot.version ? `Version ${snapshot.version}` : 'Sin version'}</Badge>
              </div>
            </section>

            <section className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {snapshotMetaItems(snapshot).map(([label, value]) => (
                <div key={label} className="min-w-0 rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-1 truncate text-sm font-medium">{displayValue(value)}</p>
                </div>
              ))}
            </section>

            <section className="rounded-md border p-4">
              <div className="flex min-w-0 items-center justify-between gap-3">
                <h4 className="text-sm font-semibold">Texto del requerimiento</h4>
              </div>
              <p className="mt-3 wrap-break-word whitespace-pre-wrap text-sm leading-6">{snapshot.description}</p>
            </section>

            {derivationCards.length > 0 ? (
              <section className="rounded-md border p-4">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <GitBranchIcon className="size-4 shrink-0 text-muted-foreground" />
                  <h4 className="text-sm font-semibold">Derivacion</h4>
                </div>
                <div className="mt-3 flex flex-col gap-3">
                  {derivationCards.map((card) => (
                    <div key={card.title} className="rounded-md bg-muted/30 p-3">
                      <p className="text-xs font-medium text-muted-foreground">{card.title}</p>
                      {card.line ? (
                        <p className="mt-1 wrap-break-word text-sm font-medium leading-6">{card.line}</p>
                      ) : (
                        <p className="mt-1 text-sm text-muted-foreground">
                          Referencia no disponible en el proyecto actual.
                        </p>
                      )}
                      {card.missing && card.referenceId ? (
                        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
                          <Badge variant="outline" className="max-w-full truncate font-mono text-[10px]">
                            {card.referenceId}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            No disponible
                          </Badge>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="rounded-md border p-4">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                <h4 className="text-sm font-semibold">Criterios de aceptacion</h4>
                <Badge variant="outline">{snapshot.acceptanceCriteria.length}</Badge>
              </div>
              {snapshot.acceptanceCriteria.length > 0 ? (
                <div className="mt-3 flex flex-col gap-2">
                  {snapshot.acceptanceCriteria.map((criterion, index) => (
                    <div key={`${criterion.code ?? index}-${index}`} className="rounded-md bg-muted/40 p-3">
                      <p className="text-xs font-medium text-muted-foreground">
                        {displayValue(criterion.code, `Criterio ${index + 1}`)}
                      </p>
                      <p className="mt-1 wrap-break-word whitespace-pre-wrap text-sm leading-6">
                        {displayValue(criterion.text, 'Sin texto')}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty className="mt-3 border-none bg-muted/30 py-6">
                  <EmptyHeader>
                    <EmptyTitle>Sin criterios registrados</EmptyTitle>
                    <EmptyDescription>Esta version no tenia criterios de aceptacion.</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </section>

            <section className="rounded-md border p-4">
              <h4 className="text-sm font-semibold">Justificacion</h4>
              <p className="mt-3 wrap-break-word whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                {displayValue(snapshot.justification, 'Sin justificacion')}
              </p>
            </section>
          </div>
        ) : (
          <Alert>
            <FileClockIcon data-icon="inline-start" />
            <AlertTitle>Snapshot no disponible</AlertTitle>
            <AlertDescription>
              Este evento existe en el historial, pero fue guardado sin una version completa del requerimiento.
            </AlertDescription>
          </Alert>
        )}
      </div>
    </ScrollArea>
  );
}

export function RequirementHistoryDialog({
  open,
  onOpenChange,
  projectId,
  requirement,
  syncing = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  requirement: ProjectRequirementRecord;
  syncing?: boolean;
}) {
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const { getEntityState } = useWorkspaceSync();
  const syncState = getEntityState(workspaceSyncKeys.requirement(requirement.id));
  const criterionSyncStates = requirement.acceptanceCriteria.map((criterion) =>
    getEntityState(workspaceSyncKeys.acceptanceCriterion(criterion.id)),
  );
  const savedSyncToken = [syncState, ...criterionSyncStates]
    .filter((state) => state.status === 'saved')
    .map((state) => state.updatedAt)
    .join(':');
  const historyQuery = useRequirementHistoryQuery(projectId, requirement.id, open && !syncing);
  const { data, isError, isFetching, isLoading, refetch } = historyQuery;
  const events = data ?? [];
  const activeEvent = useMemo(
    () => events.find((event) => event.id === activeEventId) ?? events.at(0) ?? null,
    [activeEventId, events],
  );

  useEffect(() => {
    if (!open) {
      setActiveEventId(null);
      return;
    }

    setActiveEventId(events.at(0)?.id ?? null);
  }, [events, open]);

  useEffect(() => {
    if (open && !syncing && savedSyncToken) {
      void refetch();
    }
  }, [open, refetch, savedSyncToken, syncing]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[88vh]! w-[96vw]! max-w-[1180px]! min-w-0 flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-6 py-5">
          <div className="flex min-w-0 flex-col gap-3 pr-8 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <DialogTitle className="truncate">Versiones del requerimiento</DialogTitle>
              <DialogDescription className="mt-2 line-clamp-2">
                {requirement.code} - {requirement.title || 'Sin titulo'}
              </DialogDescription>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Badge variant="outline">Version {requirement.version}</Badge>
              <Badge variant="secondary">{events.length} versiones</Badge>
            </div>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-hidden">
          {syncing || isLoading || isFetching ? (
            <HistorySkeleton />
          ) : isError ? (
            <Empty className="h-full border-none bg-transparent">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FileClockIcon />
                </EmptyMedia>
                <EmptyTitle>No se pudo cargar el historial</EmptyTitle>
                <EmptyDescription>Intenta abrirlo nuevamente en unos segundos.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : events.length === 0 ? (
            <Empty className="h-full border-none bg-transparent">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <HistoryIcon />
                </EmptyMedia>
                <EmptyTitle>Sin historial disponible</EmptyTitle>
                <EmptyDescription>
                  Las versiones manuales se registraran desde ahora y las del asistente apareceran al aplicarse.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid h-full min-h-0 grid-cols-1 gap-0 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
              <div className="min-h-0 border-b lg:border-r lg:border-b-0">
                <ScrollArea className="h-full">
                  <div className="flex flex-col gap-2 p-4">
                    {events.map((event) => {
                      const selected = activeEvent != null && activeEvent.id === event.id;

                      return (
                        <button
                          key={event.id}
                          type="button"
                          className={cn(
                            'flex min-w-0 flex-col gap-2 rounded-md border px-3 py-3 text-left transition-colors',
                            selected ? 'border-primary bg-muted/60' : 'hover:bg-muted/40',
                          )}
                          onClick={() => setActiveEventId(event.id)}
                        >
                          <div className="flex min-w-0 items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{versionLabel(event)}</p>
                              <p className="mt-1 truncate text-xs text-muted-foreground">{event.title}</p>
                              <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                                {event.summary}
                              </p>
                            </div>
                            {event.source === 'ASSISTANT' ? (
                              <BotIcon className="mt-0.5 shrink-0 text-muted-foreground" />
                            ) : (
                              <PencilLineIcon className="mt-0.5 shrink-0 text-muted-foreground" />
                            )}
                          </div>
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <Badge variant={sourceVariant(event.source)}>{sourceLabel(event.source)}</Badge>
                            <Badge variant="outline">{operationActionLabel(event.operationType)}</Badge>
                            {operationEntityLabel(event.operationType) ? (
                              <Badge variant="outline">{operationEntityLabel(event.operationType)}</Badge>
                            ) : null}
                            <span className="text-xs text-muted-foreground">{formatHistoryDate(event.createdAt)}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              </div>

              <div className="min-h-0 min-w-0">
                <HistoryDetail event={activeEvent} />
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t px-6 py-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
