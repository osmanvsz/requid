'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import { MoreHorizontalIcon, SparklesIcon, Trash2Icon } from 'lucide-react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog';
import { Button } from '#/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '#/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import {
  useDeleteBusinessRequirementMutation,
  useDeleteProjectRequirementMutation,
  useReevaluateBusinessRequirementQualityMutation,
  useReevaluateRequirementQualityMutation,
} from '#/hooks/project-workspace/use-workspace-persistence';
import { cn } from '#/lib/utils';

type RequirementActionKind = 'requirement' | 'businessRequirement';

type RequirementActionState = {
  isReevaluatePending: boolean;
  isDeletePending: boolean;
  onReevaluate: () => void;
  onDelete: () => void;
  deleteDialogTitle: string;
  deleteDialogDescription: string;
  deleteLabel: string;
};

function RequirementDeleteDialog({
  open,
  onOpenChange,
  state,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: RequirementActionState;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{state.deleteDialogTitle}</AlertDialogTitle>
          <AlertDialogDescription>{state.deleteDialogDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={state.isDeletePending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={state.isDeletePending}
            onClick={(event) => {
              event.preventDefault();
              state.onDelete();
              onOpenChange(false);
            }}
          >
            Eliminar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RequirementActionsContextMenu({ children, state }: { children: ReactNode; state: RequirementActionState }) {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
        <ContextMenuContent className="w-56">
          <ContextMenuItem onClick={state.onReevaluate} disabled={state.isReevaluatePending}>
            <SparklesIcon data-icon="inline-start" />
            Reevaluar calidad
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            variant="destructive"
            onClick={() => setDeleteDialogOpen(true)}
            disabled={state.isDeletePending}
          >
            <Trash2Icon data-icon="inline-start" />
            {state.deleteLabel}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      <RequirementDeleteDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} state={state} />
    </>
  );
}

function RequirementActionsDropdownBase({ state, className }: { state: RequirementActionState; className?: string }) {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn('size-8', className)}
            onClick={(event) => event.stopPropagation()}
          >
            <MoreHorizontalIcon />
            <span className="sr-only">Acciones</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56" onClick={(event) => event.stopPropagation()}>
          <DropdownMenuItem onClick={state.onReevaluate} disabled={state.isReevaluatePending}>
            <SparklesIcon data-icon="inline-start" />
            Reevaluar calidad
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={state.isDeletePending}
            onSelect={(event) => {
              event.preventDefault();
              setDeleteDialogOpen(true);
            }}
          >
            <Trash2Icon data-icon="inline-start" />
            {state.deleteLabel}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <RequirementDeleteDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} state={state} />
    </>
  );
}

function useProjectRequirementActionState(requirementId: string): RequirementActionState {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const deleteRequirementMutation = useDeleteProjectRequirementMutation(workspace.project.id);
  const reevaluateRequirementMutation = useReevaluateRequirementQualityMutation(workspace.project.id);

  return {
    isReevaluatePending: reevaluateRequirementMutation.isPending,
    isDeletePending: deleteRequirementMutation.isPending,
    onReevaluate: () => reevaluateRequirementMutation.mutate(requirementId),
    onDelete: () => deleteRequirementMutation.mutate(requirementId),
    deleteDialogTitle: '¿Eliminar requerimiento?',
    deleteDialogDescription: 'Esta acción no se puede deshacer y puede afectar relaciones con otros requerimientos.',
    deleteLabel: 'Eliminar requerimiento',
  };
}

function useBusinessRequirementActionState(requirementId: string): RequirementActionState {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const deleteBusinessRequirementMutation = useDeleteBusinessRequirementMutation(workspace.project.id);
  const reevaluateBusinessRequirementMutation = useReevaluateBusinessRequirementQualityMutation(workspace.project.id);
  const requirement = workspace.businessRequirementsById[requirementId];
  const derivedCount = requirement.derivedRequirementSummaries.length;
  const deleteDialogDescription =
    derivedCount > 0
      ? `Este requerimiento de negocio tiene ${derivedCount} requerimiento${derivedCount === 1 ? '' : 's'} derivado${derivedCount === 1 ? '' : 's'}. Al eliminarlo se quitara esa trazabilidad.`
      : 'Esta accion eliminara el requerimiento de negocio del proyecto.';

  return {
    isReevaluatePending: reevaluateBusinessRequirementMutation.isPending,
    isDeletePending: deleteBusinessRequirementMutation.isPending,
    onReevaluate: () => reevaluateBusinessRequirementMutation.mutate(requirementId),
    onDelete: () => deleteBusinessRequirementMutation.mutate(requirementId),
    deleteDialogTitle: '¿Eliminar requerimiento de negocio?',
    deleteDialogDescription,
    deleteLabel: 'Eliminar requerimiento',
  };
}

export function ProjectRequirementActionsContextMenu({
  requirementId,
  children,
}: {
  requirementId: string;
  children: ReactNode;
}) {
  const state = useProjectRequirementActionState(requirementId);

  return <RequirementActionsContextMenu state={state}>{children}</RequirementActionsContextMenu>;
}

export function BusinessRequirementActionsContextMenu({
  requirementId,
  children,
}: {
  requirementId: string;
  children: ReactNode;
}) {
  const state = useBusinessRequirementActionState(requirementId);

  return <RequirementActionsContextMenu state={state}>{children}</RequirementActionsContextMenu>;
}

export function RequirementActionsDropdown({
  kind = 'requirement',
  requirementId,
  className,
}: {
  kind?: RequirementActionKind;
  requirementId: string;
  className?: string;
}) {
  if (kind === 'businessRequirement') {
    return <BusinessRequirementActionsDropdown requirementId={requirementId} className={className} />;
  }

  return <ProjectRequirementActionsDropdown requirementId={requirementId} className={className} />;
}

function ProjectRequirementActionsDropdown({
  requirementId,
  className,
}: {
  requirementId: string;
  className?: string;
}) {
  const state = useProjectRequirementActionState(requirementId);

  return <RequirementActionsDropdownBase state={state} className={className} />;
}

function BusinessRequirementActionsDropdown({
  requirementId,
  className,
}: {
  requirementId: string;
  className?: string;
}) {
  const state = useBusinessRequirementActionState(requirementId);

  return <RequirementActionsDropdownBase state={state} className={className} />;
}
