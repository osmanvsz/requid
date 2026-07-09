import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Loader2Icon, PlusIcon, SearchIcon } from 'lucide-react';

import { Button } from '#/components/ui/button';
import { Input } from '#/components/ui/input';
import ProjectCard from '#/components/ProjectCard';
import type { ProjectItem } from '#/components/ProjectCard';
import { getProjectsFn } from '#/server/fn/projects.fn';

export const Route = createFileRoute('/_authenticated/')({ component: Projects });

function Projects() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const projectsQuery = useQuery({
    queryKey: ['projects', { limit: 50 }],
    queryFn: () => getProjectsFn({ data: { limit: 50 } }),
  });

  const projects = useMemo<ProjectItem[]>(
    () =>
      (projectsQuery.data ?? []).map((project) => ({
        id: project.id,
        name: project.name,
        icon: 'file',
        updatedAt: new Date(project.updatedAt),
      })),
    [projectsQuery.data],
  );

  const filtered = projects.filter((project) => project.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10 sm:py-12">
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">Proyectos</h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar proyectos"
              className="pl-9"
            />
          </div>
          <Button onClick={() => navigate({ to: '/projects/new' })}>
            <PlusIcon data-icon="inline-start" />
            Nuevo Proyecto
          </Button>
        </div>

        {projectsQuery.isLoading ? (
          <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
            <Loader2Icon className="mr-2 size-4 animate-spin" />
            Cargando proyectos...
          </div>
        ) : projectsQuery.isError ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <p className="text-sm font-medium">No se pudieron cargar los proyectos</p>
            <p className="text-xs text-muted-foreground">Intenta recargar la página en unos momentos.</p>
          </div>
        ) : filtered.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <p className="text-sm font-medium">Aún no tienes proyectos</p>
            <p className="text-xs text-muted-foreground">Crea tu primer proyecto para verlo aquí.</p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <SearchIcon className="mb-3 size-8 text-muted-foreground/50" />
            <p className="text-sm font-medium">Sin resultados</p>
            <p className="text-xs text-muted-foreground">No se encontraron proyectos para "{search}"</p>
          </div>
        )}
      </div>
    </main>
  );
}
