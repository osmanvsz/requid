import { createFileRoute } from '@tanstack/react-router';

import { ProjectWorkspace } from '#/components/project-workspace/ProjectWorkspace';

export const Route = createFileRoute('/_authenticated/projects/$id/edit')({
  component: RouteComponent,
});

function RouteComponent() {
  const { id } = Route.useParams();

  return <ProjectWorkspace projectId={id} />;
}
