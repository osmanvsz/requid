'use client';

import { Progress } from '#/components/ui/progress';

export function ProjectWorkspaceLoadingScreen({
  progress,
  message = 'Cargando proyecto...',
}: {
  progress: number;
  message?: string;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-6">
      <p className="select-none text-2xl font-semibold tracking-tight text-foreground">Requid</p>
      <div className="w-80">
        <Progress value={progress} className="h-[3px]" />
      </div>
      <p className="text-xs text-muted-foreground">{message}</p>
    </div>
  );
}
