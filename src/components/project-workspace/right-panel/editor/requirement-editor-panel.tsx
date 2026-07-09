'use client';

import { useEffect, useMemo, useState } from 'react';
import { EllipsisVerticalIcon, HistoryIcon, LoaderCircleIcon, MoveRightIcon, SparklesIcon, XIcon } from 'lucide-react';

import { InlineEditableText } from '#/components/project-workspace/InlineEditableText';
import { RequirementQualityAnalysisPanel } from '#/components/project-workspace/RequirementQualityAnalysisPanel';
import {
  RequirementOriginSelect,
  RequirementRelationsSection,
} from '#/components/project-workspace/RequirementTraceability';
import { requirementRelationTypeCodeToLabel } from '#/lib/requirements';
import {
  requirementDifficultyOptions,
  requirementLevelOptions,
  requirementPriorityOptions,
  requirementRiskOptions,
  requirementStatusOptions,
  requirementTypeOptions,
} from '#/components/project-workspace/utils';
import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '#/components/ui/empty';
import { Field, FieldContent, FieldGroup, FieldLabel, FieldTitle } from '#/components/ui/field';
import { ScrollArea } from '#/components/ui/scroll-area';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '#/components/ui/sheet';
import { Separator } from '#/components/ui/separator';
import { Textarea } from '#/components/ui/textarea';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import {
  useDeleteProjectRequirementMutation,
  useDismissRequirementAiSuggestionMutation,
  useMoveProjectRequirementMutation,
} from '#/hooks/project-workspace/use-workspace-persistence';
import { useWorkspaceSync, workspaceSyncKeys } from '#/hooks/project-workspace/use-workspace-sync';
import type { ProjectModuleNode, ProjectRequirementRecord } from '#/components/project-workspace/types';

import EditorSelect from './editor-select';
import { RequirementHistoryDialog } from './requirement-history-dialog';
import { RequirementMoveDialog } from './requirement-move-dialog';

function formatRequirementModulePath(
  modulesById: Partial<Record<string, ProjectModuleNode>>,
  req: ProjectRequirementRecord,
): string | null {
  const submodule = modulesById[req.submoduleId];
  if (!submodule) {
    return null;
  }

  if (submodule.parentId) {
    const parent = modulesById[submodule.parentId];
    if (parent) {
      return `${parent.name} · ${submodule.name}`;
    }
  }

  return submodule.name;
}

function getSuggestionDetail(details: Record<string, unknown> | null, key: string) {
  const value = details?.[key];
  return typeof value === 'string' && value.trim() ? value : null;
}

function RequirementAiSuggestionsSection({ requirementId }: { requirementId: string }) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const requirement = workspace.requirementsById[requirementId];
  const dismissSuggestionMutation = useDismissRequirementAiSuggestionMutation(workspace.project.id);

  if (requirement.aiSuggestions.length === 0) {
    return null;
  }

  return (
    <FieldGroup>
      <Field>
        <div className="flex items-center justify-between gap-2">
          <FieldTitle>Sugerencias IA</FieldTitle>
          <Badge variant="secondary">{requirement.aiSuggestions.length}</Badge>
        </div>
      </Field>

      {requirement.aiSuggestions.map((suggestion) => {
        const isRelation = suggestion.kind === 'RELATION';
        const relationType = getSuggestionDetail(suggestion.details, 'relationType');
        const relatedCode = getSuggestionDetail(suggestion.details, 'relatedRequirementCode');
        const relatedTitle = getSuggestionDetail(suggestion.details, 'relatedRequirementTitle');
        const moduleName = getSuggestionDetail(suggestion.details, 'suggestedModuleName');
        const submoduleName = getSuggestionDetail(suggestion.details, 'suggestedSubmoduleName');
        const rationale = getSuggestionDetail(suggestion.details, 'rationale');
        const isDismissing =
          dismissSuggestionMutation.isPending && dismissSuggestionMutation.variables.suggestionId === suggestion.id;

        return (
          <Card key={suggestion.id} className="gap-3">
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{isRelation ? 'Relacion' : 'Agrupacion'}</Badge>
                  {isRelation && relationType ? (
                    <Badge variant="secondary">{requirementRelationTypeCodeToLabel(relationType)}</Badge>
                  ) : null}
                </div>
                <CardTitle className="text-sm">{suggestion.title ?? 'Sugerencia IA'}</CardTitle>
                <CardDescription>{suggestion.message}</CardDescription>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0"
                disabled={isDismissing}
                onClick={() =>
                  dismissSuggestionMutation.mutate({
                    requirementId: requirement.id,
                    suggestionId: suggestion.id,
                  })
                }
              >
                <XIcon />
                <span className="sr-only">Descartar sugerencia</span>
              </Button>
            </CardHeader>
            {(relatedCode || moduleName || submoduleName || rationale) && (
              <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
                {relatedCode ? (
                  <p>
                    Requerimiento relacionado: {relatedCode}
                    {relatedTitle ? ` - ${relatedTitle}` : ''}
                  </p>
                ) : null}
                {moduleName || submoduleName ? (
                  <p>Agrupacion sugerida: {[moduleName, submoduleName].filter(Boolean).join(' / ')}</p>
                ) : null}
                {rationale ? <p>Motivo: {rationale}</p> : null}
              </CardContent>
            )}
          </Card>
        );
      })}
    </FieldGroup>
  );
}

export function RequirementEditorPanel({ requirementId }: { requirementId: string | null }) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const updateRequirement = useProjectWorkspaceStore((state) => state.updateRequirement);
  const deleteRequirementMutation = useDeleteProjectRequirementMutation(workspace.project.id);
  const moveRequirementMutation = useMoveProjectRequirementMutation(workspace.project.id);
  const { enqueueChange, flushEntity, getEntityState } = useWorkspaceSync();
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveSyncing, setMoveSyncing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySyncing, setHistorySyncing] = useState(false);
  const [childRequirementsSheetOpen, setChildRequirementsSheetOpen] = useState(false);
  const requirement = requirementId ? workspace.requirementsById[requirementId] : null;
  const childRequirements = useMemo(() => {
    if (!requirement) {
      return [];
    }

    return requirement.childRequirementIds
      .map((id) => workspace.requirementsById[id])
      .filter((item): item is ProjectRequirementRecord => Boolean(item))
      .sort((a, b) => a.code.localeCompare(b.code, 'es-MX'));
  }, [requirement, workspace.requirementsById]);
  const derivedChildCount = childRequirements.length;

  useEffect(() => {
    setChildRequirementsSheetOpen(false);
  }, [requirementId]);

  if (!requirementId) {
    return (
      <Empty className="m-4 border-border/60">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SparklesIcon />
          </EmptyMedia>
          <EmptyTitle>Selecciona un requerimiento</EmptyTitle>
          <EmptyDescription>
            El panel de edicion contextual aparecera aqui cuando selecciones una tarjeta en el centro.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (!requirement) {
    return (
      <Empty className="m-4 border-border/60">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SparklesIcon />
          </EmptyMedia>
          <EmptyTitle>Requerimiento no disponible</EmptyTitle>
          <EmptyDescription>No se encontro este requerimiento en el workspace.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const requirementSyncKey = workspaceSyncKeys.requirement(requirement.id);
  const requirementSyncState = getEntityState(requirementSyncKey);
  const queueRequirementUpdate = (nextRequirement: typeof requirement) => {
    enqueueChange({
      entityKey: requirementSyncKey,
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
  };
  const patchRequirement = (patch: Parameters<typeof updateRequirement>[1]) => {
    const nextRequirement = {
      ...requirement,
      ...patch,
    };
    updateRequirement(requirement.id, patch);
    queueRequirementUpdate(nextRequirement);
  };

  const flushRequirement = () => {
    void flushEntity(requirementSyncKey);
  };
  const flushHistoryEntities = () =>
    Promise.all([
      flushEntity(requirementSyncKey),
      ...requirement.acceptanceCriteria.map((criterion) =>
        flushEntity(workspaceSyncKeys.acceptanceCriterion(criterion.id)),
      ),
    ]).then(() => undefined);
  const handleOpenHistory = () => {
    setHistoryOpen(true);
    setHistorySyncing(true);
    void flushHistoryEntities().finally(() => setHistorySyncing(false));
  };
  const handleHistoryOpenChange = (nextOpen: boolean) => {
    setHistoryOpen(nextOpen);
    if (!nextOpen) {
      setHistorySyncing(false);
    }
  };
  const handleMoveRequirement = async (targetModuleId: string) => {
    setMoveSyncing(true);

    try {
      await flushEntity(requirementSyncKey);
      await moveRequirementMutation.mutateAsync({
        requirement,
        targetModuleId,
      });
      setMoveOpen(false);
    } finally {
      setMoveSyncing(false);
    }
  };
  const handleMoveOpenChange = (nextOpen: boolean) => {
    setMoveOpen(nextOpen);
    if (!nextOpen) {
      setMoveSyncing(false);
    }
  };
  const handleDelete = () => {
    if (!window.confirm(`Eliminar el requerimiento ${requirement.code}?`)) {
      return;
    }

    deleteRequirementMutation.mutate(requirement.id);
  };

  return (
    <>
      <ScrollArea className="h-full">
        <div className="flex flex-col gap-5 px-4 py-4">
          <div className="flex flex-col items-start justify-between gap-3">
            <div className="flex w-full items-center justify-between gap-2">
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{requirement.code}</p>
              <div className="flex items-center gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="size-7">
                      <EllipsisVerticalIcon />
                      <span className="sr-only">Opciones</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onClick={() => setMoveOpen(true)}>
                      <MoveRightIcon data-icon="inline-start" />
                      Mover a submodulo
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleOpenHistory}>
                      <HistoryIcon data-icon="inline-start" />
                      Historial de cambios
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={deleteRequirementMutation.isPending}
                      onClick={handleDelete}
                    >
                      Eliminar requerimiento
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            <div className="flex w-full items-center gap-2">
              <InlineEditableText
                value={requirement.title}
                placeholder="Sin titulo"
                onCommit={(nextTitle) => {
                  patchRequirement({ title: nextTitle });
                  flushRequirement();
                }}
                displayClassName="w-full! py-1! mt-1! text-md! font-semibold! tracking-tight! hover:bg-accent/50!"
                inputClassName="w-full! mt-1! text-md! font-semibold! tracking-tight!"
              />
              <Badge variant="outline" className="shrink-0 gap-1">
                {requirementSyncState.status === 'saving' ? (
                  <LoaderCircleIcon className="size-3 animate-spin" />
                ) : null}
                {requirementSyncState.status === 'saving'
                  ? 'Guardando...'
                  : requirementSyncState.status === 'saved'
                    ? 'Guardado'
                    : requirementSyncState.status === 'dirty'
                      ? 'Pendiente'
                      : requirementSyncState.status === 'error' || requirementSyncState.status === 'conflict'
                        ? 'Error al guardar'
                        : 'Sin cambios'}
              </Badge>
            </div>
          </div>

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="requirement-text">Texto</FieldLabel>
              <FieldContent>
                <Textarea
                  id="requirement-text"
                  rows={4}
                  value={requirement.text}
                  onChange={(event) => patchRequirement({ text: event.target.value })}
                  onBlur={() => flushRequirement()}
                />
              </FieldContent>
            </Field>
          </FieldGroup>

          <Separator />

          <FieldGroup>
            <Field>
              <FieldTitle>Clasificación</FieldTitle>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <EditorSelect
                label="Tipo"
                value={requirement.type}
                options={requirementTypeOptions}
                onValueChange={(value) => patchRequirement({ type: value })}
                onCloseAutoFocus={() => flushRequirement()}
              />
              <EditorSelect
                label="Nivel"
                value={requirement.level}
                options={requirementLevelOptions}
                onValueChange={(value) => patchRequirement({ level: value })}
                onCloseAutoFocus={() => flushRequirement()}
              />
            </div>
          </FieldGroup>

          <Separator />

          <FieldGroup>
            <Field>
              <FieldTitle>Atributos</FieldTitle>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <EditorSelect
                label="Prioridad"
                value={requirement.priority}
                options={requirementPriorityOptions}
                onValueChange={(value) => patchRequirement({ priority: value })}
                onCloseAutoFocus={() => flushRequirement()}
              />
              <EditorSelect
                label="Riesgo"
                value={requirement.risk}
                options={requirementRiskOptions}
                onValueChange={(value) => patchRequirement({ risk: value })}
                onCloseAutoFocus={() => flushRequirement()}
              />
              <EditorSelect
                label="Estado"
                value={requirement.status}
                options={requirementStatusOptions}
                onValueChange={(value) => patchRequirement({ status: value })}
                onCloseAutoFocus={() => flushRequirement()}
              />
              <EditorSelect
                label="Dificultad"
                value={requirement.difficulty}
                options={requirementDifficultyOptions}
                onValueChange={(value) => patchRequirement({ difficulty: value })}
                onCloseAutoFocus={() => flushRequirement()}
              />
            </div>
          </FieldGroup>

          <Separator />

          <FieldGroup>
            <Field>
              <FieldTitle>Trazabilidad</FieldTitle>
            </Field>

            <RequirementOriginSelect
              requirement={requirement}
              onChange={(patch) => patchRequirement(patch)}
              onCloseAutoFocus={() => flushRequirement()}
            />
          </FieldGroup>

          <Separator />

          <FieldGroup>
            <Field orientation="horizontal">
              <FieldTitle>Requerimientos derivados</FieldTitle>
              <span className="text-sm text-muted-foreground">{derivedChildCount}</span>
            </Field>

            {derivedChildCount === 0 ? (
              <p className="text-sm text-muted-foreground">Sin requerimientos derivados.</p>
            ) : (
              <Button type="button" variant="outline" onClick={() => setChildRequirementsSheetOpen(true)}>
                Ver requerimientos derivados
              </Button>
            )}
          </FieldGroup>

          <Separator />

          <RequirementRelationsSection requirementId={requirement.id} presentation="overlay" />

          <Separator />

          <RequirementAiSuggestionsSection requirementId={requirement.id} />

          {requirement.aiSuggestions.length > 0 ? <Separator /> : null}

          <RequirementQualityAnalysisPanel requirementId={requirement.id} />

          <Separator />
        </div>
      </ScrollArea>

      {derivedChildCount > 0 ? (
        <Sheet open={childRequirementsSheetOpen} onOpenChange={setChildRequirementsSheetOpen}>
          <SheetContent side="right" className="flex h-full min-h-0 w-full flex-col gap-0 border-l p-0 sm:max-w-md">
            <SheetHeader className="shrink-0 space-y-1 border-b px-4 py-4 text-left">
              <SheetTitle className="text-lg">Requerimientos derivados</SheetTitle>
              <SheetDescription>
                Requerimientos del sistema que tienen a{' '}
                <span className="font-medium text-foreground">{requirement.code}</span> como requerimiento padre.
              </SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {childRequirements.map((child) => {
                const location = formatRequirementModulePath(workspace.modulesById, child);

                return (
                  <Card key={child.id} className="border-border/80 shadow-none">
                    <CardContent className="space-y-2 px-4 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 text-sm font-semibold leading-snug">
                          <span className="text-muted-foreground">{child.code}</span>
                          <span className="font-normal text-muted-foreground"> · </span>
                          <span className="text-foreground">{child.title.trim() || 'Sin título'}</span>
                        </div>
                        {location ? (
                          <Badge variant="outline" className="max-w-full shrink-0 truncate font-normal">
                            {location}
                          </Badge>
                        ) : null}
                      </div>
                      {child.text.trim() ? (
                        <p className="line-clamp-5 text-sm leading-relaxed text-muted-foreground">{child.text}</p>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            <SheetFooter className="shrink-0 border-t bg-muted/20 px-4 py-4 sm:flex-row sm:justify-end">
              <SheetClose asChild>
                <Button type="button" variant="secondary" className="w-full sm:w-auto">
                  Cerrar
                </Button>
              </SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : null}

      <RequirementHistoryDialog
        open={historyOpen}
        onOpenChange={handleHistoryOpenChange}
        projectId={workspace.project.id}
        requirement={requirement}
        syncing={historySyncing}
      />
      <RequirementMoveDialog
        open={moveOpen}
        onOpenChange={handleMoveOpenChange}
        requirement={requirement}
        modulesById={workspace.modulesById}
        rootModuleIds={workspace.rootModuleIds}
        pending={moveSyncing || moveRequirementMutation.isPending}
        onConfirm={handleMoveRequirement}
      />
    </>
  );
}
