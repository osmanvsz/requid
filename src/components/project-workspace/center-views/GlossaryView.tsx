'use client';

import { useState } from 'react';
import { MoreHorizontalIcon, PlusIcon, SquarePenIcon, Table2Icon, TrashIcon } from 'lucide-react';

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
import { Button } from '#/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '#/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu';
import { Input } from '#/components/ui/input';
import { Separator } from '#/components/ui/separator';
import { Skeleton } from '#/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '#/components/ui/table';
import { Textarea } from '#/components/ui/textarea';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import {
  useCreateGlossaryTermMutation,
  useDeleteGlossaryTermMutation,
  useProjectGlossaryQuery,
} from '#/hooks/project-workspace/use-workspace-persistence';
import { useWorkspaceSync, workspaceSyncKeys } from '#/hooks/project-workspace/use-workspace-sync';
import { useWorkspaceViewMode } from '#/hooks/project-workspace/use-workspace-view-mode';
import { cn } from '#/lib/utils';
import { InlineEditableText } from '../InlineEditableText';
import { ListSectionLayout } from '../ListSectionLayout';
import type { ProjectWorkspaceCenterProps } from '../ProjectWorkspaceCenter';
import { TiptapEditor } from '../TiptapEditor';
import { WorkspaceViewModeToggle } from '../WorkspaceViewModeToggle';
import type { ProjectGlossaryTermRecord } from '../types';

const glossaryViewModes = ['editor', 'table'] as const;

type GlossaryViewMode = (typeof glossaryViewModes)[number];

const glossaryViewModeOptions = [
  { value: 'editor', label: 'Editor', icon: SquarePenIcon },
  { value: 'table', label: 'Tabla', icon: Table2Icon },
] satisfies Array<{ value: GlossaryViewMode; label: string; icon: typeof SquarePenIcon }>;

export default function GlossaryView({
  searchIndex: _searchIndex,
}: {
  searchIndex: ProjectWorkspaceCenterProps['searchIndex'];
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [newTerm, setNewTerm] = useState('');
  const [newDefinition, setNewDefinition] = useState('');
  const [viewMode, setViewMode] = useWorkspaceViewMode('glossary', 'editor', glossaryViewModes);
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const selectGlossaryTerm = useProjectWorkspaceStore((state) => state.selectGlossaryTerm);
  const updateGlossaryTerm = useProjectWorkspaceStore((state) => state.updateGlossaryTerm);
  const { enqueueChange } = useWorkspaceSync();
  const projectId = workspace.project.id;
  const glossaryQuery = useProjectGlossaryQuery(projectId);
  const createGlossaryTerm = useCreateGlossaryTermMutation(projectId);
  const deleteGlossaryTerm = useDeleteGlossaryTermMutation(projectId);

  const items = workspace.glossaryOrder.map((id) => workspace.glossaryTermsById[id]).filter(Boolean);

  async function handleCreateGlossaryTerm() {
    await createGlossaryTerm.mutateAsync({
      term: newTerm,
      definition: newDefinition,
    });
    setNewTerm('');
    setNewDefinition('');
    setCreateOpen(false);
  }

  function queueGlossaryUpdate(item: ProjectGlossaryTermRecord, input: { term: string; definition: string }) {
    updateGlossaryTerm(item.id, input);

    if (!input.term.trim() || !input.definition.trim()) {
      return;
    }

    enqueueChange({
      entityKey: workspaceSyncKeys.glossaryTerm(item.id),
      scope: 'glossary',
      debounceMs: 0,
      operation: {
        type: 'glossaryTerm.update',
        glossaryTermId: item.id,
        input,
      },
    });
  }

  return (
    <ListSectionLayout
      title="Glosario"
      description="Definiciones compartidas para mantener consistencia semantica entre negocio, diseno y desarrollo."
      emptyTitle="Sin terminos para mostrar"
      emptyDescription="Agrega el primer termino del glosario para documentar el lenguaje clave del proyecto."
      listClassName="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {items.length} {items.length === 1 ? 'término' : 'términos'}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost">
                <PlusIcon data-icon="inline-start" />
                Nuevo termino
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Agregar termino</DialogTitle>
                <DialogDescription>
                  Define un concepto que deba mantenerse consistente en todo el proyecto.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-2">
                <Input placeholder="Termino" value={newTerm} onChange={(event) => setNewTerm(event.target.value)} />
                <Textarea
                  rows={5}
                  placeholder="Definicion"
                  value={newDefinition}
                  onChange={(event) => setNewDefinition(event.target.value)}
                />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={createGlossaryTerm.isPending}>
                  Cancelar
                </Button>
                <Button
                  onClick={() => {
                    handleCreateGlossaryTerm().catch(() => undefined);
                  }}
                  disabled={createGlossaryTerm.isPending}
                >
                  Crear termino
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <div className="mx-2 hidden h-4 w-px bg-border md:block" />
          <WorkspaceViewModeToggle value={viewMode} options={glossaryViewModeOptions} onValueChange={setViewMode} />
        </div>
      </div>
      <Separator className="my-4" />

      {glossaryQuery.isLoading && workspace.glossaryOrder.length === 0 ? (
        Array.from({ length: 3 }).map((_, index) => (
          <div key={`glossary-skeleton-${index}`} className="space-y-3 rounded-xl border p-4">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-20 w-full" />
          </div>
        ))
      ) : viewMode === 'table' ? (
        <GlossaryTable
          items={items}
          onSelect={selectGlossaryTerm}
          onDelete={(itemId) => deleteGlossaryTerm.mutate(itemId)}
        />
      ) : (
        items.map((item, index) => (
          <div key={item.id} onClick={() => selectGlossaryTerm(item.id)}>
            <div className="mb-3 flex items-start justify-between gap-3">
              <InlineEditableText
                value={item.term}
                onCommit={(value) =>
                  queueGlossaryUpdate(item, {
                    term: value,
                    definition: item.definition,
                  })
                }
                displayClassName="px-3! py-1! text-base! font-semibold! text-foreground!"
                inputClassName="px-3! py-1! text-base! font-semibold! text-foreground!"
              />

              <GlossaryActionsMenu item={item} onDelete={() => deleteGlossaryTerm.mutate(item.id)} />
            </div>

            <div className={cn('group rounded-lg px-3 transition-colors', 'hover:bg-accent/30')}>
              <TiptapEditor
                content={item.definition}
                onCommit={(markdown) =>
                  queueGlossaryUpdate(item, {
                    term: item.term,
                    definition: markdown,
                  })
                }
              />
            </div>

            {index < items.length - 1 ? <Separator className="my-4" /> : null}
          </div>
        ))
      )}
    </ListSectionLayout>
  );
}

function GlossaryTable({
  items,
  onSelect,
  onDelete,
}: {
  items: ProjectGlossaryTermRecord[];
  onSelect: (itemId: string) => void;
  onDelete: (itemId: string) => void;
}) {
  const selectedGlossaryTermId = useProjectWorkspaceStore((state) => state.selectedGlossaryTermId);

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-56">Término</TableHead>
            <TableHead>Definición</TableHead>
            <TableHead className="w-12 text-right">Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow
              key={item.id}
              data-state={selectedGlossaryTermId === item.id ? 'selected' : undefined}
              className="cursor-pointer"
              onClick={() => onSelect(item.id)}
            >
              <TableCell className="max-w-56 align-top font-medium whitespace-normal wrap-break-word">
                {item.term}
              </TableCell>
              <TableCell className="max-w-2xl align-top text-muted-foreground whitespace-normal">
                <p className="wrap-break-word line-clamp-3 leading-6">{item.definition}</p>
              </TableCell>
              <TableCell className="text-right align-top">
                <GlossaryActionsMenu item={item} onDelete={() => onDelete(item.id)} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function GlossaryActionsMenu({ item, onDelete }: { item: ProjectGlossaryTermRecord; onDelete: () => void }) {
  return (
    <AlertDialog>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8" onClick={(event) => event.stopPropagation()}>
            <MoreHorizontalIcon />
            <span className="sr-only">Acciones</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
          <AlertDialogTrigger asChild>
            <DropdownMenuItem variant="destructive" onSelect={(event) => event.preventDefault()}>
              <TrashIcon className="size-4" />
              Eliminar
            </DropdownMenuItem>
          </AlertDialogTrigger>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Eliminar termino</AlertDialogTitle>
          <AlertDialogDescription>Esta acción quitará "{item.term}" del glosario del proyecto.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onDelete}>Eliminar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
