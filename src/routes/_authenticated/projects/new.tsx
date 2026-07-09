import { createFileRoute } from '@tanstack/react-router';
import { CreateProjectWizard } from '#/components/create-project/CreateProjectWizard';

export const Route = createFileRoute('/_authenticated/projects/new')({
  component: CreateProjectWizard,
});
