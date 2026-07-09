'use client';

import { AlertCircleIcon, CheckCircle2Icon, CloudOffIcon, Loader2Icon } from 'lucide-react';

import { Button } from '#/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '#/components/ui/popover';
import { useWorkspaceSync } from '#/hooks/project-workspace/use-workspace-sync';

function getStatusLabel(status: ReturnType<typeof useWorkspaceSync>['summary']['status'], online: boolean) {
  if (!online) {
    return 'Sin conexion';
  }

  switch (status) {
    case 'dirty':
      return 'Cambios pendientes';
    case 'saving':
      return 'Guardando cambios';
    case 'saved':
      return 'Cambios guardados';
    case 'error':
      return 'Error al guardar';
    case 'conflict':
      return 'Conflicto de guardado';
    case 'idle':
      return 'Sin cambios pendientes';
  }
}

function getStatusDescription(status: ReturnType<typeof useWorkspaceSync>['summary']['status'], online: boolean) {
  if (!online) {
    return 'Los cambios se guardaranán automáticamente cuando vuelva la conexión.';
  }

  switch (status) {
    case 'dirty':
      return 'Hay cambios en cola. Se guardarnán automáticamente en unos segundos.';
    case 'saving':
      return 'El sistema esta enviando los cambios al servidor.';
    case 'saved':
      return 'Todos los cambios pendientes ya fueron guardados.';
    case 'error':
      return 'Uno o mas cambios no se pudieron guardar. Revisa el estado antes de cerrar.';
    case 'conflict':
      return 'Hay cambios remotos que entran en conflicto con la versión local.';
    case 'idle':
      return 'No hay actividad de guardado en este momento.';
  }
}

function formatLastSavedAt(value: number | null) {
  if (!value) {
    return 'Todavía no se ha guardado en esta sesión';
  }

  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value));
}

export function WorkspaceSyncIndicator() {
  const { summary } = useWorkspaceSync();

  if (summary.status === 'idle') {
    return null;
  }

  const iconClassName = 'size-3.5';
  const statusLabel = getStatusLabel(summary.status, summary.online);
  const statusDescription = getStatusDescription(summary.status, summary.online);

  return (
    <div className="flex items-center gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <Button
            size="icon-sm"
            variant={summary.status === 'error' || summary.status === 'conflict' ? 'destructive' : 'ghost'}
            aria-label={`Estado de guardado: ${statusLabel}`}
          >
            {summary.status === 'saving' ? (
              <Loader2Icon className={`${iconClassName} animate-spin`} />
            ) : summary.status === 'error' || summary.status === 'conflict' ? (
              <AlertCircleIcon className={iconClassName} />
            ) : summary.status === 'dirty' && !summary.online ? (
              <CloudOffIcon className={iconClassName} />
            ) : (
              <CheckCircle2Icon className={iconClassName} />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72">
          <PopoverHeader>
            <PopoverTitle>{statusLabel}</PopoverTitle>
            <PopoverDescription>{statusDescription}</PopoverDescription>
          </PopoverHeader>

          <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Pendientes</dt>
            <dd className="font-medium tabular-nums">{summary.pendingCount}</dd>
            <dt className="text-muted-foreground">Guardando</dt>
            <dd className="font-medium tabular-nums">{summary.savingCount}</dd>
            <dt className="text-muted-foreground">Errores</dt>
            <dd className="font-medium tabular-nums">{summary.errorCount}</dd>
            <dt className="text-muted-foreground">Conflictos</dt>
            <dd className="font-medium tabular-nums">{summary.conflictCount}</dd>
            <dt className="text-muted-foreground">Último guardado</dt>
            <dd className="text-right font-medium">{formatLastSavedAt(summary.lastSavedAt)}</dd>
          </dl>
        </PopoverContent>
      </Popover>
    </div>
  );
}
