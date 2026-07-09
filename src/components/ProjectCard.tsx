import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CreditCardIcon,
  EllipsisVerticalIcon,
  FileTextIcon,
  MonitorIcon,
  PencilIcon,
  TrashIcon,
  ZapIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from '@tanstack/react-router';

import { Button } from '#/components/ui/button';
import { Card, CardContent, CardHeader } from '#/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu';
import { deleteProjectFn, renameProjectFn } from '#/server/fn/projects.fn';

import { DeleteProjectDialog } from './DeleteProjectDialog';
import { RenameProjectDialog } from './RenameProjectDialog';

type ProjectIcon = 'zap' | 'monitor' | 'file' | 'credit-card';

export interface ProjectItem {
  id: string;
  name: string;
  icon: ProjectIcon;
  updatedAt: Date;
}

const projectIconMap: Record<ProjectIcon, React.ElementType> = {
  zap: ZapIcon,
  monitor: MonitorIcon,
  file: FileTextIcon,
  'credit-card': CreditCardIcon,
};

function formatDate(date: Date) {
  return date.toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'numeric',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ProjectCard({ project }: { project: ProjectItem }) {
  const Icon = projectIconMap[project.icon];
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: () => deleteProjectFn({ data: { projectId: project.id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Proyecto eliminado');
      setDeleteOpen(false);
    },
    onError: () => {
      toast.error('No se pudo eliminar el proyecto');
    },
  });

  const renameMutation = useMutation({
    mutationFn: (name: string) => renameProjectFn({ data: { projectId: project.id, name } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Proyecto renombrado');
      setRenameOpen(false);
    },
    onError: (error) => {
      toast.error('No se pudo renombrar el proyecto');
      console.error('renameProjectMutationError', error);
    },
  });

  return (
    <div>
      <Card
        className="group min-w-0 cursor-pointer transition-colors hover:bg-muted/40"
        onClick={() => {
          void navigate({
            to: '/projects/$id/edit',
            params: { id: project.id },
          });
        }}
      >
        <CardHeader className="min-w-0">
          <div className="flex min-w-0 items-start gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-md">
                <Icon className="size-4 text-muted-foreground" />
              </div>
              <span className="min-w-0 flex-1 truncate text-base font-medium leading-snug" title={project.name}>
                {project.name}
              </span>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 data-[state=open]:opacity-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  <EllipsisVerticalIcon className="size-4" />
                  <span className="sr-only">Opciones</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    setRenameOpen(true);
                  }}
                >
                  <PencilIcon data-icon="inline-start" />
                  Renombrar
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteOpen(true);
                  }}
                >
                  <TrashIcon data-icon="inline-start" />
                  Eliminar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <p className="text-xs text-muted-foreground">Modificado el {formatDate(project.updatedAt)}</p>
        </CardContent>
      </Card>

      <RenameProjectDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        projectName={project.name}
        onConfirm={(name) => renameMutation.mutate(name)}
        isPending={renameMutation.isPending}
      />

      <DeleteProjectDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        projectName={project.name}
        onConfirm={() => deleteMutation.mutate()}
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
