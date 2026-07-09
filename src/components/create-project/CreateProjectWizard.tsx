import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { Card } from '#/components/ui/card';
import { useCreateProjectStore } from './store';
import { StepIndicator } from './StepIndicator';
import { Step1GeneralInfo } from './Step1GeneralInfo';
import { Step2Context } from './Step2Context';
import { Step3UsersRoles } from './Step3UsersRoles';
import { WIZARD_STEPS } from './types';
import { createProjectFn, getProjectCreationCatalogsFn } from '#/server/fn/projects.fn';
import type { CreateProjectInput, ProjectCreationContextInput } from '#/server/schemas/project.schema';

type CreateProjectStoreSnapshot = ReturnType<typeof useCreateProjectStore.getState>;

function trimNonEmptyItems(values: { text: string }[]) {
  return values.map((value) => value.text.trim()).filter(Boolean);
}

function buildProjectContextPayload(snapshot: CreateProjectStoreSnapshot): ProjectCreationContextInput {
  return {
    name: snapshot.name.trim(),
    projectTypeId: snapshot.projectTypeId,
    languageId: snapshot.languageId,
    description: snapshot.description.trim(),
    problemStatement: snapshot.problemStatement.trim(),
    objectives: trimNonEmptyItems(snapshot.objectives),
    scopeIncluded: trimNonEmptyItems(snapshot.scopeIncluded),
    scopeExcluded: trimNonEmptyItems(snapshot.scopeExcluded),
    assumptions: trimNonEmptyItems(snapshot.assumptions),
    dependencies: trimNonEmptyItems(snapshot.dependencies),
    restrictions: trimNonEmptyItems(snapshot.restrictions),
    roles: snapshot.roles
      .map((role) => ({
        name: role.name.trim(),
        objective: role.objective.trim(),
      }))
      .filter((role) => role.name && role.objective),
    stakeholders: snapshot.stakeholders
      .map((stakeholder) => ({
        name: stakeholder.name.trim(),
        description: stakeholder.description.trim(),
      }))
      .filter((stakeholder) => stakeholder.name),
  };
}

async function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Cannot read file.'));
        return;
      }

      const [, base64Content = ''] = reader.result.split(',', 2);

      if (!base64Content) {
        reject(new Error('Cannot get file content.'));
        return;
      }

      resolve(base64Content);
    };

    reader.onerror = () => {
      reject(reader.error ?? new Error('Cannot read selected file.'));
    };

    reader.readAsDataURL(file);
  });
}

async function buildImportFilePayload(file: File) {
  return {
    fileName: file.name,
    contentType: 'application/pdf',
    base64Content: await fileToBase64(file),
  } as const;
}

async function buildCreateProjectPayload(snapshot: CreateProjectStoreSnapshot): Promise<{
  payload: CreateProjectInput;
  warnings: string[];
}> {
  const warnings: string[] = [];
  let importFile: CreateProjectInput['importFile'];

  if (snapshot.importFile) {
    try {
      importFile = await buildImportFilePayload(snapshot.importFile);
    } catch (error) {
      console.error('Cannot serialize PDF for project creation.', error);
      warnings.push('Cannot attach imported PDF. The project will be created without an associated file.');
    }
  }

  return {
    payload: {
      ...buildProjectContextPayload(snapshot),
      clarifyingQuestions: snapshot.clarifyingQuestions,
      clarifyingAnswers: snapshot.clarifyingAnswers,
      importFile,
    },
    warnings,
  };
}

export function CreateProjectWizard() {
  const [ready, setReady] = useState(false);
  const currentStep = useCreateProjectStore((state) => state.currentStep);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const catalogsQuery = useQuery({
    queryKey: ['project-creation-catalogs'],
    queryFn: () => getProjectCreationCatalogsFn(),
  });

  const createProjectMutation = useMutation({
    mutationFn: (payload: CreateProjectInput) => createProjectFn({ data: payload }),
  });

  useEffect(() => {
    useCreateProjectStore.getState().reset();
    setReady(true);
  }, []);

  async function finalizeProjectCreation() {
    const snapshot = useCreateProjectStore.getState();
    const { payload, warnings: localWarnings } = await buildCreateProjectPayload(snapshot);
    const result = await createProjectMutation.mutateAsync(payload);

    await queryClient.invalidateQueries({ queryKey: ['projects'] });

    useCreateProjectStore.getState().reset();
    toast.success(`Proyecto "${result.projectName}" creado`);

    for (const warning of [...localWarnings, ...result.warnings]) {
      toast.warning(warning);
    }

    navigate({
      to: '/projects/$id/edit',
      params: { id: result.projectId },
    });
  }

  if (!ready) return null;

  return (
    <div className="flex min-h-screen flex-col items-center px-4 py-10 sm:py-14">
      <div className="w-full max-w-4xl">
        <div className="mb-6 px-3">
          <StepIndicator currentStep={currentStep} />
        </div>

        <Card className="px-6 py-6 sm:px-8 sm:py-8">
          {currentStep === WIZARD_STEPS.GENERAL && (
            <Step1GeneralInfo
              languages={catalogsQuery.data?.languages ?? []}
              projectTypes={catalogsQuery.data?.projectTypes ?? []}
              isCatalogsLoading={catalogsQuery.isLoading}
              isCatalogsError={catalogsQuery.isError}
              onRetry={() => catalogsQuery.refetch()}
            />
          )}
          {currentStep === WIZARD_STEPS.CONTEXT && <Step2Context />}
          {currentStep === WIZARD_STEPS.USERS_ROLES && (
            <Step3UsersRoles
              isPending={createProjectMutation.isPending}
              onContinue={() => {
                finalizeProjectCreation().catch((error) => {
                  console.error('Cannot complete project creation.', error);
                  toast.error('No se pudo crear el proyecto');
                });
              }}
            />
          )}
        </Card>
      </div>
    </div>
  );
}
