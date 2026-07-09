'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2Icon, FolderIcon, SearchIcon } from 'lucide-react';

import type { ProjectModuleNode, ProjectRequirementRecord } from '#/components/project-workspace/types';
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
import { Input } from '#/components/ui/input';
import { ScrollArea } from '#/components/ui/scroll-area';
import { Separator } from '#/components/ui/separator';
import { Spinner } from '#/components/ui/spinner';
import { cn } from '#/lib/utils';

type RequirementMoveDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requirement: ProjectRequirementRecord;
  modulesById: Record<string, ProjectModuleNode>;
  rootModuleIds: string[];
  pending: boolean;
  onConfirm: (targetModuleId: string) => void | Promise<void>;
};

type ModuleGroup = {
  root: ProjectModuleNode;
  submodules: ProjectModuleNode[];
};

function normalizeSearch(value: string) {
  return value.trim().toLocaleLowerCase();
}

function getModulePath(root: ProjectModuleNode | undefined, submodule: ProjectModuleNode | undefined) {
  if (!submodule) {
    return 'Sin submodulo';
  }

  if (!root || root.id === submodule.id) {
    return submodule.name;
  }

  return `${root.name} / ${submodule.name}`;
}

export function RequirementMoveDialog({
  open,
  onOpenChange,
  requirement,
  modulesById,
  rootModuleIds,
  pending,
  onConfirm,
}: RequirementMoveDialogProps) {
  const [query, setQuery] = useState('');
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const currentSubmodule = modulesById[requirement.submoduleId];
  const currentRoot = modulesById[requirement.moduleId];
  const selectedSubmodule = selectedModuleId ? modulesById[selectedModuleId] : null;
  const canMove = Boolean(selectedSubmodule && selectedSubmodule.id !== requirement.submoduleId && !pending);

  const groups = useMemo<ModuleGroup[]>(() => {
    const normalizedQuery = normalizeSearch(query);

    return rootModuleIds
      .map((rootModuleId) => modulesById[rootModuleId])
      .filter((root): root is ProjectModuleNode => Boolean(root))
      .map((root) => {
        const rootMatches = normalizeSearch(root.name).includes(normalizedQuery);
        const submodules = root.childIds
          .map((submoduleId) => modulesById[submoduleId])
          .filter((submodule): submodule is ProjectModuleNode => Boolean(submodule.parentId))
          .filter(
            (submodule) =>
              normalizedQuery.length === 0 || rootMatches || normalizeSearch(submodule.name).includes(normalizedQuery),
          );

        return {
          root,
          submodules,
        };
      })
      .filter((group) => group.submodules.length > 0);
  }, [modulesById, query, rootModuleIds]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelectedModuleId(null);
    }
  }, [open]);

  useEffect(() => {
    setSelectedModuleId(null);
  }, [requirement.id]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (pending && !nextOpen) {
      return;
    }

    onOpenChange(nextOpen);

    if (!nextOpen) {
      setQuery('');
      setSelectedModuleId(null);
    }
  };

  const handleConfirm = async () => {
    if (!selectedModuleId || selectedModuleId === requirement.submoduleId || pending) {
      return;
    }

    await onConfirm(selectedModuleId);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[min(800px,calc(100vh-2rem))] gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="px-6 pt-6 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{requirement.code}</Badge>
            <Badge variant="secondary">Version {requirement.version}</Badge>
          </div>
          <DialogTitle>Mover a submodulo</DialogTitle>
          <DialogDescription className="line-clamp-2">
            {requirement.title || 'Requerimiento sin titulo'}
          </DialogDescription>
          <div className="flex min-w-0 flex-col gap-1 rounded-md border bg-muted/30 px-3 py-2 text-sm">
            <span className="text-xs font-medium uppercase text-muted-foreground">Ubicacion actual</span>
            <span className="truncate text-foreground">{getModulePath(currentRoot, currentSubmodule)}</span>
          </div>
        </DialogHeader>

        <Separator />

        <div className="flex min-h-0 flex-col gap-4 px-6 py-4">
          <div className="relative">
            <SearchIcon
              data-icon="input-start"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar modulo o submodulo"
              className="pl-9"
              disabled={pending}
            />
          </div>

          <ScrollArea className="h-[min(52vh,420px)] rounded-md border">
            {groups.length > 0 ? (
              <div className="flex flex-col gap-4 p-3">
                {groups.map((group) => (
                  <div key={group.root.id} className="flex min-w-0 flex-col gap-2">
                    <div className="flex min-w-0 items-center justify-between gap-3 px-1">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{group.root.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {group.submodules.length} submodulo{group.submodules.length === 1 ? '' : 's'}
                        </p>
                      </div>
                      <Badge variant="outline">Modulo raiz</Badge>
                    </div>

                    <div className="flex flex-col gap-2">
                      {group.submodules.map((submodule) => {
                        const isCurrent = submodule.id === requirement.submoduleId;
                        const isSelected = submodule.id === selectedModuleId;

                        return (
                          <Button
                            key={submodule.id}
                            type="button"
                            variant="ghost"
                            disabled={isCurrent || pending}
                            aria-pressed={isSelected}
                            className={cn(
                              'h-auto w-full justify-start gap-3 whitespace-normal rounded-md border px-3 py-3 text-left',
                              isSelected
                                ? 'border-primary bg-primary/5 text-foreground hover:bg-primary/10'
                                : 'border-border/70 bg-background hover:bg-accent',
                            )}
                            onClick={() => setSelectedModuleId(submodule.id)}
                          >
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                              <FolderIcon data-icon="inline-start" className="size-4" />
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col gap-1">
                              <span className="truncate text-sm font-medium">{submodule.name}</span>
                              <span className="text-xs text-muted-foreground">
                                {submodule.requirementCount} requerimiento
                                {submodule.requirementCount === 1 ? '' : 's'}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-2">
                              {isCurrent ? <Badge variant="secondary">Actual</Badge> : null}
                              {isSelected ? (
                                <CheckCircle2Icon data-icon="inline-end" className="size-4 text-primary" />
                              ) : null}
                            </span>
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Empty className="min-h-56 border-none p-6">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SearchIcon />
                  </EmptyMedia>
                  <EmptyTitle>No hay submodulos</EmptyTitle>
                  <EmptyDescription>No se encontraron destinos con la busqueda actual.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </ScrollArea>
        </div>

        <DialogFooter className="border-t px-6 py-4">
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleConfirm} disabled={!canMove}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            Mover
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
