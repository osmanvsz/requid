'use client';

import { useState } from 'react';
import {
  CircleDotIcon,
  LayoutGridIcon,
  ListFilterIcon,
  LoaderCircleIcon,
  PlusIcon,
  SquarePenIcon,
  Table2Icon,
} from 'lucide-react';

import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import { Checkbox } from '#/components/ui/checkbox';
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
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from '#/components/ui/popover';
import { ScrollArea } from '#/components/ui/scroll-area';
import { Separator } from '#/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '#/components/ui/table';
import { Textarea } from '#/components/ui/textarea';
import { requirementTypeLabelOptions } from '#/lib/requirements';

import { InlineEditableText } from '../InlineEditableText';
import { TiptapEditor } from '../TiptapEditor';
import {
  useCreateProjectModuleMutation,
  useCreateProjectRequirementMutation,
} from '#/hooks/project-workspace/use-workspace-persistence';
import { RequirementActionsDropdown } from '../RequirementActions';
import { RequirementCard } from '../RequirementCard';
import { RequirementSetQualityDialog } from '../RequirementSetQualityDialog';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import { useWorkspaceSync, workspaceSyncKeys } from '#/hooks/project-workspace/use-workspace-sync';
import { useWorkspaceViewMode } from '#/hooks/project-workspace/use-workspace-view-mode';
import { WorkspaceViewModeToggle } from '../WorkspaceViewModeToggle';
import type { ProjectRequirementRecord, RequirementPriority, RequirementStatus } from '../types';
import { cn } from '#/lib/utils';
import {
  hasRequirementFilters,
  requirementMatchesFilters,
  requirementPriorityOptions,
  requirementStatusOptions,
} from '../utils';

const requirementViewModes = ['cards', 'table', 'editor'] as const;

type RequirementViewMode = (typeof requirementViewModes)[number];

const requirementViewModeOptions = [
  { value: 'cards', label: 'Tarjetas', icon: LayoutGridIcon },
  { value: 'table', label: 'Tabla', icon: Table2Icon },
  { value: 'editor', label: 'Editor', icon: SquarePenIcon },
] satisfies Array<{ value: RequirementViewMode; label: string; icon: typeof LayoutGridIcon }>;

export default function ModuleWorkspaceView({
  moduleId,
}: {
  moduleId: string | null;
  focusedSubmoduleId: string | null;
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const updateModule = useProjectWorkspaceStore((state) => state.updateModule);
  const { enqueueChange } = useWorkspaceSync();
  const createModuleMutation = useCreateProjectModuleMutation(workspace.project.id);
  const createRequirementMutation = useCreateProjectRequirementMutation(workspace.project.id);
  const [submoduleDialogOpen, setSubmoduleDialogOpen] = useState(false);
  const [submoduleNameDraft, setSubmoduleNameDraft] = useState('');
  const [submoduleDescriptionDraft, setSubmoduleDescriptionDraft] = useState('');
  const [createTargetModuleId, setCreateTargetModuleId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [typeDraft, setTypeDraft] = useState<(typeof requirementTypeLabelOptions)[number] | null>(null);
  const [selectedStatuses, setSelectedStatuses] = useState<RequirementStatus[]>([]);
  const [selectedPriorities, setSelectedPriorities] = useState<RequirementPriority[]>([]);
  const [viewMode, setViewMode] = useWorkspaceViewMode('moduleRequirements', 'cards', requirementViewModes);

  if (!moduleId) {
    return null;
  }

  if (!Object.hasOwn(workspace.modulesById, moduleId)) {
    return null;
  }

  const moduleNode = workspace.modulesById[moduleId];
  const childModules = moduleNode.childIds.flatMap((id) => {
    if (!Object.hasOwn(workspace.modulesById, id)) {
      return [];
    }

    return [workspace.modulesById[id]];
  });
  const createTargetModule = createTargetModuleId ? workspace.modulesById[createTargetModuleId] : null;
  const requirementFilters = {
    statuses: selectedStatuses,
    priorities: selectedPriorities,
  };
  const hasFilters = hasRequirementFilters(requirementFilters);
  const childModuleRows = childModules
    .map((submodule) => ({
      submodule,
      requirements: submodule.requirementIds
        .map((id) => workspace.requirementsById[id])
        .filter((requirement) => requirementMatchesFilters(requirement, requirementFilters)),
    }))
    .filter((row) => !hasFilters || row.requirements.length > 0);
  const visibleRequirementCount = childModuleRows.reduce((total, row) => total + row.requirements.length, 0);

  function resetCreateDialog() {
    setCreateTargetModuleId(null);
    setTitleDraft('');
    setDescriptionDraft('');
    setTypeDraft(null);
  }

  function resetSubmoduleDialog() {
    setSubmoduleDialogOpen(false);
    setSubmoduleNameDraft('');
    setSubmoduleDescriptionDraft('');
  }

  function queueModuleUpdate(module: typeof moduleNode, input: { name: string; description: string }) {
    updateModule(module.id, input);
    enqueueChange({
      entityKey: workspaceSyncKeys.module(module.id),
      scope: 'modules',
      debounceMs: 0,
      operation: {
        type: 'module.update',
        moduleId: module.id,
        input,
      },
    });
  }

  function toggleStatus(status: RequirementStatus) {
    setSelectedStatuses((current) =>
      current.includes(status) ? current.filter((item) => item !== status) : [...current, status],
    );
  }

  function togglePriority(priority: RequirementPriority) {
    setSelectedPriorities((current) =>
      current.includes(priority) ? current.filter((item) => item !== priority) : [...current, priority],
    );
  }

  function clearFilters() {
    setSelectedStatuses([]);
    setSelectedPriorities([]);
  }

  function renderRequirementList(requirements: ProjectRequirementRecord[], emptyMessage: string) {
    if (requirements.length === 0) {
      return (
        <div className="rounded-xl border border-dashed border-border/70 px-5 py-6 text-sm text-muted-foreground">
          {emptyMessage}
        </div>
      );
    }

    if (viewMode === 'table') {
      return <RequirementTable requirements={requirements} />;
    }

    if (viewMode === 'editor') {
      return <RequirementInlineEditorList requirements={requirements} />;
    }

    return (
      <div className="flex flex-col gap-4">
        {requirements.map((requirement) => (
          <RequirementCard key={requirement.id} requirementId={requirement.id} />
        ))}
      </div>
    );
  }

  return (
    <>
      <ScrollArea className="h-full">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-10 py-16">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-1 flex-col gap-4">
              <InlineEditableText
                value={moduleNode.name}
                onCommit={(name) =>
                  queueModuleUpdate(moduleNode, {
                    name,
                    description: moduleNode.description,
                  })
                }
                displayClassName="px-1! py-1! text-4xl! font-semibold! tracking-tight!"
                inputClassName="h-12! px-1! py-1! text-4xl! font-semibold! tracking-tight!"
              />
              <InlineEditableText
                value={moduleNode.description}
                multiline
                onCommit={(description) =>
                  queueModuleUpdate(moduleNode, {
                    name: moduleNode.name,
                    description,
                  })
                }
                displayClassName="w-full! px-1! py-1! text-lg! leading-8! text-muted-foreground!"
              />
            </div>
          </div>

          {/* <Separator /> */}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center">
              <p className="text-xs text-muted-foreground px-1">
                {childModuleRows.length} {childModuleRows.length === 1 ? 'submódulo' : 'submódulos'}
              </p>
              <div className="mx-2 h-4 w-px bg-border" />
              <p className="text-xs text-muted-foreground px-1">
                {visibleRequirementCount} {visibleRequirementCount === 1 ? 'requerimiento' : 'requerimientos'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3">
              <div className="mx-2 hidden h-4 w-px bg-border md:block" />
              <RequirementFiltersPopover
                selectedStatuses={selectedStatuses}
                selectedPriorities={selectedPriorities}
                onToggleStatus={toggleStatus}
                onTogglePriority={togglePriority}
                onClear={clearFilters}
              />
              <RequirementSetQualityDialog scope={{ scopeType: 'MODULE', moduleId }} label="" size="icon" />
              <Button variant="ghost" size="icon" onClick={() => setSubmoduleDialogOpen(true)}>
                <PlusIcon data-icon="inline-start" />
              </Button>
              <WorkspaceViewModeToggle
                value={viewMode}
                options={requirementViewModeOptions}
                onValueChange={setViewMode}
              />
            </div>
          </div>

          <div className="flex flex-col gap-16">
            {childModuleRows.length > 0 ? (
              childModuleRows.map(({ submodule, requirements }) => (
                <section key={submodule.id} id={`workspace-${submodule.id}`} className="scroll-mt-24">
                  <div className="mb-5 flex flex-col gap-3">
                    <div className="flex gap-2 justify-between">
                      <InlineEditableText
                        value={submodule.name}
                        onCommit={(name) =>
                          queueModuleUpdate(submodule, {
                            name,
                            description: submodule.description,
                          })
                        }
                        displayClassName="px-1! py-1! text-3xl! font-semibold! tracking-tight!"
                        inputClassName="h-11! px-1! py-1! text-3xl! font-semibold! tracking-tight!"
                      />
                      <div className="flex items-center gap-3">
                        <Badge variant="ghost" className="text-xs text-muted-foreground">
                          {requirements.length}
                        </Badge>
                        <Button variant="ghost" size="icon-xs" onClick={() => setCreateTargetModuleId(submodule.id)}>
                          <PlusIcon data-icon="inline-start" />
                        </Button>
                      </div>
                    </div>
                    <InlineEditableText
                      value={submodule.description}
                      multiline
                      onCommit={(description) =>
                        queueModuleUpdate(submodule, {
                          name: submodule.name,
                          description,
                        })
                      }
                      displayClassName="max-w-full! px-1! py-1! text-sm! text-muted-foreground!"
                      inputClassName="max-w-full! px-1! py-1! text-sm! text-muted-foreground!"
                    />
                  </div>

                  {renderRequirementList(requirements, 'Este submódulo aún no tiene requerimientos asociados.')}
                </section>
              ))
            ) : (
              <Empty className="border border-border/60">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <CircleDotIcon />
                  </EmptyMedia>
                  <EmptyTitle>No hay requerimientos visibles</EmptyTitle>
                  <EmptyDescription>Ajusta o limpia los filtros de estado y prioridad.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </div>
        </div>
      </ScrollArea>

      <Dialog
        open={submoduleDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            resetSubmoduleDialog();
            return;
          }

          setSubmoduleDialogOpen(true);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuevo submódulo</DialogTitle>
            <DialogDescription>Se agregará dentro de {moduleNode.name}.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <div className="grid gap-2">
              <label className="text-sm font-medium">Nombre</label>
              <Input
                value={submoduleNameDraft}
                onChange={(event) => setSubmoduleNameDraft(event.target.value)}
                placeholder="Nombre del submódulo"
              />
            </div>

            <div className="grid gap-2">
              <label className="text-sm font-medium">Descripción</label>
              <Textarea
                rows={4}
                value={submoduleDescriptionDraft}
                onChange={(event) => setSubmoduleDescriptionDraft(event.target.value)}
                placeholder="Opcional"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={resetSubmoduleDialog} disabled={createModuleMutation.isPending}>
              Cancelar
            </Button>
            <Button
              disabled={createModuleMutation.isPending || submoduleNameDraft.trim().length === 0}
              onClick={() => {
                createModuleMutation.mutate(
                  {
                    name: submoduleNameDraft.trim(),
                    description: submoduleDescriptionDraft.trim(),
                    parentId: moduleNode.id,
                  },
                  {
                    onSuccess: () => {
                      resetSubmoduleDialog();
                    },
                  },
                );
              }}
            >
              {createRequirementMutation.isPending ? (
                <LoaderCircleIcon data-icon="inline-start" className="animate-spin" />
              ) : null}
              {createRequirementMutation.isPending ? 'Guardando...' : 'Crear'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={createTargetModuleId !== null}
        onOpenChange={(open) => {
          if (!open) {
            resetCreateDialog();
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuevo requerimiento</DialogTitle>
            <DialogDescription>
              Se agregará en {createTargetModule?.name ?? 'el submódulo seleccionado'} con estado inicial Propuesto.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <div className="grid gap-2">
              <label className="text-sm font-medium">Título corto</label>
              <Input
                value={titleDraft}
                onChange={(event) => setTitleDraft(event.target.value)}
                placeholder="Opcional"
              />
            </div>

            <div className="grid gap-2">
              <label className="text-sm font-medium">Descripción</label>
              <Textarea
                rows={6}
                value={descriptionDraft}
                onChange={(event) => setDescriptionDraft(event.target.value)}
                placeholder="Describe el requerimiento"
              />
            </div>

            <div className="grid gap-2">
              <label className="text-sm font-medium">Tipo</label>
              <select
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={typeDraft ?? ''}
                onChange={(event) =>
                  setTypeDraft(
                    event.target.value ? (event.target.value as (typeof requirementTypeLabelOptions)[number]) : null,
                  )
                }
              >
                <option value="">Asignar automáticamente</option>
                {requirementTypeLabelOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={resetCreateDialog} disabled={createRequirementMutation.isPending}>
              Cancelar
            </Button>
            <Button
              disabled={
                createRequirementMutation.isPending || !createTargetModuleId || descriptionDraft.trim().length === 0
              }
              onClick={() => {
                if (!createTargetModuleId) {
                  return;
                }

                createRequirementMutation.mutate(
                  {
                    moduleId: createTargetModuleId,
                    title: titleDraft.trim() || null,
                    description: descriptionDraft,
                    type: typeDraft,
                  },
                  {
                    onSuccess: () => {
                      resetCreateDialog();
                    },
                  },
                );
              }}
            >
              Crear
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function RequirementTable({ requirements }: { requirements: ProjectRequirementRecord[] }) {
  const selectedRequirementId = useProjectWorkspaceStore((state) => state.selectedRequirementId);
  const selectRequirement = useProjectWorkspaceStore((state) => state.selectRequirement);

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-32">Codigo</TableHead>
            <TableHead>Descripcion</TableHead>
            <TableHead className="w-12 text-right">Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {requirements.map((requirement) => (
            <TableRow
              key={requirement.id}
              data-state={selectedRequirementId === requirement.id ? 'selected' : undefined}
              className="cursor-pointer"
              onClick={() => selectRequirement(requirement.id)}
            >
              <TableCell className="align-top font-medium">{requirement.code}</TableCell>
              <TableCell className="max-w-2xl align-top whitespace-normal">
                <p className="wrap-break-word line-clamp-3 leading-6">{requirement.text}</p>
              </TableCell>
              <TableCell className="text-center">
                <RequirementActionsDropdown requirementId={requirement.id} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function RequirementInlineEditorList({ requirements }: { requirements: ProjectRequirementRecord[] }) {
  const updateRequirement = useProjectWorkspaceStore((state) => state.updateRequirement);
  const selectRequirement = useProjectWorkspaceStore((state) => state.selectRequirement);
  const { enqueueChange } = useWorkspaceSync();

  function queueRequirementUpdate(
    requirement: ProjectRequirementRecord,
    patch: Partial<Pick<ProjectRequirementRecord, 'title' | 'text'>>,
  ) {
    const nextRequirement = {
      ...requirement,
      ...patch,
    };

    updateRequirement(requirement.id, patch);

    if (!nextRequirement.text.trim()) {
      return;
    }

    enqueueChange({
      entityKey: workspaceSyncKeys.requirement(requirement.id),
      scope: 'modules',
      operation: {
        type: 'requirement.update',
        requirementId: nextRequirement.id,
        baseVersion: nextRequirement.version,
        input: {
          title: nextRequirement.title,
          text: nextRequirement.text,
          type: nextRequirement.type,
          level: nextRequirement.level,
          priority: nextRequirement.priority,
          risk: nextRequirement.risk,
          difficulty: nextRequirement.difficulty,
          status: nextRequirement.status,
          derivedFromBusinessRequirementId: nextRequirement.derivedFromBusinessRequirementId,
          parentRequirementId: nextRequirement.parentRequirementId,
          justification: nextRequirement.justification,
        },
      },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {requirements.map((requirement) => (
        <section
          key={requirement.id}
          className="rounded-lg border bg-card/20 p-4 transition-colors hover:bg-card/35"
          onClick={() => selectRequirement(requirement.id)}
        >
          <div className="flex items-center gap-0 pl-2">
            <p className="flex text-sm uppercase tracking-[0.2em] text-muted-foreground min-w-16">{requirement.code}</p>
            <div className="mx-2 h-4 w-px bg-border" />
            <InlineEditableText
              value={requirement.title}
              placeholder="Titulo corto"
              onCommit={(title) => queueRequirementUpdate(requirement, { title })}
              displayClassName="px-2! py-1! text-base! font-semibold!"
              inputClassName="px-2! py-1! text-base! font-semibold!"
            />
          </div>

          <div className="mt-3 rounded-md px-2 transition-colors hover:bg-accent/30">
            <TiptapEditor
              content={requirement.text}
              placeholder="Describe el requerimiento..."
              onCommit={(text) => queueRequirementUpdate(requirement, { text })}
            />
          </div>
        </section>
      ))}
    </div>
  );
}

function RequirementFiltersPopover({
  selectedStatuses,
  selectedPriorities,
  onToggleStatus,
  onTogglePriority,
  onClear,
}: {
  selectedStatuses: RequirementStatus[];
  selectedPriorities: RequirementPriority[];
  onToggleStatus: (status: RequirementStatus) => void;
  onTogglePriority: (priority: RequirementPriority) => void;
  onClear: () => void;
}) {
  const activeCount = selectedStatuses.length + selectedPriorities.length;
  const hasFilters = activeCount > 0;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant={hasFilters ? 'outline' : 'ghost'}
          size="sm"
          className="relative"
          aria-label={hasFilters ? `Filtros activos (${activeCount})` : 'Filtrar requerimientos'}
        >
          <ListFilterIcon />
          {hasFilters ? <span className="text-xs text-muted-foreground">{activeCount}</span> : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <PopoverHeader className="gap-1 border-b px-4 py-3">
          <PopoverTitle>Filtros</PopoverTitle>
        </PopoverHeader>

        <div className="space-y-4 px-4 py-3">
          <RequirementFilterGroup
            label="Estado"
            options={requirementStatusOptions}
            selectedValues={selectedStatuses}
            onToggle={onToggleStatus}
          />
          <Separator />
          <RequirementFilterGroup
            label="Prioridad"
            options={requirementPriorityOptions}
            selectedValues={selectedPriorities}
            onToggle={onTogglePriority}
          />
        </div>

        {hasFilters ? (
          <div className="flex items-center justify-between gap-2 border-t px-3 py-2">
            <p className="text-xs text-muted-foreground">
              {activeCount} {activeCount === 1 ? 'filtro activo' : 'filtros activos'}
            </p>
            <Button variant="ghost" size="sm" onClick={onClear}>
              Limpiar
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function RequirementFilterGroup<T extends string>({
  label,
  options,
  selectedValues,
  onToggle,
}: {
  label: string;
  options: T[];
  selectedValues: T[];
  onToggle: (value: T) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</legend>
      <div className="space-y-0.5">
        {options.map((option) => {
          const optionId = `requirement-filter-${label}-${option}`;
          const checked = selectedValues.includes(option);

          return (
            <label
              key={option}
              htmlFor={optionId}
              className={cn(
                'flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors',
                checked ? 'bg-accent/70 text-accent-foreground' : 'hover:bg-accent/40',
              )}
            >
              <Checkbox id={optionId} checked={checked} onCheckedChange={() => onToggle(option)} aria-label={option} />
              <span className="flex-1 leading-none">{option}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
