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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog';
import { Input } from '#/components/ui/input';
import type { ProjectModuleNode } from '../types';

interface SidebarModuleDialogsProps {
  createParentId: string | null | undefined;
  createParent: ProjectModuleNode | null;
  createNameDraft: string;
  onCreateNameDraftChange: (value: string) => void;
  onCreateOpenChange: (open: boolean) => void;
  onCancelCreate: () => void;
  onConfirmCreate: () => void;
  isCreatePending: boolean;
  renameTarget: ProjectModuleNode | null;
  renameDraft: string;
  onRenameDraftChange: (value: string) => void;
  onRenameOpenChange: (open: boolean) => void;
  onCancelRename: () => void;
  onConfirmRename: () => void;
  isRenamePending: boolean;
  deleteTarget: ProjectModuleNode | null;
  onDeleteOpenChange: (open: boolean) => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  isDeletePending: boolean;
}

export function SidebarModuleDialogs({
  createParentId,
  createParent,
  createNameDraft,
  onCreateNameDraftChange,
  onCreateOpenChange,
  onCancelCreate,
  onConfirmCreate,
  isCreatePending,
  renameTarget,
  renameDraft,
  onRenameDraftChange,
  onRenameOpenChange,
  onCancelRename,
  onConfirmRename,
  isRenamePending,
  deleteTarget,
  onDeleteOpenChange,
  onCancelDelete,
  onConfirmDelete,
  isDeletePending,
}: SidebarModuleDialogsProps) {
  return (
    <>
      <Dialog open={createParentId !== undefined} onOpenChange={onCreateOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{createParent ? `Nuevo submódulo para ${createParent.name}` : 'Nuevo módulo'}</DialogTitle>
            <DialogDescription>
              {createParent
                ? 'Este submódulo se agregará dentro del módulo seleccionado.'
                : 'El módulo aparecerá en el nivel principal del árbol.'}
            </DialogDescription>
          </DialogHeader>
          <Input
            value={createNameDraft}
            onChange={(event) => onCreateNameDraftChange(event.target.value)}
            placeholder={createParent ? 'Nombre del submódulo' : 'Nombre del módulo'}
          />
          <DialogFooter>
            <Button variant="outline" onClick={onCancelCreate} disabled={isCreatePending}>
              Cancelar
            </Button>
            <Button disabled={isCreatePending || createNameDraft.trim().length === 0} onClick={onConfirmCreate}>
              Crear
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renameTarget !== null} onOpenChange={onRenameOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Renombrar {renameTarget?.parentId ? 'submódulo' : 'módulo'}</DialogTitle>
            <DialogDescription>El nombre actualizado se reflejará en todas las vistas del workspace.</DialogDescription>
          </DialogHeader>
          <Input
            value={renameDraft}
            onChange={(event) => onRenameDraftChange(event.target.value)}
            placeholder="Ingresa el nuevo nombre"
          />
          <DialogFooter>
            <Button variant="outline" onClick={onCancelRename} disabled={isRenamePending}>
              Cancelar
            </Button>
            <Button
              disabled={
                isRenamePending ||
                !renameTarget ||
                renameDraft.trim().length === 0 ||
                renameDraft.trim() === renameTarget.name
              }
              onClick={onConfirmRename}
            >
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteTarget !== null} onOpenChange={onDeleteOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar {deleteTarget?.parentId ? 'submódulo' : 'módulo'}?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción eliminará también los requerimientos asociados y no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletePending} onClick={onCancelDelete}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeletePending || !deleteTarget}
              onClick={(event) => {
                event.preventDefault();
                onConfirmDelete();
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
