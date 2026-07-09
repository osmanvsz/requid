import { useEffect, useMemo, useState } from 'react';
import type { AssistantProposal } from './types';
import { statusVariant } from './utils';
import { changeStatusLabels, proposalStatusLabels } from './types';
import { getChangeListLabel } from './field-presentation';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog';
import { Badge } from '#/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs';
import { ScrollArea } from '#/components/ui/scroll-area';
import { Checkbox } from '#/components/ui/checkbox';
import { Button } from '#/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '#/components/ui/tooltip';
import { CheckIcon, ListChecksIcon, LoaderCircleIcon, Undo2Icon, XIcon } from 'lucide-react';
import ChangeDetail from './change-detail';
import type { ProposalLabelResolver } from './field-presentation';

export default function AssistantProposalReviewDialog({
  proposal,
  labelResolver,
  selectedChangeIds,
  setSelectedChangeIds,
  isPending,
  pendingAction,
  onOpenChange,
  onApply,
  onReject,
  onUndo,
}: {
  proposal: AssistantProposal | null;
  labelResolver: ProposalLabelResolver;
  selectedChangeIds: string[];
  setSelectedChangeIds: (ids: string[]) => void;
  isPending: boolean;
  pendingAction?: 'apply' | 'reject' | 'undo' | null;
  onOpenChange: (open: boolean) => void;
  onApply: (changeIds: string[]) => void;
  onReject: (changeIds: string[]) => void;
  onUndo: (changeIds: string[]) => void;
}) {
  const [activeChangeId, setActiveChangeId] = useState<string | null>(null);
  const selectableChanges = useMemo(
    () =>
      proposal?.changes.filter(
        (change) => change.status === 'PENDING' || change.status === 'FAILED' || change.status === 'APPLIED',
      ) ?? [],
    [proposal?.changes],
  );
  const changeById = useMemo(
    () => new Map((proposal?.changes ?? []).map((change) => [change.id, change])),
    [proposal?.changes],
  );
  const dependentsById = useMemo(() => {
    const next = new Map<string, string[]>();

    proposal?.changes.forEach((change) => {
      change.dependsOnChangeIds.forEach((dependencyId) => {
        next.set(dependencyId, [...(next.get(dependencyId) ?? []), change.id]);
      });
    });

    return next;
  }, [proposal?.changes]);
  const blockedChangeIds = useMemo(() => {
    const next = new Set<string>();

    proposal?.changes.forEach((change) => {
      if (
        change.dependsOnChangeIds.some((dependencyId) => {
          const dependency = changeById.get(dependencyId);
          return !dependency || dependency.status === 'REJECTED' || dependency.status === 'SKIPPED';
        })
      ) {
        next.add(change.id);
      }
    });

    return next;
  }, [changeById, proposal?.changes]);
  const selectedChange =
    proposal?.changes.find((change) => change.id === activeChangeId) ?? proposal?.changes[0] ?? null;
  const allSelectableIds = useMemo(
    () => selectableChanges.filter((change) => !blockedChangeIds.has(change.id)).map((change) => change.id),
    [blockedChangeIds, selectableChanges],
  );
  const allSelected = allSelectableIds.length > 0 && allSelectableIds.every((id) => selectedChangeIds.includes(id));

  useEffect(() => {
    setActiveChangeId(proposal?.changes[0]?.id ?? null);
  }, [proposal?.id]);

  useEffect(() => {
    const selectableIds = new Set(allSelectableIds);
    const next = selectedChangeIds.filter((id) => selectableIds.has(id));

    if (next.length !== selectedChangeIds.length) {
      setSelectedChangeIds(next);
    }
  }, [allSelectableIds, selectedChangeIds, setSelectedChangeIds]);

  const addWithDependencies = (changeId: string, selectedIds: Set<string>) => {
    const change = changeById.get(changeId);
    if (!change || blockedChangeIds.has(change.id)) {
      return;
    }

    change.dependsOnChangeIds.forEach((dependencyId) => {
      const dependency = changeById.get(dependencyId);
      if (dependency?.status === 'PENDING' || dependency?.status === 'FAILED') {
        addWithDependencies(dependencyId, selectedIds);
      }
    });

    if (change.status === 'PENDING' || change.status === 'FAILED' || change.status === 'APPLIED') {
      selectedIds.add(change.id);
    }
  };

  const removeWithDependents = (changeId: string, selectedIds: Set<string>) => {
    selectedIds.delete(changeId);
    dependentsById.get(changeId)?.forEach((dependentId) => removeWithDependents(dependentId, selectedIds));
  };

  const toggleChange = (changeId: string, checked: boolean) => {
    const next = new Set(selectedChangeIds);

    if (checked) {
      addWithDependencies(changeId, next);
    } else {
      removeWithDependents(changeId, next);
    }

    setSelectedChangeIds(Array.from(next).filter((id) => allSelectableIds.includes(id)));
  };
  const selectedPendingChangeIds = selectedChangeIds.filter((id) => {
    const status = changeById.get(id)?.status;
    return status === 'PENDING' || status === 'FAILED';
  });
  const selectedAppliedChangeIds = selectedChangeIds.filter((id) => changeById.get(id)?.status === 'APPLIED');
  const allPendingSelectableIds = allSelectableIds.filter((id) => {
    const status = changeById.get(id)?.status;
    return status === 'PENDING' || status === 'FAILED';
  });

  return (
    <Dialog open={Boolean(proposal)} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90vh]! w-[98vw]! max-h-[90vh]! max-w-[1400px]! min-w-0 grid-rows-[auto_minmax(0,1fr)_auto] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-6 py-5">
          <div className="flex items-start justify-between gap-4 pr-8">
            <div className="min-w-0">
              <DialogTitle className="truncate">{proposal?.title ?? 'Cambios propuestos'}</DialogTitle>
              <DialogDescription className="mt-2 line-clamp-2">{proposal?.summary}</DialogDescription>
            </div>
            {proposal ? (
              <Badge variant={statusVariant(proposal.status)}>{proposalStatusLabels[proposal.status]}</Badge>
            ) : null}
          </div>
        </DialogHeader>

        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
          <Tabs
            defaultValue="changes"
            className="flex h-full min-w-0 flex-col lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)]"
          >
            <div className="min-h-0 min-w-0 border-b lg:border-r lg:border-b-0">
              <div className="border-b px-4 py-3">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="changes">Cambios</TabsTrigger>
                  <TabsTrigger value="detail">Detalle</TabsTrigger>
                </TabsList>
              </div>
              <ScrollArea className="h-full min-w-0 overflow-x-hidden pb-16 scrollbar-thin">
                <div className="p-4">
                  <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        checked={allSelected}
                        disabled={allSelectableIds.length === 0 || isPending}
                        onCheckedChange={(checked) => {
                          setSelectedChangeIds(checked === true ? allSelectableIds : []);
                        }}
                        aria-label="Seleccionar todos los cambios"
                      />
                      <span className="text-sm font-medium">Seleccionar todo</span>
                    </div>
                    <Badge variant="secondary">{selectedChangeIds.length} seleccionados</Badge>
                  </div>

                  <ul className="divide-y rounded-md border">
                    {proposal?.changes.map((change) => {
                      const selectable =
                        change.status === 'PENDING' || change.status === 'FAILED' || change.status === 'APPLIED';
                      const blocked = blockedChangeIds.has(change.id);
                      const isActive = selectedChange?.id === change.id;
                      const dependencyNames = change.dependsOnChangeIds
                        .map((dependencyId) => changeById.get(dependencyId)?.title ?? dependencyId)
                        .join(', ');

                      return (
                        <li
                          key={change.id}
                          className={isActive ? 'bg-muted/50' : 'transition-colors hover:bg-muted/30'}
                        >
                          <div className="flex gap-3 p-3">
                            <Checkbox
                              checked={selectedChangeIds.includes(change.id)}
                              className="mt-0.5"
                              disabled={!selectable || blocked || isPending}
                              onCheckedChange={(checked) => toggleChange(change.id, checked === true)}
                              aria-label={`Seleccionar ${change.title}`}
                            />
                            <button
                              type="button"
                              className="flex min-w-0 flex-1 flex-col gap-2 text-left"
                              onClick={() => setActiveChangeId(change.id)}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <span className="text-xs font-medium text-muted-foreground">
                                  {getChangeListLabel(change)}
                                </span>
                                <Badge className="shrink-0" variant={statusVariant(change.status)}>
                                  {changeStatusLabels[change.status]}
                                </Badge>
                              </div>
                              <span className="text-sm font-semibold leading-snug text-foreground">{change.title}</span>
                              {change.summary.trim() ? (
                                <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                                  {change.summary}
                                </p>
                              ) : null}
                              {blocked ? (
                                <p className="text-xs leading-relaxed text-destructive">
                                  Bloqueado por una dependencia rechazada u omitida
                                </p>
                              ) : dependencyNames ? (
                                <p className="text-xs leading-relaxed text-muted-foreground">
                                  Depende de: {dependencyNames}
                                </p>
                              ) : null}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </ScrollArea>
            </div>

            <div className="flex min-h-0 min-w-0 overflow-hidden">
              <TabsContent value="changes" className="m-0 h-full">
                <ChangeDetail change={selectedChange} labelResolver={labelResolver} />
              </TabsContent>
              <TabsContent value="detail" className="m-0 h-full">
                <ChangeDetail change={selectedChange} labelResolver={labelResolver} showRaw />
              </TabsContent>
            </div>
          </Tabs>
        </div>

        <DialogFooter className="border-t px-6 py-4 sm:flex-wrap">
          <DialogClose asChild>
            <Button variant="ghost">Cerrar</Button>
          </DialogClose>
          <Button
            variant="outline"
            disabled={selectedPendingChangeIds.length === 0 || isPending}
            onClick={() => onReject(selectedPendingChangeIds)}
          >
            {pendingAction === 'reject' ? (
              <LoaderCircleIcon data-icon="inline-start" className="animate-spin" />
            ) : (
              <XIcon data-icon="inline-start" />
            )}
            {pendingAction === 'reject' ? 'Rechazando...' : 'Rechazar seleccionados'}
          </Button>
          <Button
            variant="outline"
            disabled={selectedAppliedChangeIds.length === 0 || isPending}
            onClick={() => onUndo(selectedAppliedChangeIds)}
          >
            {pendingAction === 'undo' ? (
              <LoaderCircleIcon data-icon="inline-start" className="animate-spin" />
            ) : (
              <Undo2Icon data-icon="inline-start" />
            )}
            {pendingAction === 'undo' ? 'Deshaciendo...' : 'Deshacer seleccionados'}
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                disabled={allPendingSelectableIds.length === 0 || isPending}
                onClick={() => onApply(allPendingSelectableIds)}
              >
                <ListChecksIcon data-icon="inline-start" />
                Aplicar todo
              </Button>
            </TooltipTrigger>
            <TooltipContent>Aplica todos los cambios pendientes de esta propuesta.</TooltipContent>
          </Tooltip>
          <Button
            disabled={selectedPendingChangeIds.length === 0 || isPending}
            onClick={() => onApply(selectedPendingChangeIds)}
          >
            {pendingAction === 'apply' ? (
              <LoaderCircleIcon data-icon="inline-start" className="animate-spin" />
            ) : (
              <CheckIcon data-icon="inline-start" />
            )}
            {pendingAction === 'apply' ? 'Aplicando...' : 'Aplicar seleccionados'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
