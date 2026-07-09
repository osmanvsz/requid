'use client';

import { useState } from 'react';
import { LayoutGridIcon, PlusIcon, SquarePenIcon, Table2Icon } from 'lucide-react';

import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import { ListSectionLayout } from '../ListSectionLayout';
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
import { Input } from '#/components/ui/input';
import { Textarea } from '#/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '#/components/ui/table';
import { TooltipProvider } from '#/components/ui/tooltip';

import type { ProjectWorkspaceCenterProps } from '../ProjectWorkspaceCenter';
import { useCreateBusinessRequirementMutation } from '#/hooks/project-workspace/use-workspace-persistence';
import { useWorkspaceSync, workspaceSyncKeys } from '#/hooks/project-workspace/use-workspace-sync';
import { useWorkspaceViewMode } from '#/hooks/project-workspace/use-workspace-view-mode';
import { InlineEditableText } from '../InlineEditableText';
import { TiptapEditor } from '../TiptapEditor';
import { Separator } from '#/components/ui/separator';
import { RequirementSetQualityDialog } from '../RequirementSetQualityDialog';
import { RequirementActionsDropdown } from '../RequirementActions';
import { RequirementCard } from '../RequirementCard';
import { WorkspaceViewModeToggle } from '../WorkspaceViewModeToggle';
import type { ProjectBusinessRequirementRecord } from '../types';

const businessRequirementViewModes = ['cards', 'table', 'editor'] as const;

type BusinessRequirementViewMode = (typeof businessRequirementViewModes)[number];

const businessRequirementViewModeOptions = [
  { value: 'cards', label: 'Tarjetas', icon: LayoutGridIcon },
  { value: 'table', label: 'Tabla', icon: Table2Icon },
  { value: 'editor', label: 'Editor', icon: SquarePenIcon },
] satisfies Array<{ value: BusinessRequirementViewMode; label: string; icon: typeof LayoutGridIcon }>;

export default function BusinessRequirementsView({
  searchIndex: _searchIndex,
}: {
  searchIndex: ProjectWorkspaceCenterProps['searchIndex'];
}) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const createBusinessRequirementMutation = useCreateBusinessRequirementMutation(workspace.project.id);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [viewMode, setViewMode] = useWorkspaceViewMode('businessRequirements', 'cards', businessRequirementViewModes);

  const items = workspace.businessRequirementOrder.map((id) => workspace.businessRequirementsById[id]).filter(Boolean);

  return (
    <TooltipProvider delayDuration={700}>
      <ListSectionLayout
        title="Requerimientos de negocio"
        description="Contexto de negocio que da origen a los requerimientos funcionales del proyecto."
        emptyTitle="Sin requerimientos de negocio"
        emptyDescription="Agrega el primer requerimiento de negocio para comenzar."
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {items.length} {items.length === 1 ? 'requerimiento' : 'requerimientos'}
          </p>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <div className="mx-2 hidden h-4 w-px bg-border md:block" />
            <RequirementSetQualityDialog scope={{ scopeType: 'BUSINESS_REQUIREMENTS' }} label="" size="icon" />
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="ghost" size="icon">
                  <PlusIcon data-icon="inline-start" />
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Nuevo requerimiento de negocio</DialogTitle>
                  <DialogDescription>
                    La descripción es obligatoria. El estado inicial será
                    <span className="font-medium"> Propuesto</span>.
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
                      placeholder="Describe la necesidad de negocio"
                    />
                  </div>
                </div>

                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                    disabled={createBusinessRequirementMutation.isPending}
                  >
                    Cancelar
                  </Button>
                  <Button
                    onClick={() => {
                      createBusinessRequirementMutation.mutate(
                        {
                          title: titleDraft.trim() || null,
                          description: descriptionDraft,
                        },
                        {
                          onSuccess: () => {
                            setTitleDraft('');
                            setDescriptionDraft('');
                            setDialogOpen(false);
                          },
                        },
                      );
                    }}
                    disabled={createBusinessRequirementMutation.isPending || descriptionDraft.trim().length === 0}
                  >
                    Guardar
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <WorkspaceViewModeToggle
              value={viewMode}
              options={businessRequirementViewModeOptions}
              onValueChange={setViewMode}
            />
          </div>
        </div>
        <Separator className="my-4" />

        {viewMode === 'table' ? (
          <BusinessRequirementTable requirements={items} />
        ) : viewMode === 'editor' ? (
          <BusinessRequirementInlineEditorList requirements={items} />
        ) : (
          items.map((item) => <RequirementCard key={item.id} kind="businessRequirement" requirementId={item.id} />)
        )}
      </ListSectionLayout>
    </TooltipProvider>
  );
}

function BusinessRequirementTable({ requirements }: { requirements: ProjectBusinessRequirementRecord[] }) {
  const selectedBusinessRequirementId = useProjectWorkspaceStore((state) => state.selectedBusinessRequirementId);
  const selectBusinessRequirement = useProjectWorkspaceStore((state) => state.selectBusinessRequirement);

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-32">Código</TableHead>
            <TableHead>Descripción</TableHead>
            <TableHead className="w-12 text-right">Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {requirements.map((requirement) => (
            <TableRow
              key={requirement.id}
              data-state={selectedBusinessRequirementId === requirement.id ? 'selected' : undefined}
              className="cursor-pointer"
              onClick={() => selectBusinessRequirement(requirement.id)}
            >
              <TableCell className="align-top font-medium">{requirement.code}</TableCell>
              <TableCell className="max-w-2xl align-top whitespace-normal">
                <p className="wrap-break-word line-clamp-3 leading-6">{requirement.description}</p>
              </TableCell>
              <TableCell className="text-center">
                <RequirementActionsDropdown kind="businessRequirement" requirementId={requirement.id} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function BusinessRequirementInlineEditorList({ requirements }: { requirements: ProjectBusinessRequirementRecord[] }) {
  const updateBusinessRequirement = useProjectWorkspaceStore((state) => state.updateBusinessRequirement);
  const selectBusinessRequirement = useProjectWorkspaceStore((state) => state.selectBusinessRequirement);
  const { enqueueChange } = useWorkspaceSync();

  function queueBusinessRequirementUpdate(
    requirement: ProjectBusinessRequirementRecord,
    patch: Partial<Pick<ProjectBusinessRequirementRecord, 'title' | 'description'>>,
  ) {
    const nextRequirement = {
      ...requirement,
      ...patch,
    };
    const title = nextRequirement.title?.trim() || null;

    updateBusinessRequirement(requirement.id, {
      title,
      description: nextRequirement.description,
      text: nextRequirement.description,
    });

    if (!nextRequirement.description.trim()) {
      return;
    }

    enqueueChange({
      entityKey: workspaceSyncKeys.businessRequirement(requirement.id),
      scope: 'businessRequirements',
      operation: {
        type: 'businessRequirement.update',
        businessRequirementId: requirement.id,
        baseVersion: requirement.version,
        input: {
          title,
          description: nextRequirement.description,
          priority: requirement.priority,
          risk: requirement.risk,
          categoryId: requirement.categoryId,
          sourceTypeId: requirement.sourceTypeId,
          scopeAreaIds: requirement.scopeAreaIds,
          state: requirement.state,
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
          onClick={() => selectBusinessRequirement(requirement.id)}
        >
          <div className="flex items-center gap-0 pl-2">
            <p className="flex text-sm uppercase tracking-[0.2em] text-muted-foreground min-w-16">{requirement.code}</p>
            <div className="mx-2 h-4 w-px bg-border" />
            <InlineEditableText
              value={requirement.title ?? ''}
              placeholder="Título corto"
              onCommit={(title) => queueBusinessRequirementUpdate(requirement, { title })}
              displayClassName="px-2! py-1! text-base! font-semibold!"
              inputClassName="px-2! py-1! text-base! font-semibold!"
            />
          </div>

          <div className="mt-3 rounded-md px-2 transition-colors hover:bg-accent/30">
            <TiptapEditor
              content={requirement.description}
              placeholder="Describe la necesidad de negocio..."
              onCommit={(description) => queueBusinessRequirementUpdate(requirement, { description })}
            />
          </div>
        </section>
      ))}
    </div>
  );
}
