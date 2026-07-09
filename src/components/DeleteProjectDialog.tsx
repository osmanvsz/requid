import { useEffect, useId, useState } from 'react';
import { TrashIcon } from 'lucide-react';

import { Field, FieldDescription, FieldGroup, FieldLabel } from '#/components/ui/field';
import { Input } from '#/components/ui/input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog';

interface DeleteProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
  onConfirm: () => void;
  isPending?: boolean;
}

export function DeleteProjectDialog({
  open,
  onOpenChange,
  projectName,
  onConfirm,
  isPending = false,
}: DeleteProjectDialogProps) {
  const confirmationInputId = useId();
  const [confirmationText, setConfirmationText] = useState('');
  const normalizedProjectName = projectName.trim();
  const normalizedConfirmationText = confirmationText.trim();
  const confirmationMatches = normalizedConfirmationText === normalizedProjectName;

  useEffect(() => {
    if (!open) setConfirmationText('');
  }, [open]);

  function handleOpenChange(nextOpen: boolean) {
    if (isPending) return;
    onOpenChange(nextOpen);
  }

  function handleConfirm(event: React.MouseEvent<HTMLButtonElement>) {
    if (!confirmationMatches) {
      event.preventDefault();
      return;
    }

    onConfirm();
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/15">
            <TrashIcon className="text-destructive" />
          </AlertDialogMedia>
          <AlertDialogTitle>¿Eliminar proyecto?</AlertDialogTitle>
          <AlertDialogDescription>
            Se eliminará permanentemente <span className="font-medium text-foreground">{projectName}</span> y todo su
            contenido. Esta acción no se puede deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <FieldGroup className="gap-4">
          <Field>
            <FieldLabel htmlFor={confirmationInputId}>Escribe el nombre del proyecto para confirmar</FieldLabel>
            <Input
              id={confirmationInputId}
              value={confirmationText}
              onChange={(event) => setConfirmationText(event.target.value)}
              placeholder={projectName}
              disabled={isPending}
              autoComplete="off"
            />
            <FieldDescription>
              Para continuar, escribe <span className="font-medium text-foreground">{projectName}</span>.
            </FieldDescription>
          </Field>
        </FieldGroup>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={handleConfirm} disabled={isPending || !confirmationMatches}>
            {isPending ? 'Eliminando...' : 'Eliminar'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
