'use client';

import { useEffect, useRef, useState } from 'react';
import type { ProjectScopeKind } from '#/generated/prisma/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import {
  askBusinessRequirementsAssistantFn,
  answerProjectAssistantClarificationFn,
  applyRequirementCorrectionFn,
  applyAssistantProposalChangesFn,
  clearProjectAssistantThreadFn,
  createBusinessRequirementFn,
  createGlossaryTermFn,
  createProjectModuleFn,
  createProjectRequirementFn,
  createProjectAssumptionItemFn,
  createProjectDependencyItemFn,
  createProjectObjectiveItemFn,
  createProjectOverviewStakeholderFn,
  createProjectRestrictionItemFn,
  createProjectRoleFn,
  createProjectScopeAreaItemFn,
  createRequirementAcceptanceCriterionFn,
  createRequirementRelationFn,
  getProjectModulesWorkspaceFn,
  deleteBusinessRequirementFn,
  deleteGlossaryTermFn,
  deleteProjectAssumptionItemFn,
  deleteProjectDependencyItemFn,
  deleteProjectModuleFn,
  deleteProjectObjectiveItemFn,
  deleteProjectOverviewStakeholderFn,
  deleteProjectRequirementFn,
  deleteRequirementAcceptanceCriterionFn,
  deleteRequirementRelationFn,
  deleteProjectRestrictionItemFn,
  deleteProjectRoleFn,
  deleteProjectScopeAreaItemFn,
  dismissRequirementAiSuggestionFn,
  reevaluateBusinessRequirementQualityFn,
  reevaluateRequirementQualityFn,
  reevaluateProjectRequirementSetQualityFn,
  dismissProjectAssistantClarificationFn,
  rejectAssistantProposalChangesFn,
  rerunProjectInitialDataFn,
  resetProjectGeneratedWorkspaceDataFn,
  retryProjectAssistantMessageFn,
  sendProjectAssistantMessageFn,
  suggestRequirementCorrectionFn,
  undoAssistantProposalChangesFn,
  updateBusinessRequirementFn,
  updateGlossaryTermFn,
  updateProjectAssumptionItemFn,
  updateProjectDependencyItemFn,
  updateProjectModuleFn,
  updateProjectRequirementFn,
  updateProjectObjectiveItemFn,
  updateProjectOverviewBasicsFn,
  updateProjectOverviewStakeholderFn,
  updateProjectRestrictionItemFn,
  updateProjectRoleFn,
  updateProjectScopeAreaItemFn,
  updateRequirementAcceptanceCriterionFn,
} from '#/server/fn/projects.fn';
import { defaultRequirementDraft } from '#/lib/requirements';
import { readJsonSseEvents } from '#/lib/sse';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import {
  assistantQueryKey,
  businessRequirementCatalogsQueryKey,
  businessRequirementsWorkspaceQueryKey,
  getErrorMessage,
  glossaryQueryKey,
  initialDataWorkspaceQueryKeys,
  mapBusinessRequirement,
  mapGlossaryTerm,
  mapModulesWorkspace,
  mapRequirement,
  mapRequirementSetQualityAnalysis,
  mapRequirementSetQualityAnalyses,
  mapRole,
  modulesWorkspaceQueryKey,
  overviewQueryKey,
  projectInitialDataStatusQueryKey,
  roleQueryKey,
} from './use-workspace-queries';
import type { AssistantState } from '#/components/project-workspace/right-panel/assistant/types';
import type { AssistantClarificationAnswer, AssistantContext } from '#/server/schemas/assistant.schema';
import type {
  ProjectBusinessRequirementRecord,
  ProjectRequirementRecord,
  RequirementRelationType,
} from '#/components/project-workspace/types';

const generatedTitlePlaceholder = 'Generando titulo...';

type PostCreateStreamTarget = 'requirement' | 'businessRequirement';

type PostCreateStreamEventData = {
  target?: PostCreateStreamTarget;
  id?: string;
  delta?: string;
  title?: string;
  requirement?: Parameters<typeof mapRequirement>[0];
  businessRequirement?: Parameters<typeof mapBusinessRequirement>[0];
  warnings?: string[];
  message?: string;
};

function hasManualTitle(title: string | null | undefined) {
  return Boolean(title?.trim());
}

async function parseErrorResponse(response: Response, fallback: string) {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? fallback;
  } catch {
    return fallback;
  }
}

async function startRequirementPostCreateStream(input: {
  projectId: string;
  target: PostCreateStreamTarget;
  requirementId?: string;
  businessRequirementId?: string;
  generateTitle: boolean;
  analyzeQuality?: boolean;
  suggestStructure: boolean;
  onTitleDelta: (title: string) => void;
  onRequirement: (requirement: ProjectRequirementRecord) => void;
  onBusinessRequirement: (businessRequirement: ProjectBusinessRequirementRecord) => void;
  onWarnings: (warnings: string[]) => void;
}) {
  const response = await fetch(
    `/api/v1/projects/${encodeURIComponent(input.projectId)}/requirements/post-create-stream`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        target: input.target,
        requirementId: input.requirementId ?? null,
        businessRequirementId: input.businessRequirementId ?? null,
        generateTitle: input.generateTitle,
        analyzeQuality: input.analyzeQuality ?? true,
        suggestStructure: input.suggestStructure,
      }),
    },
  );

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response, 'No se pudo iniciar el proceso de IA.'));
  }

  for await (const streamEvent of readJsonSseEvents(response)) {
    const data = streamEvent.data as PostCreateStreamEventData;

    if (streamEvent.event === 'error') {
      throw new Error(data.message ?? 'No se pudo completar el proceso de IA.');
    }

    if (streamEvent.event === 'title-delta' && typeof data.title === 'string') {
      input.onTitleDelta(data.title || generatedTitlePlaceholder);
      continue;
    }

    if (streamEvent.event === 'title-done') {
      if (data.requirement) {
        input.onRequirement(mapRequirement(data.requirement));
      }

      if (data.businessRequirement) {
        input.onBusinessRequirement(mapBusinessRequirement(data.businessRequirement));
      }

      continue;
    }

    if (streamEvent.event === 'quality-done') {
      if (data.requirement) {
        input.onRequirement(mapRequirement(data.requirement));
      }

      if (data.businessRequirement) {
        input.onBusinessRequirement(mapBusinessRequirement(data.businessRequirement));
      }

      input.onWarnings(data.warnings ?? []);
      continue;
    }

    if (streamEvent.event === 'quality-failed') {
      toast.warning(data.message ?? 'No se pudo completar el analisis de calidad.');
    }

    if (streamEvent.event === 'suggestions-done') {
      if (data.requirement) {
        input.onRequirement(mapRequirement(data.requirement));
      }

      continue;
    }
  }
}

function startRequirementQualityStream(input: {
  projectId: string;
  requirementId: string;
  upsertRequirement: (requirement: ProjectRequirementRecord) => void;
  upsertBusinessRequirement: (businessRequirement: ProjectBusinessRequirementRecord) => void;
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  void startRequirementPostCreateStream({
    projectId: input.projectId,
    target: 'requirement',
    requirementId: input.requirementId,
    generateTitle: false,
    analyzeQuality: true,
    suggestStructure: false,
    onTitleDelta: () => undefined,
    onRequirement: input.upsertRequirement,
    onBusinessRequirement: input.upsertBusinessRequirement,
    onWarnings: notifyWarnings,
  })
    .then(() => {
      void input.queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(input.projectId) });
    })
    .catch((error: unknown) => {
      toast.warning(getErrorMessage(error, 'No se pudo completar la reevaluacion de calidad.'));
    });
}

function startBusinessRequirementQualityStream(input: {
  projectId: string;
  businessRequirementId: string;
  upsertRequirement: (requirement: ProjectRequirementRecord) => void;
  upsertBusinessRequirement: (businessRequirement: ProjectBusinessRequirementRecord) => void;
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  void startRequirementPostCreateStream({
    projectId: input.projectId,
    target: 'businessRequirement',
    businessRequirementId: input.businessRequirementId,
    generateTitle: false,
    analyzeQuality: true,
    suggestStructure: false,
    onTitleDelta: () => undefined,
    onRequirement: input.upsertRequirement,
    onBusinessRequirement: input.upsertBusinessRequirement,
    onWarnings: notifyWarnings,
  })
    .then(() => {
      void input.queryClient.invalidateQueries({ queryKey: businessRequirementsWorkspaceQueryKey(input.projectId) });
    })
    .catch((error: unknown) => {
      toast.warning(getErrorMessage(error, 'No se pudo completar la reevaluacion de calidad.'));
    });
}

export function useCreateGlossaryTermMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertGlossaryTerm = useProjectWorkspaceStore((state) => state.upsertGlossaryTerm);

  return useMutation({
    mutationFn: (input: { term: string; definition: string }) =>
      createGlossaryTermFn({
        data: {
          projectId,
          term: input.term,
          definition: input.definition,
        },
      }),
    onSuccess: (record) => {
      upsertGlossaryTerm(mapGlossaryTerm(record));
      toast.success('Término agregado al glosario');
      queryClient.invalidateQueries({ queryKey: glossaryQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo crear el término'));
    },
  });
}

export function useUpdateGlossaryTermMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertGlossaryTerm = useProjectWorkspaceStore((state) => state.upsertGlossaryTerm);

  return useMutation({
    mutationFn: (input: { glossaryTermId: string; term: string; definition: string }) =>
      updateGlossaryTermFn({
        data: {
          projectId,
          glossaryTermId: input.glossaryTermId,
          term: input.term,
          definition: input.definition,
        },
      }),
    onSuccess: (record) => {
      upsertGlossaryTerm(mapGlossaryTerm(record));
      queryClient.invalidateQueries({ queryKey: glossaryQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo guardar el término'));
    },
  });
}

export function useDeleteGlossaryTermMutation(projectId: string) {
  const queryClient = useQueryClient();
  const removeGlossaryTerm = useProjectWorkspaceStore((state) => state.removeGlossaryTerm);

  return useMutation({
    mutationFn: (glossaryTermId: string) =>
      deleteGlossaryTermFn({
        data: {
          projectId,
          glossaryTermId,
        },
      }),
    onSuccess: (_result, glossaryTermId) => {
      removeGlossaryTerm(glossaryTermId);
      toast.success('Término eliminado');
      queryClient.invalidateQueries({ queryKey: glossaryQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el término'));
    },
  });
}

export function useCreateProjectRoleMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRole = useProjectWorkspaceStore((state) => state.upsertRole);

  return useMutation({
    mutationFn: (input: { name: string; objective: string }) =>
      createProjectRoleFn({
        data: {
          projectId,
          name: input.name,
          objective: input.objective,
        },
      }),
    onSuccess: (record) => {
      upsertRole(mapRole(record));
      toast.success('Rol agregado al proyecto');
      queryClient.invalidateQueries({ queryKey: roleQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo crear el rol'));
    },
  });
}

export function useUpdateProjectRoleMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRole = useProjectWorkspaceStore((state) => state.upsertRole);

  return useMutation({
    mutationFn: (input: { roleId: string; name: string; objective: string }) =>
      updateProjectRoleFn({
        data: {
          projectId,
          roleId: input.roleId,
          name: input.name,
          objective: input.objective,
        },
      }),
    onSuccess: (record) => {
      upsertRole(mapRole(record));
      queryClient.invalidateQueries({ queryKey: roleQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo guardar el rol'));
    },
  });
}

export function useDeleteProjectRoleMutation(projectId: string) {
  const queryClient = useQueryClient();
  const removeRole = useProjectWorkspaceStore((state) => state.removeRole);

  return useMutation({
    mutationFn: (roleId: string) =>
      deleteProjectRoleFn({
        data: {
          projectId,
          roleId,
        },
      }),
    onSuccess: (_result, roleId) => {
      removeRole(roleId);
      toast.success('Rol eliminado');
      queryClient.invalidateQueries({ queryKey: roleQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el rol'));
    },
  });
}

export function useCreateProjectModuleMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertModule = useProjectWorkspaceStore((state) => state.upsertModule);

  return useMutation({
    mutationFn: (input: { name: string; description?: string; parentId?: string | null }) =>
      createProjectModuleFn({
        data: {
          projectId,
          name: input.name,
          description: input.description ?? '',
          parentId: input.parentId ?? null,
        },
      }),
    onSuccess: (record) => {
      upsertModule({
        id: record.id,
        name: record.name,
        description: record.description ?? '',
        parentId: record.parentId,
        sortOrder: record.sortOrder,
        childIds: [],
        requirementIds: [],
        requirementCount: 0,
      });
      toast.success(record.parentId ? 'Submódulo creado' : 'Módulo creado');
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo crear el módulo'));
    },
  });
}

export function useUpdateProjectModuleMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertModule = useProjectWorkspaceStore((state) => state.upsertModule);

  return useMutation({
    mutationFn: (input: { moduleId: string; name: string; description?: string }) =>
      updateProjectModuleFn({
        data: {
          projectId,
          moduleId: input.moduleId,
          name: input.name,
          description: input.description ?? '',
        },
      }),
    onSuccess: (record) => {
      upsertModule({
        id: record.id,
        name: record.name,
        description: record.description ?? '',
        parentId: record.parentId,
        sortOrder: record.sortOrder,
        childIds: [],
        requirementIds: [],
        requirementCount: 0,
      });
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo actualizar el módulo'));
    },
  });
}

export function useDeleteProjectModuleMutation(projectId: string) {
  const queryClient = useQueryClient();
  const removeModule = useProjectWorkspaceStore((state) => state.removeModule);

  return useMutation({
    mutationFn: (moduleId: string) =>
      deleteProjectModuleFn({
        data: {
          projectId,
          moduleId,
        },
      }),
    onSuccess: (result, moduleId) => {
      removeModule(moduleId);
      toast.success(`Módulo eliminado. Se removieron ${result.deletedRequirementCount} requerimientos asociados.`);
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
      queryClient.invalidateQueries({
        queryKey: businessRequirementsWorkspaceQueryKey(projectId),
      });
      queryClient.invalidateQueries({
        queryKey: modulesWorkspaceQueryKey(projectId),
      });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el módulo'));
    },
  });
}

export function useCreateProjectRequirementMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);
  const updateRequirement = useProjectWorkspaceStore((state) => state.updateRequirement);
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);

  return useMutation({
    mutationFn: (input: {
      moduleId: string;
      title?: string | null;
      description: string;
      type?: ProjectRequirementRecord['type'] | null;
      level?: ProjectRequirementRecord['level'];
      priority?: ProjectRequirementRecord['priority'];
      risk?: ProjectRequirementRecord['risk'];
      difficulty?: ProjectRequirementRecord['difficulty'];
      status?: ProjectRequirementRecord['status'];
      derivedFromBusinessRequirementId?: string | null;
      parentRequirementId?: string | null;
      justification?: string;
    }) =>
      createProjectRequirementFn({
        data: {
          projectId,
          moduleId: input.moduleId,
          input: {
            title: input.title ?? null,
            description: input.description,
            type: input.type ?? null,
            level: input.level ?? defaultRequirementDraft.level,
            priority: input.priority ?? defaultRequirementDraft.priority,
            risk: input.risk ?? defaultRequirementDraft.risk,
            difficulty: input.difficulty ?? defaultRequirementDraft.difficulty,
            status: input.status ?? defaultRequirementDraft.status,
            derivedFromBusinessRequirementId: input.derivedFromBusinessRequirementId ?? null,
            derivedFromRequirementId: input.parentRequirementId ?? null,
            justification: input.justification ?? '',
          },
        },
      }),
    onSuccess: (record, input) => {
      const requirement = mapRequirement(record);
      const shouldGenerateTitle = !hasManualTitle(input.title);
      upsertRequirement(requirement);

      if (shouldGenerateTitle) {
        updateRequirement(requirement.id, { title: generatedTitlePlaceholder });
      }

      void startRequirementPostCreateStream({
        projectId,
        target: 'requirement',
        requirementId: requirement.id,
        generateTitle: shouldGenerateTitle,
        suggestStructure: true,
        onTitleDelta: (title) => updateRequirement(requirement.id, { title }),
        onRequirement: upsertRequirement,
        onBusinessRequirement: upsertBusinessRequirement,
        onWarnings: notifyWarnings,
      })
        .then(() => {
          void queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
          void queryClient.invalidateQueries({ queryKey: businessRequirementsWorkspaceQueryKey(projectId) });
        })
        .catch((error: unknown) => {
          if (shouldGenerateTitle) {
            updateRequirement(requirement.id, { title: requirement.title });
          }

          toast.warning(getErrorMessage(error, 'No se pudo completar el proceso de IA del requerimiento'));
        });

      toast.success('Requerimiento creado');
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
      queryClient.invalidateQueries({ queryKey: businessRequirementsWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo crear el requerimiento'));
    },
  });
}

export function useUpdateProjectRequirementMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);

  return useMutation({
    mutationFn: (input: {
      requirementId: string;
      title: string;
      text: string;
      type: ProjectRequirementRecord['type'];
      level: ProjectRequirementRecord['level'];
      priority: ProjectRequirementRecord['priority'];
      risk: ProjectRequirementRecord['risk'];
      difficulty: ProjectRequirementRecord['difficulty'];
      status: ProjectRequirementRecord['status'];
      derivedFromBusinessRequirementId: string | null;
      parentRequirementId: string | null;
      justification: string;
    }) =>
      updateProjectRequirementFn({
        data: {
          projectId,
          requirementId: input.requirementId,
          input: {
            title: input.title.trim() || null,
            description: input.text,
            type: input.type,
            level: input.level,
            priority: input.priority,
            risk: input.risk,
            difficulty: input.difficulty,
            status: input.status,
            derivedFromBusinessRequirementId: input.derivedFromBusinessRequirementId,
            derivedFromRequirementId: input.parentRequirementId,
            justification: input.justification,
          },
        },
      }),
    onSuccess: (record) => {
      const requirement = mapRequirement(record);
      upsertRequirement(requirement);
      startRequirementQualityStream({
        projectId,
        requirementId: requirement.id,
        upsertRequirement,
        upsertBusinessRequirement,
        queryClient,
      });
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
      queryClient.invalidateQueries({ queryKey: businessRequirementsWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
      toast.error(getErrorMessage(error, 'No se pudo guardar el requerimiento'));
    },
  });
}

export function useMoveProjectRequirementMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);
  const modulesById = useProjectWorkspaceStore((state) => state.workspace.modulesById);

  return useMutation({
    mutationFn: (input: { requirement: ProjectRequirementRecord; targetModuleId: string }) =>
      updateProjectRequirementFn({
        data: {
          projectId,
          requirementId: input.requirement.id,
          moduleId: input.targetModuleId,
          input: {
            title: input.requirement.title.trim() || null,
            description: input.requirement.text,
            type: input.requirement.type,
            level: input.requirement.level,
            priority: input.requirement.priority,
            risk: input.requirement.risk,
            difficulty: input.requirement.difficulty,
            status: input.requirement.status,
            derivedFromBusinessRequirementId: input.requirement.derivedFromBusinessRequirementId,
            derivedFromRequirementId: input.requirement.parentRequirementId,
            justification: input.requirement.justification,
          },
        },
      }),
    onSuccess: (record, input) => {
      const requirement = mapRequirement(record);
      upsertRequirement(requirement);
      startRequirementQualityStream({
        projectId,
        requirementId: requirement.id,
        upsertRequirement,
        upsertBusinessRequirement,
        queryClient,
      });
      toast.success(`Requerimiento movido a ${modulesById[input.targetModuleId].name}`);
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
      queryClient.invalidateQueries({ queryKey: businessRequirementsWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
      toast.error(getErrorMessage(error, 'No se pudo mover el requerimiento'));
    },
  });
}

export function useDeleteProjectRequirementMutation(projectId: string) {
  const queryClient = useQueryClient();
  const removeRequirement = useProjectWorkspaceStore((state) => state.removeRequirement);

  return useMutation({
    mutationFn: (requirementId: string) =>
      deleteProjectRequirementFn({
        data: {
          projectId,
          requirementId,
        },
      }),
    onSuccess: (_result, requirementId) => {
      removeRequirement(requirementId);
      toast.success('Requerimiento eliminado');
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
      queryClient.invalidateQueries({ queryKey: businessRequirementsWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el requerimiento'));
    },
  });
}

export function useCreateRequirementRelationMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);

  return useMutation({
    mutationFn: (input: { sourceRequirementId: string; targetRequirementId: string; type: RequirementRelationType }) =>
      createRequirementRelationFn({
        data: {
          projectId,
          sourceRequirementId: input.sourceRequirementId,
          targetRequirementId: input.targetRequirementId,
          type: input.type,
        },
      }),
    onSuccess: (result) => {
      upsertRequirement(mapRequirement(result.sourceRequirement));
      upsertRequirement(mapRequirement(result.targetRequirement));
      toast.success('Relacion creada');
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo crear la relacion'));
    },
  });
}

export function useDeleteRequirementRelationMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);

  return useMutation({
    mutationFn: (relationId: string) =>
      deleteRequirementRelationFn({
        data: {
          projectId,
          relationId,
        },
      }),
    onSuccess: (result) => {
      upsertRequirement(mapRequirement(result.sourceRequirement));
      upsertRequirement(mapRequirement(result.targetRequirement));
      toast.success('Relacion eliminada');
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo eliminar la relacion'));
    },
  });
}

export function useDismissRequirementAiSuggestionMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);

  return useMutation({
    mutationFn: (input: { requirementId: string; suggestionId: string }) =>
      dismissRequirementAiSuggestionFn({
        data: {
          projectId,
          requirementId: input.requirementId,
          suggestionId: input.suggestionId,
        },
      }),
    onSuccess: (record) => {
      upsertRequirement(mapRequirement(record));
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo descartar la sugerencia'));
    },
  });
}

export function useCreateRequirementAcceptanceCriterionMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);

  return useMutation({
    mutationFn: (requirementId: string) =>
      createRequirementAcceptanceCriterionFn({
        data: {
          projectId,
          requirementId,
        },
      }),
    onSuccess: (record) => {
      const requirement = mapRequirement(record);
      upsertRequirement(requirement);
      startRequirementQualityStream({
        projectId,
        requirementId: requirement.id,
        upsertRequirement,
        upsertBusinessRequirement,
        queryClient,
      });
      toast.success('Criterio de aceptación agregado');
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo agregar el criterio'));
    },
  });
}

export function useUpdateRequirementAcceptanceCriterionMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);

  return useMutation({
    mutationFn: (input: { requirementId: string; criterionId: string; text: string }) =>
      updateRequirementAcceptanceCriterionFn({
        data: {
          projectId,
          requirementId: input.requirementId,
          criterionId: input.criterionId,
          text: input.text,
        },
      }),
    onSuccess: (record) => {
      const requirement = mapRequirement(record);
      upsertRequirement(requirement);
      startRequirementQualityStream({
        projectId,
        requirementId: requirement.id,
        upsertRequirement,
        upsertBusinessRequirement,
        queryClient,
      });
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
      toast.error(getErrorMessage(error, 'No se pudo guardar el criterio'));
    },
  });
}

export function useDeleteRequirementAcceptanceCriterionMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);

  return useMutation({
    mutationFn: (input: { requirementId: string; criterionId: string }) =>
      deleteRequirementAcceptanceCriterionFn({
        data: {
          projectId,
          requirementId: input.requirementId,
          criterionId: input.criterionId,
        },
      }),
    onSuccess: (record) => {
      const requirement = mapRequirement(record);
      upsertRequirement(requirement);
      startRequirementQualityStream({
        projectId,
        requirementId: requirement.id,
        upsertRequirement,
        upsertBusinessRequirement,
        queryClient,
      });
      toast.success('Criterio de aceptaciÃ³n eliminado');
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
      toast.error(getErrorMessage(error, 'No se pudo eliminar el criterio'));
    },
  });
}

export function useReevaluateRequirementQualityMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);

  return useMutation({
    mutationFn: (requirementId: string) =>
      reevaluateRequirementQualityFn({
        data: {
          projectId,
          requirementId,
        },
      }),
    onSuccess: (result) => {
      upsertRequirement(mapRequirement(result.requirement));
      notifyWarnings(result.warnings);
      toast.success('Análisis de calidad actualizado');
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo reevaluar la calidad'));
    },
  });
}

export function useSuggestRequirementCorrectionMutation(projectId: string) {
  return useMutation({
    mutationFn: (requirementId: string) =>
      suggestRequirementCorrectionFn({
        data: {
          projectId,
          requirementId,
        },
      }),
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo generar la corrección'));
    },
  });
}

export function useApplyRequirementCorrectionMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);

  return useMutation({
    mutationFn: (input: {
      requirementId: string;
      baseVersion?: number;
      title?: string | null;
      description: string;
      justification: string;
      acceptanceCriteriaChanges: Array<{
        action: 'create' | 'update' | 'delete';
        criterionId: string | null;
        text: string | null;
      }>;
    }) =>
      applyRequirementCorrectionFn({
        data: {
          projectId,
          requirementId: input.requirementId,
          baseVersion: input.baseVersion,
          title: input.title ?? null,
          description: input.description,
          justification: input.justification,
          acceptanceCriteriaChanges: input.acceptanceCriteriaChanges,
        },
      }),
    onSuccess: (result) => {
      const requirement = mapRequirement(result.requirement);
      upsertRequirement(requirement);
      startRequirementQualityStream({
        projectId,
        requirementId: requirement.id,
        upsertRequirement,
        upsertBusinessRequirement,
        queryClient,
      });
      notifyWarnings(result.warnings);
      toast.success('Corrección aplicada');
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo aplicar la corrección'));
    },
  });
}

type RequirementAutosaveState = 'idle' | 'saving' | 'saved' | 'error';

function buildRequirementAutosaveSignature(requirement: ProjectRequirementRecord) {
  return JSON.stringify({
    title: requirement.title,
    text: requirement.text,
    type: requirement.type,
    level: requirement.level,
    priority: requirement.priority,
    risk: requirement.risk,
    difficulty: requirement.difficulty,
    status: requirement.status,
    derivedFromBusinessRequirementId: requirement.derivedFromBusinessRequirementId,
    parentRequirementId: requirement.parentRequirementId,
    justification: requirement.justification,
  });
}

export function useRequirementAutosave(projectId: string, requirementId: string | null) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const updateRequirementMutation = useUpdateProjectRequirementMutation(projectId);
  const updateCriterionMutation = useUpdateRequirementAcceptanceCriterionMutation(projectId);
  const [autosaveState, setAutosaveState] = useState<RequirementAutosaveState>('idle');
  const lastRequirementIdRef = useRef<string | null>(null);
  const lastPersistedRequirementSignatureRef = useRef<string>('');
  const lastFailedRequirementSignatureRef = useRef<string | null>(null);
  const lastPersistedCriterionSignaturesRef = useRef<Record<string, string>>({});
  const lastFailedCriterionSignaturesRef = useRef<Record<string, string | null>>({});
  const requirementTimeoutRef = useRef<number | null>(null);
  const criterionTimeoutsRef = useRef<Record<string, number>>({});
  const requirement = requirementId ? workspace.requirementsById[requirementId] : null;

  useEffect(() => {
    if (!requirement) {
      lastRequirementIdRef.current = null;
      return;
    }

    if (lastRequirementIdRef.current === requirement.id) {
      const persistedCriterionIds = Object.keys(lastPersistedCriterionSignaturesRef.current).sort();
      const currentCriterionIds = requirement.acceptanceCriteria.map((criterion) => criterion.id).sort();

      if (persistedCriterionIds.join('|') !== currentCriterionIds.join('|')) {
        lastPersistedCriterionSignaturesRef.current = Object.fromEntries(
          requirement.acceptanceCriteria.map((criterion) => [criterion.id, criterion.text]),
        );
      }

      return;
    }

    lastRequirementIdRef.current = requirement.id;
    lastPersistedRequirementSignatureRef.current = buildRequirementAutosaveSignature(requirement);
    lastFailedRequirementSignatureRef.current = null;
    lastPersistedCriterionSignaturesRef.current = Object.fromEntries(
      requirement.acceptanceCriteria.map((criterion) => [criterion.id, criterion.text]),
    );
    lastFailedCriterionSignaturesRef.current = {};
    setAutosaveState('idle');
  }, [requirement?.id]);

  const flushRequirement = () => {
    if (!requirement) {
      return;
    }

    const draftSignature = buildRequirementAutosaveSignature(requirement);
    if (
      draftSignature === lastPersistedRequirementSignatureRef.current ||
      draftSignature === lastFailedRequirementSignatureRef.current ||
      updateRequirementMutation.isPending
    ) {
      return;
    }

    setAutosaveState('saving');
    updateRequirementMutation.mutate(
      {
        requirementId: requirement.id,
        title: requirement.title,
        text: requirement.text,
        type: requirement.type,
        level: requirement.level,
        priority: requirement.priority,
        risk: requirement.risk,
        difficulty: requirement.difficulty,
        status: requirement.status,
        derivedFromBusinessRequirementId: requirement.derivedFromBusinessRequirementId,
        parentRequirementId: requirement.parentRequirementId,
        justification: requirement.justification,
      },
      {
        onSuccess: () => {
          lastPersistedRequirementSignatureRef.current = draftSignature;
          lastFailedRequirementSignatureRef.current = null;
          setAutosaveState('saved');
        },
        onError: () => {
          lastFailedRequirementSignatureRef.current = draftSignature;
          setAutosaveState('error');
        },
      },
    );
  };

  const flushCriterion = (criterionId: string) => {
    if (!requirement) {
      return;
    }

    const criterion = requirement.acceptanceCriteria.find((item) => item.id === criterionId);
    if (!criterion) {
      return;
    }

    const draftSignature = criterion.text;
    if (
      draftSignature === lastPersistedCriterionSignaturesRef.current[criterionId] ||
      draftSignature === lastFailedCriterionSignaturesRef.current[criterionId] ||
      updateCriterionMutation.isPending
    ) {
      return;
    }

    setAutosaveState('saving');
    updateCriterionMutation.mutate(
      {
        requirementId: requirement.id,
        criterionId,
        text: criterion.text,
      },
      {
        onSuccess: () => {
          lastPersistedCriterionSignaturesRef.current[criterionId] = draftSignature;
          lastFailedCriterionSignaturesRef.current[criterionId] = null;
          setAutosaveState('saved');
        },
        onError: () => {
          lastFailedCriterionSignaturesRef.current[criterionId] = draftSignature;
          setAutosaveState('error');
        },
      },
    );
  };

  useEffect(() => {
    if (!requirement) {
      return;
    }

    const draftSignature = buildRequirementAutosaveSignature(requirement);
    if (
      draftSignature === lastPersistedRequirementSignatureRef.current ||
      draftSignature === lastFailedRequirementSignatureRef.current
    ) {
      return;
    }

    if (requirementTimeoutRef.current) {
      window.clearTimeout(requirementTimeoutRef.current);
    }

    requirementTimeoutRef.current = window.setTimeout(() => {
      flushRequirement();
    }, 650);

    return () => {
      if (requirementTimeoutRef.current) {
        window.clearTimeout(requirementTimeoutRef.current);
        requirementTimeoutRef.current = null;
      }
    };
  }, [requirement]);

  useEffect(() => {
    if (!requirement) {
      return;
    }

    requirement.acceptanceCriteria.forEach((criterion) => {
      const lastPersisted = lastPersistedCriterionSignaturesRef.current[criterion.id];
      const lastFailed = lastFailedCriterionSignaturesRef.current[criterion.id];

      if (criterion.text === lastPersisted || criterion.text === lastFailed) {
        return;
      }

      const existingTimeout = criterionTimeoutsRef.current[criterion.id];
      if (existingTimeout) {
        window.clearTimeout(existingTimeout);
      }

      criterionTimeoutsRef.current[criterion.id] = window.setTimeout(() => {
        flushCriterion(criterion.id);
      }, 650);
    });

    return () => {
      Object.values(criterionTimeoutsRef.current).forEach((timeoutId) => {
        window.clearTimeout(timeoutId);
      });
      criterionTimeoutsRef.current = {};
    };
  }, [requirement]);

  useEffect(() => {
    return () => {
      if (requirementTimeoutRef.current) {
        window.clearTimeout(requirementTimeoutRef.current);
      }

      Object.values(criterionTimeoutsRef.current).forEach((timeoutId) => {
        window.clearTimeout(timeoutId);
      });

      flushRequirement();
      if (requirement) {
        requirement.acceptanceCriteria.forEach((criterion) => flushCriterion(criterion.id));
      }
    };
  }, [requirement]);

  return {
    autosaveState,
    flushRequirement,
    flushCriterion,
  };
}

function notifyWarnings(warnings: string[]) {
  warnings.forEach((warning) => toast.warning(warning));
}

function invalidateAssistantAffectedQueries(queryClient: ReturnType<typeof useQueryClient>, projectId: string) {
  void queryClient.invalidateQueries({ queryKey: assistantQueryKey(projectId) });
  void queryClient.invalidateQueries({ queryKey: overviewQueryKey(projectId) });
  void queryClient.invalidateQueries({ queryKey: glossaryQueryKey(projectId) });
  void queryClient.invalidateQueries({ queryKey: roleQueryKey(projectId) });
  void queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
  void queryClient.invalidateQueries({ queryKey: businessRequirementsWorkspaceQueryKey(projectId) });
  void queryClient.invalidateQueries({ queryKey: businessRequirementCatalogsQueryKey(projectId) });
}

function logAssistantMutationError(context: string, error: unknown) {
  console.error(`[assistant:client] ${context}`, error);
}

export function useCreateBusinessRequirementMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);
  const updateBusinessRequirement = useProjectWorkspaceStore((state) => state.updateBusinessRequirement);
  const upsertRequirementSetQualityAnalysis = useProjectWorkspaceStore(
    (state) => state.upsertRequirementSetQualityAnalysis,
  );

  return useMutation({
    mutationFn: (input: {
      title?: string | null;
      description: string;
      priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | null;
      risk?: 'LOW' | 'MEDIUM' | 'HIGH' | null;
      categoryId?: string | null;
      sourceTypeId?: string | null;
      scopeAreaIds?: string[];
      state?: 'PROPOSED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
    }) =>
      createBusinessRequirementFn({
        data: {
          projectId,
          input: {
            title: input.title ?? null,
            description: input.description,
            priority: input.priority ?? null,
            risk: input.risk ?? null,
            categoryId: input.categoryId ?? null,
            sourceTypeId: input.sourceTypeId ?? null,
            scopeAreaIds: input.scopeAreaIds ?? [],
            state: input.state ?? 'PROPOSED',
          },
        },
      }),
    onSuccess: (result, input) => {
      const businessRequirement = mapBusinessRequirement(result.businessRequirement);
      const shouldGenerateTitle = !hasManualTitle(input.title);
      upsertBusinessRequirement(businessRequirement);

      if (shouldGenerateTitle) {
        updateBusinessRequirement(businessRequirement.id, { title: generatedTitlePlaceholder });
      }

      const analysis = mapRequirementSetQualityAnalysis(result.requirementSetQualityAnalysis);
      if (analysis) {
        upsertRequirementSetQualityAnalysis(analysis);
      }
      notifyWarnings(result.warnings);
      void startRequirementPostCreateStream({
        projectId,
        target: 'businessRequirement',
        businessRequirementId: businessRequirement.id,
        generateTitle: shouldGenerateTitle,
        suggestStructure: false,
        onTitleDelta: (title) => updateBusinessRequirement(businessRequirement.id, { title }),
        onRequirement: upsertRequirement,
        onBusinessRequirement: upsertBusinessRequirement,
        onWarnings: notifyWarnings,
      })
        .then(() => {
          void queryClient.invalidateQueries({
            queryKey: businessRequirementsWorkspaceQueryKey(projectId),
          });
        })
        .catch((error: unknown) => {
          if (shouldGenerateTitle) {
            updateBusinessRequirement(businessRequirement.id, { title: businessRequirement.title });
          }

          toast.warning(getErrorMessage(error, 'No se pudo completar el proceso de IA del requerimiento de negocio'));
        });

      toast.success('Requerimiento de negocio creado');
      void queryClient.invalidateQueries({
        queryKey: modulesWorkspaceQueryKey(projectId),
      });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo crear el requerimiento de negocio'));
    },
  });
}

export function useUpdateBusinessRequirementMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);
  const setRequirementSetQualityAnalysis = useProjectWorkspaceStore((state) => state.setRequirementSetQualityAnalysis);

  return useMutation({
    mutationFn: (input: {
      businessRequirementId: string;
      title?: string | null;
      description: string;
      priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | null;
      risk?: 'LOW' | 'MEDIUM' | 'HIGH' | null;
      categoryId?: string | null;
      sourceTypeId?: string | null;
      scopeAreaIds?: string[];
      state?: 'PROPOSED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
    }) =>
      updateBusinessRequirementFn({
        data: {
          projectId,
          businessRequirementId: input.businessRequirementId,
          input: {
            title: input.title ?? null,
            description: input.description,
            priority: input.priority ?? null,
            risk: input.risk ?? null,
            categoryId: input.categoryId ?? null,
            sourceTypeId: input.sourceTypeId ?? null,
            scopeAreaIds: input.scopeAreaIds ?? [],
            state: input.state ?? 'PROPOSED',
          },
        },
      }),
    onSuccess: (result) => {
      const businessRequirement = mapBusinessRequirement(result.businessRequirement);
      upsertBusinessRequirement(businessRequirement);
      startBusinessRequirementQualityStream({
        projectId,
        businessRequirementId: businessRequirement.id,
        upsertRequirement,
        upsertBusinessRequirement,
        queryClient,
      });
      setRequirementSetQualityAnalysis(mapRequirementSetQualityAnalysis(result.requirementSetQualityAnalysis));
      notifyWarnings(result.warnings);
      toast.success('Requerimiento de negocio actualizado');
      queryClient.invalidateQueries({
        queryKey: businessRequirementsWorkspaceQueryKey(projectId),
      });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo actualizar el requerimiento de negocio'));
    },
  });
}

export function useDeleteBusinessRequirementMutation(projectId: string) {
  const queryClient = useQueryClient();
  const removeBusinessRequirement = useProjectWorkspaceStore((state) => state.removeBusinessRequirement);
  const setRequirementSetQualityAnalysis = useProjectWorkspaceStore((state) => state.setRequirementSetQualityAnalysis);

  return useMutation({
    mutationFn: (businessRequirementId: string) =>
      deleteBusinessRequirementFn({
        data: {
          projectId,
          businessRequirementId,
        },
      }),
    onSuccess: (result, businessRequirementId) => {
      removeBusinessRequirement(businessRequirementId);
      setRequirementSetQualityAnalysis(mapRequirementSetQualityAnalysis(result.requirementSetQualityAnalysis));
      notifyWarnings(result.warnings);
      toast.success('Requerimiento de negocio eliminado');
      queryClient.invalidateQueries({
        queryKey: businessRequirementsWorkspaceQueryKey(projectId),
      });
      queryClient.invalidateQueries({ queryKey: modulesWorkspaceQueryKey(projectId) });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo eliminar el requerimiento de negocio'));
    },
  });
}

export function useReevaluateBusinessRequirementQualityMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);

  return useMutation({
    mutationFn: (businessRequirementId: string) =>
      reevaluateBusinessRequirementQualityFn({
        data: {
          projectId,
          businessRequirementId,
        },
      }),
    onSuccess: (result) => {
      upsertBusinessRequirement(mapBusinessRequirement(result.businessRequirement));
      notifyWarnings(result.warnings);
      toast.success('Análisis de calidad actualizado');
      queryClient.invalidateQueries({
        queryKey: businessRequirementsWorkspaceQueryKey(projectId),
      });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo reevaluar la calidad'));
    },
  });
}

export function useReevaluateProjectRequirementSetQualityMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirementSetQualityAnalysis = useProjectWorkspaceStore(
    (state) => state.upsertRequirementSetQualityAnalysis,
  );

  return useMutation({
    mutationFn: (input?: { scopeType?: 'PROJECT' | 'BUSINESS_REQUIREMENTS' | 'MODULE'; moduleId?: string | null }) =>
      reevaluateProjectRequirementSetQualityFn({
        data: {
          projectId,
          scopeType: input?.scopeType ?? 'PROJECT',
          moduleId: input?.moduleId ?? null,
        },
      }),
    onSuccess: (result) => {
      const analysis = mapRequirementSetQualityAnalysis(result.requirementSetQualityAnalysis);
      if (analysis) {
        upsertRequirementSetQualityAnalysis(analysis);
      }
      notifyWarnings(result.warnings);
      toast.success('Analisis de conjunto actualizado');
      queryClient.invalidateQueries({
        queryKey: businessRequirementsWorkspaceQueryKey(projectId),
      });
      queryClient.invalidateQueries({
        queryKey: modulesWorkspaceQueryKey(projectId),
      });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo reevaluar el conjunto de requerimientos'));
    },
  });
}

export function useBusinessRequirementsAssistantMutation(projectId: string) {
  return useMutation({
    mutationFn: (input: { prompt: string; selectedBusinessRequirementId?: string | null }) =>
      askBusinessRequirementsAssistantFn({
        data: {
          projectId,
          prompt: input.prompt,
          selectedBusinessRequirementId: input.selectedBusinessRequirementId ?? null,
        },
      }),
  });
}

export function useSendProjectAssistantMessageMutation(projectId: string) {
  const queryClient = useQueryClient();
  const queryKey = assistantQueryKey(projectId);

  return useMutation({
    mutationFn: (input: { prompt: string; context: AssistantContext }) =>
      sendProjectAssistantMessageFn({
        data: {
          projectId,
          prompt: input.prompt,
          context: input.context,
        },
      }),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<AssistantState>(queryKey);
      const tempId = `temp-${Date.now()}`;

      queryClient.setQueryData<AssistantState>(queryKey, (old) => {
        const optimisticMessage = {
          id: tempId,
          role: 'user' as const,
          content: input.prompt,
          status: 'PENDING_RESPONSE' as const,
          errorMessage: null as string | null,
          createdAt: new Date().toISOString(),
          proposalIds: [] as string[],
        };

        if (!old) {
          return {
            threadId: tempId,
            messages: [optimisticMessage],
            proposals: [],
            pendingClarification: null,
          };
        }

        return {
          ...old,
          messages: [...old.messages, optimisticMessage],
        };
      });

      return { previous, tempId };
    },
    onSuccess: (state) => {
      queryClient.setQueryData(queryKey, state);
    },
    onError: (error, _input, context) => {
      logAssistantMutationError('sendMessage', error);
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKey, context.previous);
      }

      toast.error('No se pudo consultar al asistente. Intenta de nuevo.');
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}

export function useRetryProjectAssistantMessageMutation(projectId: string) {
  const queryClient = useQueryClient();
  const queryKey = assistantQueryKey(projectId);

  return useMutation({
    mutationFn: (messageId: string) =>
      retryProjectAssistantMessageFn({
        data: {
          projectId,
          messageId,
        },
      }),
    onMutate: async (messageId) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<AssistantState>(queryKey);
      if (!previous) {
        return { previous: undefined as AssistantState | undefined };
      }

      queryClient.setQueryData<AssistantState>(queryKey, {
        ...previous,
        messages: previous.messages.map((message) =>
          message.id === messageId ? { ...message, status: 'PENDING_RESPONSE' as const, errorMessage: null } : message,
        ),
      });

      return { previous };
    },
    onSuccess: (state) => {
      queryClient.setQueryData(queryKey, state);
    },
    onError: (error, _messageId, context) => {
      logAssistantMutationError('retryMessage', error);
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKey, context.previous);
      }

      toast.error('No se pudo consultar al asistente. Intenta de nuevo.');
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}

export function useClearProjectAssistantThreadMutation(projectId: string) {
  const queryClient = useQueryClient();
  const queryKey = assistantQueryKey(projectId);

  return useMutation({
    mutationFn: () =>
      clearProjectAssistantThreadFn({
        data: {
          projectId,
        },
      }),
    onSuccess: (state) => {
      queryClient.setQueryData(queryKey, state);
      toast.success('Historial del asistente limpiado');
    },
    onError: (error) => {
      logAssistantMutationError('clearThread', error);
      toast.error(error instanceof Error ? error.message : 'No se pudo limpiar el historial del asistente.');
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}

export function useAnswerProjectAssistantClarificationMutation(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      clarificationRequestId: string;
      answers: AssistantClarificationAnswer[];
      context: AssistantContext;
    }) =>
      answerProjectAssistantClarificationFn({
        data: {
          projectId,
          clarificationRequestId: input.clarificationRequestId,
          answers: input.answers,
          context: input.context,
        },
      }),
    onSuccess: (state) => {
      queryClient.setQueryData(assistantQueryKey(projectId), state);
    },
    onError: (error) => {
      logAssistantMutationError('answerClarification', error);
      toast.error('No se pudieron enviar las respuestas. Intenta de nuevo.');
    },
  });
}

export function useDismissProjectAssistantClarificationMutation(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { clarificationRequestId: string }) =>
      dismissProjectAssistantClarificationFn({
        data: {
          projectId,
          clarificationRequestId: input.clarificationRequestId,
        },
      }),
    onSuccess: (state) => {
      queryClient.setQueryData(assistantQueryKey(projectId), state);
    },
    onError: (error) => {
      logAssistantMutationError('dismissClarification', error);
      toast.error('No se pudo descartar la aclaracion.');
    },
  });
}

export function useApplyAssistantProposalChangesMutation(projectId: string) {
  const queryClient = useQueryClient();
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);
  const replaceModulesWorkspace = useProjectWorkspaceStore((state) => state.replaceModulesWorkspace);
  const replaceRequirementSetQualityAnalyses = useProjectWorkspaceStore(
    (state) => state.replaceRequirementSetQualityAnalyses,
  );

  return useMutation({
    mutationFn: (input: { proposalId: string; changeIds: string[] }) =>
      applyAssistantProposalChangesFn({
        data: {
          projectId,
          proposalId: input.proposalId,
          changeIds: input.changeIds,
        },
      }),
    onSuccess: async (result) => {
      queryClient.setQueryData(assistantQueryKey(projectId), result.state);
      invalidateAssistantAffectedQueries(queryClient, projectId);

      try {
        const modulesData = await queryClient.fetchQuery({
          queryKey: modulesWorkspaceQueryKey(projectId),
          queryFn: () => getProjectModulesWorkspaceFn({ data: { projectId } }),
        });
        const workspace = mapModulesWorkspace(modulesData);
        replaceModulesWorkspace(workspace.modules, workspace.requirements);
        replaceRequirementSetQualityAnalyses(
          mapRequirementSetQualityAnalyses(modulesData.requirementSetQualityAnalyses),
        );
      } catch (error) {
        logAssistantMutationError('applyProposal:syncModules', error);
      }

      for (const target of result.qualityTargets) {
        if (target.target === 'requirement' && target.requirementId) {
          startRequirementQualityStream({
            projectId,
            requirementId: target.requirementId,
            upsertRequirement,
            upsertBusinessRequirement,
            queryClient,
          });
        }

        if (target.target === 'businessRequirement' && target.businessRequirementId) {
          startBusinessRequirementQualityStream({
            projectId,
            businessRequirementId: target.businessRequirementId,
            upsertRequirement,
            upsertBusinessRequirement,
            queryClient,
          });
        }
      }

      const appliedCount = result.results.filter((item) => item.status === 'APPLIED').length;
      const failedCount = result.results.filter((item) => item.status === 'FAILED').length;

      if (appliedCount > 0) {
        toast.success(
          `${appliedCount} cambio${appliedCount === 1 ? '' : 's'} aplicado${appliedCount === 1 ? '' : 's'}`,
        );
      }

      if (failedCount > 0) {
        logAssistantMutationError('applyProposal:partialFailure', new Error(`${failedCount} failed`));
        toast.error(
          `${failedCount} cambio${failedCount === 1 ? '' : 's'} no se pudo${failedCount === 1 ? '' : ' pudieron'} aplicar`,
        );
      }
    },
    onError: (error) => {
      logAssistantMutationError('applyProposal', error);
      toast.error('No se pudieron aplicar los cambios seleccionados.');
    },
  });
}

export function useRejectAssistantProposalChangesMutation(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { proposalId: string; changeIds: string[] }) =>
      rejectAssistantProposalChangesFn({
        data: {
          projectId,
          proposalId: input.proposalId,
          changeIds: input.changeIds,
        },
      }),
    onSuccess: (state) => {
      queryClient.setQueryData(assistantQueryKey(projectId), state);
      invalidateAssistantAffectedQueries(queryClient, projectId);
      toast.success('Cambios rechazados');
    },
    onError: (error) => {
      logAssistantMutationError('rejectProposal', error);
      toast.error('No se pudieron rechazar los cambios seleccionados.');
    },
  });
}

export function useUndoAssistantProposalChangesMutation(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { proposalId: string; changeIds: string[] }) =>
      undoAssistantProposalChangesFn({
        data: {
          projectId,
          proposalId: input.proposalId,
          changeIds: input.changeIds,
        },
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(assistantQueryKey(projectId), result.state);
      invalidateAssistantAffectedQueries(queryClient, projectId);

      const undoneCount = result.results.filter((item) => item.status === 'UNDONE').length;
      const failedCount = result.results.filter((item) => item.status === 'FAILED').length;

      if (undoneCount > 0) {
        toast.success(`${undoneCount} cambio${undoneCount === 1 ? '' : 's'} deshecho${undoneCount === 1 ? '' : 's'}`);
      }

      if (failedCount > 0) {
        toast.error(
          `${failedCount} cambio${failedCount === 1 ? '' : 's'} no se pudo${failedCount === 1 ? '' : ' pudieron'} deshacer`,
        );
      }
    },
    onError: (error) => {
      logAssistantMutationError('undoProposal', error);
      toast.error('No se pudieron deshacer los cambios seleccionados.');
    },
  });
}

function invalidateOverviewQuery(queryClient: ReturnType<typeof useQueryClient>, projectId: string) {
  return queryClient.invalidateQueries({ queryKey: overviewQueryKey(projectId) });
}

function invalidateGeneratedWorkspaceQueries(queryClient: ReturnType<typeof useQueryClient>, projectId: string) {
  void queryClient.invalidateQueries({ queryKey: projectInitialDataStatusQueryKey(projectId) });
  void Promise.all(
    initialDataWorkspaceQueryKeys(projectId).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
}

export function useResetProjectGeneratedWorkspaceDataMutation(projectId: string) {
  const queryClient = useQueryClient();
  const replaceGlossaryTerms = useProjectWorkspaceStore((state) => state.replaceGlossaryTerms);
  const replaceModulesWorkspace = useProjectWorkspaceStore((state) => state.replaceModulesWorkspace);
  const replaceBusinessRequirements = useProjectWorkspaceStore((state) => state.replaceBusinessRequirements);
  const setRequirementSetQualityAnalysis = useProjectWorkspaceStore((state) => state.setRequirementSetQualityAnalysis);

  return useMutation({
    mutationFn: () => resetProjectGeneratedWorkspaceDataFn({ data: { projectId } }),
    onSuccess: () => {
      replaceGlossaryTerms([]);
      replaceModulesWorkspace([], []);
      replaceBusinessRequirements([]);
      setRequirementSetQualityAnalysis(null);
      invalidateGeneratedWorkspaceQueries(queryClient, projectId);
      toast.success('Base generada eliminada');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo eliminar la base generada'));
    },
  });
}

export function useRerunProjectInitialDataMutation(projectId: string) {
  const queryClient = useQueryClient();
  const replaceGlossaryTerms = useProjectWorkspaceStore((state) => state.replaceGlossaryTerms);
  const replaceModulesWorkspace = useProjectWorkspaceStore((state) => state.replaceModulesWorkspace);
  const replaceBusinessRequirements = useProjectWorkspaceStore((state) => state.replaceBusinessRequirements);
  const setRequirementSetQualityAnalysis = useProjectWorkspaceStore((state) => state.setRequirementSetQualityAnalysis);

  return useMutation({
    mutationFn: () => rerunProjectInitialDataFn({ data: { projectId } }),
    onMutate: () => {
      replaceGlossaryTerms([]);
      replaceModulesWorkspace([], []);
      replaceBusinessRequirements([]);
      setRequirementSetQualityAnalysis(null);
    },
    onSuccess: (result) => {
      invalidateGeneratedWorkspaceQueries(queryClient, projectId);
      if (result.status === 'GENERATED') {
        toast.success('Creacion inicial ejecutada');
        notifyWarnings(result.warnings);
        return;
      }

      toast.info('La creacion inicial no genero nuevos datos');
    },
    onError: (error) => {
      invalidateGeneratedWorkspaceQueries(queryClient, projectId);
      toast.error(getErrorMessage(error, 'No se pudo ejecutar la creacion inicial'));
    },
  });
}

export function useUpdateProjectOverviewBasicsMutation(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { description: string; problemStatement: string; projectTypeId: string }) =>
      updateProjectOverviewBasicsFn({
        data: {
          projectId,
          description: input.description,
          problemStatement: input.problemStatement,
          projectTypeId: input.projectTypeId,
        },
      }),
    onSuccess: () => {
      void invalidateOverviewQuery(queryClient, projectId);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'No se pudo guardar la información general'));
    },
  });
}

export function useProjectOverviewListMutations(projectId: string) {
  const queryClient = useQueryClient();
  const inv = () => invalidateOverviewQuery(queryClient, projectId);

  const createObjective = useMutation({
    mutationFn: (text: string) => createProjectObjectiveItemFn({ data: { projectId, text } }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo agregar el objetivo')),
  });
  const updateObjective = useMutation({
    mutationFn: (input: { itemId: string; text: string }) =>
      updateProjectObjectiveItemFn({
        data: { projectId, itemId: input.itemId, text: input.text },
      }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo guardar el objetivo')),
  });
  const deleteObjective = useMutation({
    mutationFn: (itemId: string) => deleteProjectObjectiveItemFn({ data: { projectId, itemId } }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo eliminar el objetivo')),
  });

  const createAssumption = useMutation({
    mutationFn: (text: string) => createProjectAssumptionItemFn({ data: { projectId, text } }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo agregar el supuesto')),
  });
  const updateAssumption = useMutation({
    mutationFn: (input: { itemId: string; text: string }) =>
      updateProjectAssumptionItemFn({
        data: { projectId, itemId: input.itemId, text: input.text },
      }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo guardar el supuesto')),
  });
  const deleteAssumption = useMutation({
    mutationFn: (itemId: string) => deleteProjectAssumptionItemFn({ data: { projectId, itemId } }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo eliminar el supuesto')),
  });

  const createDependency = useMutation({
    mutationFn: (text: string) => createProjectDependencyItemFn({ data: { projectId, text } }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo agregar la dependencia')),
  });
  const updateDependency = useMutation({
    mutationFn: (input: { itemId: string; text: string }) =>
      updateProjectDependencyItemFn({
        data: { projectId, itemId: input.itemId, text: input.text },
      }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo guardar la dependencia')),
  });
  const deleteDependency = useMutation({
    mutationFn: (itemId: string) => deleteProjectDependencyItemFn({ data: { projectId, itemId } }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo eliminar la dependencia')),
  });

  const createRestriction = useMutation({
    mutationFn: (text: string) => createProjectRestrictionItemFn({ data: { projectId, text } }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo agregar la restricción')),
  });
  const updateRestriction = useMutation({
    mutationFn: (input: { itemId: string; text: string }) =>
      updateProjectRestrictionItemFn({
        data: { projectId, itemId: input.itemId, text: input.text },
      }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo guardar la restricción')),
  });
  const deleteRestriction = useMutation({
    mutationFn: (itemId: string) => deleteProjectRestrictionItemFn({ data: { projectId, itemId } }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo eliminar la restricción')),
  });

  const createScopeArea = useMutation({
    mutationFn: (input: { kind: ProjectScopeKind; description: string }) =>
      createProjectScopeAreaItemFn({
        data: {
          projectId,
          kind: input.kind,
          description: input.description,
        },
      }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo agregar el elemento de alcance')),
  });
  const updateScopeArea = useMutation({
    mutationFn: (input: { scopeAreaId: string; description: string }) =>
      updateProjectScopeAreaItemFn({
        data: {
          projectId,
          scopeAreaId: input.scopeAreaId,
          description: input.description,
        },
      }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo guardar el alcance')),
  });
  const deleteScopeArea = useMutation({
    mutationFn: (scopeAreaId: string) => deleteProjectScopeAreaItemFn({ data: { projectId, scopeAreaId } }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo eliminar el alcance')),
  });

  const createStakeholder = useMutation({
    mutationFn: (input: { name: string; description: string | null }) =>
      createProjectOverviewStakeholderFn({
        data: {
          projectId,
          name: input.name,
          description: input.description ?? '',
        },
      }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo agregar el stakeholder')),
  });
  const updateStakeholder = useMutation({
    mutationFn: (input: { stakeholderId: string; name: string; description: string | null }) =>
      updateProjectOverviewStakeholderFn({
        data: {
          projectId,
          stakeholderId: input.stakeholderId,
          name: input.name,
          description: input.description ?? '',
        },
      }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo guardar el stakeholder')),
  });
  const deleteStakeholder = useMutation({
    mutationFn: (stakeholderId: string) => deleteProjectOverviewStakeholderFn({ data: { projectId, stakeholderId } }),
    onSuccess: inv,
    onError: (error) => toast.error(getErrorMessage(error, 'No se pudo eliminar el stakeholder')),
  });

  return {
    createObjective,
    updateObjective,
    deleteObjective,
    createAssumption,
    updateAssumption,
    deleteAssumption,
    createDependency,
    updateDependency,
    deleteDependency,
    createRestriction,
    updateRestriction,
    deleteRestriction,
    createScopeArea,
    updateScopeArea,
    deleteScopeArea,
    createStakeholder,
    updateStakeholder,
    deleteStakeholder,
  };
}
