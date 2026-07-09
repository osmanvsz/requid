import { useEffect, useRef, useState } from 'react';
import { EraserIcon, Loader2Icon, PlusIcon, SparklesIcon, Trash2Icon } from 'lucide-react';

import { ListSectionLayout } from '../ListSectionLayout';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import {
  useProjectOverviewListMutations,
  useRerunProjectInitialDataMutation,
  useResetProjectGeneratedWorkspaceDataMutation,
} from '#/hooks/project-workspace/use-workspace-persistence';
import { useWorkspaceSync, workspaceSyncKeys } from '#/hooks/project-workspace/use-workspace-sync';

import type { ProjectOverviewScopeLine, ProjectOverviewStakeholderLine, ProjectOverviewTextLine } from '../types';

import { cn } from '#/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '#/components/ui/alert-dialog';
import { Badge } from '#/components/ui/badge';
import { Button } from '#/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card';
import { Label } from '#/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '#/components/ui/select';
import { Textarea } from '#/components/ui/textarea';

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Borrador',
  ACTIVE: 'Activo',
  ARCHIVED: 'Archivado',
};

function EditableTextList({
  items,
  placeholder,
  addLabel,
  onChange,
  onFlush,
  onDelete,
  onAdd,
  isBusy,
}: {
  items: ProjectOverviewTextLine[];
  placeholder: string;
  addLabel: string;
  onChange: (id: string, text: string) => void;
  onFlush: (id: string) => void;
  onDelete: (id: string) => void | Promise<void>;
  onAdd: () => void | Promise<void>;
  isBusy: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((item) => (
        <div key={item.id} className="flex gap-2">
          <Textarea
            value={item.text}
            placeholder={placeholder}
            className="min-h-[72px] flex-1"
            onChange={(event) => onChange(item.id, event.target.value)}
            onBlur={() => onFlush(item.id)}
          />
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground hover:text-destructive"
                disabled={isBusy}
                aria-label="Eliminar"
              >
                <Trash2Icon className="size-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Eliminar este elemento?</AlertDialogTitle>
                <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={() => void onDelete(item.id)}>Eliminar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-fit"
        disabled={isBusy}
        onClick={() => void onAdd()}
      >
        <PlusIcon data-icon="inline-start" className="size-4" />
        {addLabel}
      </Button>
    </div>
  );
}

function EditableScopeList({
  title,
  items,
  onChange,
  onFlush,
  onDelete,
  onAdd,
  isBusy,
}: {
  title: string;
  items: ProjectOverviewScopeLine[];
  onChange: (id: string, description: string) => void;
  onFlush: (id: string) => void;
  onDelete: (id: string) => void | Promise<void>;
  onAdd: () => void | Promise<void>;
  isBusy: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {items.map((item) => (
          <div key={item.id} className="rounded-lg border border-border/60 bg-card/40 p-4">
            <div className="flex flex-col gap-3">
              <div>
                <Label className="text-xs text-muted-foreground" htmlFor={`scope-desc-${item.id}`}>
                  Descripción del alcance
                </Label>
                <Textarea
                  id={`scope-desc-${item.id}`}
                  value={item.description}
                  className="mt-1 min-h-[88px]"
                  onChange={(event) => onChange(item.id, event.target.value)}
                  onBlur={() => onFlush(item.id)}
                />
              </div>
              <div className="flex justify-end">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button type="button" variant="ghost" size="sm" className="text-destructive" disabled={isBusy}>
                      <Trash2Icon className="mr-1 size-4" />
                      Eliminar
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>¿Eliminar este alcance?</AlertDialogTitle>
                      <AlertDialogDescription>
                        No podrás eliminarlo si está vinculado a requerimientos de negocio.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction onClick={() => void onDelete(item.id)}>Eliminar</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={isBusy}
          onClick={() => void onAdd()}
        >
          <PlusIcon data-icon="inline-start" className="size-4" />
          Agregar
        </Button>
      </CardContent>
    </Card>
  );
}

function EditableStakeholderList({
  items,
  onChange,
  onFlush,
  onDelete,
  onAdd,
  isBusy,
}: {
  items: ProjectOverviewStakeholderLine[];
  onChange: (id: string, name: string, description: string | null) => void;
  onFlush: (id: string) => void;
  onDelete: (id: string) => void | Promise<void>;
  onAdd: () => void | Promise<void>;
  isBusy: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      {items.map((item) => (
        <div key={item.id} className="rounded-lg border border-border/60 bg-card/40 p-4">
          <div className="flex flex-col gap-3">
            <div>
              <Label className="text-xs text-muted-foreground">Nombre</Label>
              <Textarea
                id={`stake-name-${item.id}`}
                value={item.name}
                className="mt-1 min-h-[44px]"
                onChange={(event) => onChange(item.id, event.target.value, item.description)}
                onBlur={() => onFlush(item.id)}
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Descripción (opcional)</Label>
              <Textarea
                id={`stake-desc-${item.id}`}
                value={item.description ?? ''}
                className="mt-1 min-h-[64px]"
                onChange={(event) =>
                  onChange(item.id, item.name, event.target.value.trim() ? event.target.value : null)
                }
                onBlur={() => onFlush(item.id)}
              />
            </div>
            <div className="flex justify-end">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="text-destructive" disabled={isBusy}>
                    <Trash2Icon className="mr-1 size-4" />
                    Eliminar
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>¿Eliminar este stakeholder?</AlertDialogTitle>
                    <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void onDelete(item.id)}>Eliminar</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-fit"
        disabled={isBusy}
        onClick={() => void onAdd()}
      >
        <PlusIcon data-icon="inline-start" className="size-4" />
        Agregar stakeholder
      </Button>
    </div>
  );
}

export default function ProjectOverviewView() {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const updateOverviewBasics = useProjectWorkspaceStore((state) => state.updateOverviewBasics);
  const upsertOverviewListItem = useProjectWorkspaceStore((state) => state.upsertOverviewListItem);
  const overview = workspace.overview;
  const projectId = workspace.project.id;

  const m = useProjectOverviewListMutations(projectId);
  const resetGeneratedDataMutation = useResetProjectGeneratedWorkspaceDataMutation(projectId);
  const rerunInitialDataMutation = useRerunProjectInitialDataMutation(projectId);
  const { enqueueChange, flushAll, flushEntity } = useWorkspaceSync();

  const busy =
    Object.values(m).some((mutation) => mutation.isPending) ||
    resetGeneratedDataMutation.isPending ||
    rerunInitialDataMutation.isPending;

  const lastProjectIdRef = useRef<string | null>(null);
  const [desc, setDesc] = useState(overview.description);
  const [problem, setProblem] = useState(overview.problemStatement);
  const [projectTypeId, setProjectTypeId] = useState(overview.projectTypeId);

  useEffect(() => {
    if (lastProjectIdRef.current === projectId) {
      return;
    }
    lastProjectIdRef.current = projectId;
    setDesc(overview.description);
    setProblem(overview.problemStatement);
    setProjectTypeId(overview.projectTypeId);
  }, [projectId, overview.description, overview.problemStatement, overview.projectTypeId]);

  const overviewBasicsKey = workspaceSyncKeys.overviewBasics();
  const queueOverviewBasics = (next: { description: string; problemStatement: string; projectTypeId: string }) => {
    updateOverviewBasics(next);

    if (!next.description.trim() || !next.problemStatement.trim()) {
      return;
    }

    enqueueChange({
      entityKey: overviewBasicsKey,
      scope: 'overview',
      operation: {
        type: 'overviewBasics.update',
        input: {
          description: next.description.trim(),
          problemStatement: next.problemStatement.trim(),
          projectTypeId: next.projectTypeId,
        },
      },
    });
  };

  const queueTextLineUpdate = (list: 'objectives' | 'assumptions' | 'dependencies' | 'restrictions') => {
    return (id: string, text: string) => {
      const item = overview[list].find((line) => line.id === id);
      if (!item) {
        return;
      }

      upsertOverviewListItem(list, {
        ...item,
        text,
      });
      enqueueChange({
        entityKey: workspaceSyncKeys.overviewTextLine(list, id),
        scope: 'overview',
        operation: {
          type: 'overviewTextLine.update',
          list,
          itemId: id,
          text,
          sortOrder: item.sortOrder,
        },
      });
    };
  };

  const queueScopeLineUpdate = (list: 'scopeIncluded' | 'scopeExcluded') => {
    return (id: string, description: string) => {
      const item = overview[list].find((line) => line.id === id);
      if (!item) {
        return;
      }

      upsertOverviewListItem(list, {
        ...item,
        description,
      });
      enqueueChange({
        entityKey: workspaceSyncKeys.overviewScopeLine(id),
        scope: 'overview',
        operation: {
          type: 'overviewScopeLine.update',
          list,
          scopeAreaId: id,
          description,
          sortOrder: item.sortOrder,
        },
      });
    };
  };

  const queueStakeholderUpdate = (id: string, name: string, description: string | null) => {
    const item = overview.stakeholders.find((line) => line.id === id);
    if (!item) {
      return;
    }

    upsertOverviewListItem('stakeholders', {
      ...item,
      name,
      description,
    });
    enqueueChange({
      entityKey: workspaceSyncKeys.overviewStakeholder(id),
      scope: 'overview',
      operation: {
        type: 'overviewStakeholder.update',
        stakeholderId: id,
        name,
        description,
      },
    });
  };

  const resetGeneratedData = async () => {
    await flushAll();
    await resetGeneratedDataMutation.mutateAsync();
  };

  const rerunInitialData = async () => {
    await flushAll();
    await rerunInitialDataMutation.mutateAsync();
  };

  return (
    <ListSectionLayout
      title="Información general"
      description="Descripción del proyecto, contexto y listas asociadas. Los cambios en la información básica se guardan automáticamente."
      emptyTitle="Sin contenido"
      emptyDescription="No hay datos para mostrar."
      listClassName="flex flex-col gap-8"
    >
      <div className="flex flex-col gap-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Información básica</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6">
            <div className="flex flex-wrap gap-3">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Estado</Label>
                <div>
                  <Badge variant="secondary">{STATUS_LABEL[overview.status] ?? overview.status}</Badge>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Idioma</Label>
                <p className="text-sm">
                  {overview.language.nativeName}
                  <span className="text-muted-foreground"> ({overview.language.name})</span>
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="overview-desc">Descripción breve</Label>
              <Textarea
                id="overview-desc"
                value={desc}
                className={cn('min-h-[100px]', busy && 'opacity-70')}
                onChange={(e) => {
                  const nextValue = e.target.value;
                  setDesc(nextValue);
                  queueOverviewBasics({
                    description: nextValue,
                    problemStatement: problem,
                    projectTypeId,
                  });
                }}
                onBlur={() => void flushEntity(overviewBasicsKey)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="overview-problem">Planteamiento del problema</Label>
              <Textarea
                id="overview-problem"
                value={problem}
                className={cn('min-h-[120px]', busy && 'opacity-70')}
                onChange={(e) => {
                  const nextValue = e.target.value;
                  setProblem(nextValue);
                  queueOverviewBasics({
                    description: desc,
                    problemStatement: nextValue,
                    projectTypeId,
                  });
                }}
                onBlur={() => void flushEntity(overviewBasicsKey)}
              />
            </div>

            <div className="space-y-2">
              <Label>Tipo de proyecto</Label>
              <Select
                value={projectTypeId}
                onValueChange={(value) => {
                  setProjectTypeId(value);
                  queueOverviewBasics({
                    description: desc,
                    problemStatement: problem,
                    projectTypeId: value,
                  });
                  void flushEntity(overviewBasicsKey);
                }}
              >
                <SelectTrigger className="w-full max-w-md">
                  <SelectValue placeholder="Selecciona un tipo" />
                </SelectTrigger>
                <SelectContent>
                  {overview.projectTypes.map((pt) => (
                    <SelectItem key={pt.id} value={pt.id}>
                      {pt.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Objetivos</CardTitle>
          </CardHeader>
          <CardContent>
            <EditableTextList
              items={overview.objectives}
              placeholder="Describe el objetivo"
              addLabel="Agregar objetivo"
              isBusy={busy}
              onChange={queueTextLineUpdate('objectives')}
              onFlush={(id) => void flushEntity(workspaceSyncKeys.overviewTextLine('objectives', id))}
              onDelete={async (id) => {
                await m.deleteObjective.mutateAsync(id);
              }}
              onAdd={async () => {
                await m.createObjective.mutateAsync('Nuevo objetivo');
              }}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Supuestos</CardTitle>
          </CardHeader>
          <CardContent>
            <EditableTextList
              items={overview.assumptions}
              placeholder="Describe el supuesto"
              addLabel="Agregar supuesto"
              isBusy={busy}
              onChange={queueTextLineUpdate('assumptions')}
              onFlush={(id) => void flushEntity(workspaceSyncKeys.overviewTextLine('assumptions', id))}
              onDelete={async (id) => {
                await m.deleteAssumption.mutateAsync(id);
              }}
              onAdd={async () => {
                await m.createAssumption.mutateAsync('Nuevo supuesto');
              }}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Dependencias</CardTitle>
          </CardHeader>
          <CardContent>
            <EditableTextList
              items={overview.dependencies}
              placeholder="Describe la dependencia"
              addLabel="Agregar dependencia"
              isBusy={busy}
              onChange={queueTextLineUpdate('dependencies')}
              onFlush={(id) => void flushEntity(workspaceSyncKeys.overviewTextLine('dependencies', id))}
              onDelete={async (id) => {
                await m.deleteDependency.mutateAsync(id);
              }}
              onAdd={async () => {
                await m.createDependency.mutateAsync('Nueva dependencia');
              }}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Restricciones</CardTitle>
          </CardHeader>
          <CardContent>
            <EditableTextList
              items={overview.restrictions}
              placeholder="Describe la restricción"
              addLabel="Agregar restricción"
              isBusy={busy}
              onChange={queueTextLineUpdate('restrictions')}
              onFlush={(id) => void flushEntity(workspaceSyncKeys.overviewTextLine('restrictions', id))}
              onDelete={async (id) => {
                await m.deleteRestriction.mutateAsync(id);
              }}
              onAdd={async () => {
                await m.createRestriction.mutateAsync('Nueva restricción');
              }}
            />
          </CardContent>
        </Card>

        <EditableScopeList
          title="Alcance incluido"
          items={overview.scopeIncluded}
          isBusy={busy}
          onChange={queueScopeLineUpdate('scopeIncluded')}
          onFlush={(id) => void flushEntity(workspaceSyncKeys.overviewScopeLine(id))}
          onDelete={async (id) => {
            await m.deleteScopeArea.mutateAsync(id);
          }}
          onAdd={async () => {
            await m.createScopeArea.mutateAsync({
              kind: 'INCLUDED',
              description: 'Nuevo elemento de alcance',
            });
          }}
        />

        <EditableScopeList
          title="Alcance excluido"
          items={overview.scopeExcluded}
          isBusy={busy}
          onChange={queueScopeLineUpdate('scopeExcluded')}
          onFlush={(id) => void flushEntity(workspaceSyncKeys.overviewScopeLine(id))}
          onDelete={async (id) => {
            await m.deleteScopeArea.mutateAsync(id);
          }}
          onAdd={async () => {
            await m.createScopeArea.mutateAsync({
              kind: 'EXCLUDED',
              description: 'Nuevo elemento de alcance',
            });
          }}
        />

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Stakeholders</CardTitle>
          </CardHeader>
          <CardContent>
            <EditableStakeholderList
              items={overview.stakeholders}
              isBusy={busy}
              onChange={queueStakeholderUpdate}
              onFlush={(id) => void flushEntity(workspaceSyncKeys.overviewStakeholder(id))}
              onDelete={async (id) => {
                await m.deleteStakeholder.mutateAsync(id);
              }}
              onAdd={async () => {
                await m.createStakeholder.mutateAsync({
                  name: 'Nuevo stakeholder',
                  description: null,
                });
              }}
            />
          </CardContent>
        </Card>

        <div className="rounded-lg border border-border/70 bg-card/35 p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <h3 className="text-sm font-medium">Base inicial del proyecto</h3>
              <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
                Elimina o regenera los datos derivados sin cambiar la informacion general, roles, archivos importados ni
                respuestas aclaratorias.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="destructive" disabled={busy} aria-label="Eliminar datos generados">
                    {resetGeneratedDataMutation.isPending ? (
                      <Loader2Icon data-icon="inline-start" className="size-4 animate-spin" />
                    ) : (
                      <EraserIcon data-icon="inline-start" className="size-4" />
                    )}
                    Eliminar datos generados
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Eliminar los datos generados</AlertDialogTitle>
                    <AlertDialogDescription>
                      Se borraran glosario, modulos, requerimientos, requerimientos de negocio y sus analisis. La
                      informacion general y los roles se conservaran.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void resetGeneratedData()}>Eliminar</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    aria-label="Volver a ejecutar creacion inicial"
                  >
                    {rerunInitialDataMutation.isPending ? (
                      <Loader2Icon data-icon="inline-start" className="size-4 animate-spin" />
                    ) : (
                      <SparklesIcon data-icon="inline-start" className="size-4" />
                    )}
                    Volver a ejecutar creación inicial
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Volver a ejecutar la creacion inicial</AlertDialogTitle>
                    <AlertDialogDescription>
                      Se eliminara la base generada actual y se creara una nueva usando la informacion general, roles,
                      respuestas aclaratorias y archivos importados del proyecto.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void rerunInitialData()}>Ejecutar</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </div>
      </div>
    </ListSectionLayout>
  );
}
