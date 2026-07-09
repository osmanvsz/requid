import { createStore } from 'zustand';

import {
  applyWorkspaceOperations,
  createAssistantDemoReply,
  getTopLevelModuleId,
} from '#/components/project-workspace/utils';
import {
  buildBusinessRequirementState,
  buildGlossaryState,
  buildModuleState,
  buildRoleState,
  getFirstRequirementIdForModule,
  getInitialState,
  isRootModuleId,
  upsertScopeLines,
  upsertStakeholderLines,
  upsertTextLines,
  withRequirementQuality,
} from './state';
import type {
  ProjectOverviewScopeLine,
  ProjectOverviewStakeholderLine,
  ProjectOverviewTextLine,
  ProjectRequirementRecord,
  ProjectWorkspaceData,
} from '#/components/project-workspace/types';
import type { WorkspaceStore } from './types';

export type { WorkspaceActions, WorkspaceState, WorkspaceStore } from './types';
export function createProjectWorkspaceStore(workspace: ProjectWorkspaceData) {
  return createStore<WorkspaceStore>()((set) => ({
    ...getInitialState(workspace),

    setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
    setActiveSection: (activeSection) =>
      set((state) => ({
        activeSection,
        openedRequirementId: activeSection === 'module' ? state.openedRequirementId : null,
        rightPanelTab: activeSection === 'module' && state.openedRequirementId ? 'assistant' : 'editor',
      })),
    setRightPanelTab: (rightPanelTab) => set({ rightPanelTab }),
    toggleExpandedModule: (moduleId) =>
      set((state) => {
        if (!isRootModuleId(state.workspace, moduleId)) {
          return {};
        }

        return {
          expandedModuleIds: state.expandedModuleIds.includes(moduleId)
            ? state.expandedModuleIds.filter((id) => id !== moduleId)
            : [...state.expandedModuleIds, moduleId],
        };
      }),
    setExpandedModule: (moduleId, expanded) =>
      set((state) => {
        if (!isRootModuleId(state.workspace, moduleId)) {
          return {};
        }

        const isExpanded = state.expandedModuleIds.includes(moduleId);
        if (expanded === isExpanded) {
          return {};
        }

        return {
          expandedModuleIds: expanded
            ? [...state.expandedModuleIds, moduleId]
            : state.expandedModuleIds.filter((id) => id !== moduleId),
        };
      }),
    selectModule: (moduleId) =>
      set((state) => {
        const selectedModuleId = getTopLevelModuleId(state.workspace, moduleId);
        const firstSubmoduleId = state.workspace.modulesById[selectedModuleId].childIds[0] ?? selectedModuleId;
        const selectedRequirementId = getFirstRequirementIdForModule(state.workspace, firstSubmoduleId);

        return {
          activeSection: 'module',
          selectedModuleId,
          focusedSubmoduleId: firstSubmoduleId,
          selectedRequirementId,
          openedRequirementId: null,
          rightPanelTab: 'editor',
          expandedModuleIds: Array.from(new Set([...state.expandedModuleIds, selectedModuleId])),
        };
      }),
    focusSubmodule: (moduleId) =>
      set((state) => {
        const selectedRequirementId = getFirstRequirementIdForModule(state.workspace, moduleId);

        return {
          activeSection: 'module',
          selectedModuleId: getTopLevelModuleId(state.workspace, moduleId),
          focusedSubmoduleId: moduleId,
          selectedRequirementId,
          openedRequirementId: null,
          rightPanelTab: 'editor',
          expandedModuleIds: Array.from(
            new Set([...state.expandedModuleIds, getTopLevelModuleId(state.workspace, moduleId)]),
          ),
        };
      }),
    selectRequirement: (requirementId) =>
      set((state) => {
        const requirement = state.workspace.requirementsById[requirementId];

        return {
          activeSection: 'module',
          selectedModuleId: getTopLevelModuleId(state.workspace, requirement.submoduleId),
          focusedSubmoduleId: requirement.submoduleId,
          selectedRequirementId: requirementId,
          openedRequirementId: null,
          rightPanelTab: 'editor',
          expandedModuleIds: Array.from(new Set([...state.expandedModuleIds, requirement.moduleId])),
        };
      }),
    openRequirementDetail: (requirementId) =>
      set((state) => {
        const requirement = state.workspace.requirementsById[requirementId];

        return {
          activeSection: 'module',
          selectedModuleId: getTopLevelModuleId(state.workspace, requirement.submoduleId),
          focusedSubmoduleId: requirement.submoduleId,
          selectedRequirementId: requirementId,
          openedRequirementId: requirementId,
          rightPanelTab: 'assistant',
          expandedModuleIds: Array.from(new Set([...state.expandedModuleIds, requirement.moduleId])),
        };
      }),
    closeRequirementDetail: () =>
      set({
        openedRequirementId: null,
        rightPanelTab: 'editor',
      }),
    selectGlossaryTerm: (selectedGlossaryTermId) =>
      set({
        activeSection: 'glossary',
        selectedGlossaryTermId,
        openedRequirementId: null,
        rightPanelTab: 'editor',
      }),
    selectRole: (selectedRoleId) =>
      set({
        activeSection: 'roles',
        selectedRoleId,
        openedRequirementId: null,
        rightPanelTab: 'editor',
      }),
    selectBusinessRequirement: (selectedBusinessRequirementId) =>
      set({
        activeSection: 'businessRequirements',
        selectedBusinessRequirementId,
        openedRequirementId: null,
        rightPanelTab: 'editor',
      }),
    updateProjectName: (name) =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          project: {
            ...state.workspace.project,
            name,
          },
        },
      })),
    updateModule: (moduleId, patch) =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          modulesById: {
            ...state.workspace.modulesById,
            [moduleId]: {
              ...state.workspace.modulesById[moduleId],
              ...patch,
            },
          },
        },
      })),
    updateRequirement: (requirementId, patch) =>
      set((state) => {
        const currentRequirement = state.workspace.requirementsById[requirementId];
        const shouldMarkQualityStale = [
          'title',
          'text',
          'type',
          'level',
          'derivedFromBusinessRequirementId',
          'parentRequirementId',
          'justification',
        ].some((field) => Object.hasOwn(patch, field));
        const qualityAnalysis =
          shouldMarkQualityStale && currentRequirement.qualityAnalysis
            ? {
                ...currentRequirement.qualityAnalysis,
                isStale: true,
              }
            : currentRequirement.qualityAnalysis;
        const nextRequirement = withRequirementQuality({
          ...currentRequirement,
          ...patch,
          qualityAnalysis,
        } as ProjectRequirementRecord);
        const requirementsById = {
          ...state.workspace.requirementsById,
          [requirementId]: nextRequirement,
        };

        if (Object.hasOwn(patch, 'parentRequirementId')) {
          const previousParentId = currentRequirement.parentRequirementId;
          const nextParentId = nextRequirement.parentRequirementId;

          if (
            previousParentId &&
            previousParentId !== nextParentId &&
            Object.hasOwn(requirementsById, previousParentId)
          ) {
            requirementsById[previousParentId] = withRequirementQuality({
              ...requirementsById[previousParentId],
              childRequirementIds: requirementsById[previousParentId].childRequirementIds.filter(
                (id) => id !== requirementId,
              ),
            });
          }

          if (nextParentId && previousParentId !== nextParentId && Object.hasOwn(requirementsById, nextParentId)) {
            requirementsById[nextParentId] = withRequirementQuality({
              ...requirementsById[nextParentId],
              childRequirementIds: Array.from(
                new Set([...requirementsById[nextParentId].childRequirementIds, requirementId]),
              ),
            });
          }
        }

        return {
          workspace: {
            ...state.workspace,
            requirementsById,
          },
        };
      }),
    updateAcceptanceCriterion: (requirementId, criterionId, text) =>
      set((state) => {
        const requirement = state.workspace.requirementsById[requirementId];
        const nextRequirement = withRequirementQuality({
          ...requirement,
          qualityAnalysis: requirement.qualityAnalysis ? { ...requirement.qualityAnalysis, isStale: true } : null,
          acceptanceCriteria: requirement.acceptanceCriteria.map((criterion) =>
            criterion.id === criterionId ? { ...criterion, text } : criterion,
          ),
        });

        return {
          workspace: {
            ...state.workspace,
            requirementsById: {
              ...state.workspace.requirementsById,
              [requirementId]: nextRequirement,
            },
          },
        };
      }),
    appendAcceptanceCriterion: (requirementId, criterion) =>
      set((state) => {
        const requirement = state.workspace.requirementsById[requirementId];
        const nextRequirement = withRequirementQuality({
          ...requirement,
          qualityAnalysis: requirement.qualityAnalysis ? { ...requirement.qualityAnalysis, isStale: true } : null,
          acceptanceCriteria: [...requirement.acceptanceCriteria, criterion],
        });

        return {
          workspace: {
            ...state.workspace,
            requirementsById: {
              ...state.workspace.requirementsById,
              [requirementId]: nextRequirement,
            },
          },
        };
      }),
    updateBusinessRequirement: (businessRequirementId, patch) =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          businessRequirementsById: {
            ...state.workspace.businessRequirementsById,
            [businessRequirementId]: {
              ...state.workspace.businessRequirementsById[businessRequirementId],
              ...patch,
            },
          },
        },
      })),
    updateRole: (roleId, patch) =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          rolesById: {
            ...state.workspace.rolesById,
            [roleId]: {
              ...state.workspace.rolesById[roleId],
              ...patch,
            },
          },
        },
      })),
    updateGlossaryTerm: (glossaryTermId, patch) =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          glossaryTermsById: {
            ...state.workspace.glossaryTermsById,
            [glossaryTermId]: {
              ...state.workspace.glossaryTermsById[glossaryTermId],
              ...patch,
            },
          },
        },
      })),
    replaceGlossaryTerms: (terms) =>
      set((state) => {
        const nextGlossary = buildGlossaryState(terms);
        const nextSelectedGlossaryTermId = terms.some((term) => term.id === state.selectedGlossaryTermId)
          ? state.selectedGlossaryTermId
          : (terms[0]?.id ?? null);

        return {
          workspace: {
            ...state.workspace,
            ...nextGlossary,
          },
          selectedGlossaryTermId: nextSelectedGlossaryTermId,
        };
      }),
    replaceRoles: (roles) =>
      set((state) => {
        const nextRoles = buildRoleState(roles);
        const nextSelectedRoleId = roles.some((role) => role.id === state.selectedRoleId)
          ? state.selectedRoleId
          : (roles[0]?.id ?? null);

        return {
          workspace: {
            ...state.workspace,
            ...nextRoles,
          },
          selectedRoleId: nextSelectedRoleId,
        };
      }),
    replaceModulesWorkspace: (modules, requirements) =>
      set((state) => {
        const nextModules = buildModuleState(modules, requirements);
        const selectedModuleId = nextModules.rootModuleIds.includes(state.selectedModuleId ?? '')
          ? state.selectedModuleId
          : (nextModules.rootModuleIds[0] ?? null);
        const focusedSubmoduleId =
          state.focusedSubmoduleId && Object.hasOwn(nextModules.modulesById, state.focusedSubmoduleId)
            ? state.focusedSubmoduleId
            : selectedModuleId
              ? (nextModules.modulesById[selectedModuleId].childIds[0] ?? selectedModuleId)
              : null;
        const selectedRequirementId =
          state.selectedRequirementId && Object.hasOwn(nextModules.requirementsById, state.selectedRequirementId)
            ? state.selectedRequirementId
            : getFirstRequirementIdForModule(
                {
                  ...state.workspace,
                  ...nextModules,
                },
                focusedSubmoduleId,
              );

        return {
          workspace: {
            ...state.workspace,
            ...nextModules,
          },
          selectedModuleId,
          focusedSubmoduleId,
          selectedRequirementId,
        };
      }),
    replaceBusinessRequirements: (businessRequirements) =>
      set((state) => {
        const nextBusinessRequirements = buildBusinessRequirementState(businessRequirements);
        const nextSelectedBusinessRequirementId = businessRequirements.some(
          (requirement) => requirement.id === state.selectedBusinessRequirementId,
        )
          ? state.selectedBusinessRequirementId
          : (businessRequirements[0]?.id ?? null);

        return {
          workspace: {
            ...state.workspace,
            ...nextBusinessRequirements,
          },
          selectedBusinessRequirementId: nextSelectedBusinessRequirementId,
        };
      }),
    setBusinessRequirementCatalogs: (businessRequirementCatalogs) =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          businessRequirementCatalogs,
        },
      })),
    setRequirementSetQualityAnalysis: (requirementSetQualityAnalysis) =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          requirementSetQualityAnalysis,
          requirementSetQualityAnalysesByScopeKey: requirementSetQualityAnalysis
            ? {
                ...state.workspace.requirementSetQualityAnalysesByScopeKey,
                [requirementSetQualityAnalysis.scopeKey]: requirementSetQualityAnalysis,
              }
            : state.workspace.requirementSetQualityAnalysesByScopeKey,
        },
      })),
    upsertRequirementSetQualityAnalysis: (requirementSetQualityAnalysis) =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          requirementSetQualityAnalysis:
            requirementSetQualityAnalysis.scopeType === 'PROJECT'
              ? requirementSetQualityAnalysis
              : state.workspace.requirementSetQualityAnalysis,
          requirementSetQualityAnalysesByScopeKey: {
            ...state.workspace.requirementSetQualityAnalysesByScopeKey,
            [requirementSetQualityAnalysis.scopeKey]: requirementSetQualityAnalysis,
          },
        },
      })),
    replaceRequirementSetQualityAnalyses: (analyses) =>
      set((state) => {
        const requirementSetQualityAnalysesByScopeKey = Object.fromEntries(
          analyses.map((analysis) => [analysis.scopeKey, analysis]),
        );

        return {
          workspace: {
            ...state.workspace,
            requirementSetQualityAnalysis:
              analyses.find((analysis) => analysis.scopeType === 'PROJECT') ??
              state.workspace.requirementSetQualityAnalysis,
            requirementSetQualityAnalysesByScopeKey,
          },
        };
      }),
    upsertGlossaryTerm: (term) =>
      set((state) => {
        const exists = Boolean(state.workspace.glossaryTermsById[term.id]);
        const glossaryOrder = exists ? state.workspace.glossaryOrder : [...state.workspace.glossaryOrder, term.id];

        return {
          workspace: {
            ...state.workspace,
            glossaryTermsById: {
              ...state.workspace.glossaryTermsById,
              [term.id]: term,
            },
            glossaryOrder,
          },
          selectedGlossaryTermId: term.id,
        };
      }),
    removeGlossaryTerm: (glossaryTermId) =>
      set((state) => {
        const glossaryTermsById = { ...state.workspace.glossaryTermsById };
        delete glossaryTermsById[glossaryTermId];

        const glossaryOrder = state.workspace.glossaryOrder.filter((id) => id !== glossaryTermId);
        const selectedGlossaryTermId =
          state.selectedGlossaryTermId === glossaryTermId ? (glossaryOrder[0] ?? null) : state.selectedGlossaryTermId;

        return {
          workspace: {
            ...state.workspace,
            glossaryTermsById,
            glossaryOrder,
          },
          selectedGlossaryTermId,
        };
      }),
    upsertRole: (role) =>
      set((state) => {
        const exists = Boolean(state.workspace.rolesById[role.id]);
        const roleOrder = exists ? state.workspace.roleOrder : [...state.workspace.roleOrder, role.id];

        return {
          workspace: {
            ...state.workspace,
            rolesById: {
              ...state.workspace.rolesById,
              [role.id]: role,
            },
            roleOrder,
          },
          selectedRoleId: role.id,
        };
      }),
    removeRole: (roleId) =>
      set((state) => {
        const rolesById = { ...state.workspace.rolesById };
        delete rolesById[roleId];

        const roleOrder = state.workspace.roleOrder.filter((id) => id !== roleId);
        const selectedRoleId = state.selectedRoleId === roleId ? (roleOrder[0] ?? null) : state.selectedRoleId;

        return {
          workspace: {
            ...state.workspace,
            rolesById,
            roleOrder,
          },
          selectedRoleId,
        };
      }),
    upsertModule: (module) =>
      set((state) => {
        const exists = Boolean(state.workspace.modulesById[module.id]);
        const previousModule = state.workspace.modulesById[module.id];
        const modulesById = {
          ...state.workspace.modulesById,
          [module.id]: {
            ...previousModule,
            ...module,
          },
        };

        if (module.parentId) {
          if (
            Object.hasOwn(modulesById, module.parentId) &&
            !modulesById[module.parentId].childIds.includes(module.id)
          ) {
            const parent = modulesById[module.parentId];
            modulesById[module.parentId] = {
              ...parent,
              childIds: [...parent.childIds, module.id],
            };
          }
        }

        const rootModuleIds = exists
          ? state.workspace.rootModuleIds
          : module.parentId
            ? state.workspace.rootModuleIds
            : [...state.workspace.rootModuleIds, module.id];

        return {
          workspace: {
            ...state.workspace,
            modulesById,
            rootModuleIds,
          },
          selectedModuleId: module.parentId ? module.parentId : module.id,
          focusedSubmoduleId: module.parentId ? module.id : state.focusedSubmoduleId,
        };
      }),
    removeModule: (moduleId) =>
      set((state) => {
        const modulesById = { ...state.workspace.modulesById };
        const rootModuleIds = state.workspace.rootModuleIds.filter((id) => id !== moduleId);
        if (!Object.hasOwn(modulesById, moduleId)) {
          return state;
        }

        const deletedModule = modulesById[moduleId];
        delete modulesById[moduleId];
        if (deletedModule.parentId && Object.hasOwn(modulesById, deletedModule.parentId)) {
          modulesById[deletedModule.parentId] = {
            ...modulesById[deletedModule.parentId],
            childIds: modulesById[deletedModule.parentId].childIds.filter((childId) => childId !== moduleId),
          };
        }

        return {
          workspace: {
            ...state.workspace,
            modulesById,
            rootModuleIds,
          },
          selectedModuleId: state.selectedModuleId === moduleId ? (rootModuleIds[0] ?? null) : state.selectedModuleId,
          focusedSubmoduleId: state.focusedSubmoduleId === moduleId ? null : state.focusedSubmoduleId,
        };
      }),
    upsertRequirement: (requirement) =>
      set((state) => {
        const hasPreviousRequirement = Object.hasOwn(state.workspace.requirementsById, requirement.id);
        const previousRequirement = state.workspace.requirementsById[requirement.id];
        const nextRequirement = withRequirementQuality(requirement);
        const requirementsById = {
          ...state.workspace.requirementsById,
          [requirement.id]: nextRequirement,
        };
        const modulesById = { ...state.workspace.modulesById };

        if (!hasPreviousRequirement) {
          if (
            Object.hasOwn(modulesById, requirement.submoduleId) &&
            !modulesById[requirement.submoduleId].requirementIds.includes(requirement.id)
          ) {
            const targetModule = modulesById[requirement.submoduleId];
            modulesById[requirement.submoduleId] = {
              ...targetModule,
              requirementIds: [...targetModule.requirementIds, requirement.id],
              requirementCount: targetModule.requirementCount + 1,
            };
          }
        } else if (previousRequirement.submoduleId !== requirement.submoduleId) {
          const previousModule = modulesById[previousRequirement.submoduleId];
          if (Object.hasOwn(modulesById, previousRequirement.submoduleId)) {
            modulesById[previousRequirement.submoduleId] = {
              ...previousModule,
              requirementIds: previousModule.requirementIds.filter((id) => id !== requirement.id),
              requirementCount: Math.max(previousModule.requirementCount - 1, 0),
            };
          }

          if (
            Object.hasOwn(modulesById, requirement.submoduleId) &&
            !modulesById[requirement.submoduleId].requirementIds.includes(requirement.id)
          ) {
            const targetModule = modulesById[requirement.submoduleId];
            modulesById[requirement.submoduleId] = {
              ...targetModule,
              requirementIds: [...targetModule.requirementIds, requirement.id],
              requirementCount: targetModule.requirementCount + 1,
            };
          }
        }

        const previousParentId = hasPreviousRequirement ? previousRequirement.parentRequirementId : null;
        const nextParentId = requirement.parentRequirementId;
        if (
          previousParentId &&
          previousParentId !== nextParentId &&
          Object.hasOwn(requirementsById, previousParentId)
        ) {
          requirementsById[previousParentId] = withRequirementQuality({
            ...requirementsById[previousParentId],
            childRequirementIds: requirementsById[previousParentId].childRequirementIds.filter(
              (id) => id !== requirement.id,
            ),
          });
        }

        if (nextParentId && previousParentId !== nextParentId && Object.hasOwn(requirementsById, nextParentId)) {
          requirementsById[nextParentId] = withRequirementQuality({
            ...requirementsById[nextParentId],
            childRequirementIds: Array.from(
              new Set([...requirementsById[nextParentId].childRequirementIds, requirement.id]),
            ),
          });
        }

        return {
          workspace: {
            ...state.workspace,
            modulesById,
            requirementsById,
          },
          selectedRequirementId: !hasPreviousRequirement ? requirement.id : state.selectedRequirementId,
        };
      }),
    removeRequirement: (requirementId) =>
      set((state) => {
        if (!Object.hasOwn(state.workspace.requirementsById, requirementId)) {
          return state;
        }

        const existingRequirement = state.workspace.requirementsById[requirementId];

        const requirementsById = { ...state.workspace.requirementsById };
        delete requirementsById[requirementId];

        const modulesById = { ...state.workspace.modulesById };
        const targetModule = modulesById[existingRequirement.submoduleId];
        if (Object.hasOwn(modulesById, existingRequirement.submoduleId)) {
          modulesById[existingRequirement.submoduleId] = {
            ...targetModule,
            requirementIds: targetModule.requirementIds.filter((id) => id !== requirementId),
            requirementCount: Math.max(targetModule.requirementCount - 1, 0),
          };
        }

        if (
          existingRequirement.parentRequirementId &&
          Object.hasOwn(requirementsById, existingRequirement.parentRequirementId)
        ) {
          requirementsById[existingRequirement.parentRequirementId] = withRequirementQuality({
            ...requirementsById[existingRequirement.parentRequirementId],
            childRequirementIds: requirementsById[existingRequirement.parentRequirementId].childRequirementIds.filter(
              (id) => id !== requirementId,
            ),
          });
        }

        Object.keys(requirementsById).forEach((id) => {
          const requirement = requirementsById[id];
          const nextRelations = requirement.relations.filter(
            (relation) => relation.relatedRequirementId !== requirementId,
          );
          const nextRelatedRequirementIds = requirement.relatedRequirementIds.filter(
            (relatedId) => relatedId !== requirementId,
          );
          const nextChildRequirementIds = requirement.childRequirementIds.filter(
            (childId) => childId !== requirementId,
          );
          const nextParentRequirementId =
            requirement.parentRequirementId === requirementId ? null : requirement.parentRequirementId;

          if (
            nextRelations.length !== requirement.relations.length ||
            nextRelatedRequirementIds.length !== requirement.relatedRequirementIds.length ||
            nextChildRequirementIds.length !== requirement.childRequirementIds.length ||
            nextParentRequirementId !== requirement.parentRequirementId
          ) {
            requirementsById[id] = withRequirementQuality({
              ...requirement,
              parentRequirementId: nextParentRequirementId,
              childRequirementIds: nextChildRequirementIds,
              relatedRequirementIds: nextRelatedRequirementIds,
              relations: nextRelations,
            });
          }
        });

        const nextSelectedRequirementId =
          state.selectedRequirementId === requirementId
            ? getFirstRequirementIdForModule(
                {
                  ...state.workspace,
                  modulesById,
                  requirementsById,
                },
                state.focusedSubmoduleId,
              )
            : state.selectedRequirementId;

        return {
          workspace: {
            ...state.workspace,
            modulesById,
            requirementsById,
          },
          selectedRequirementId: nextSelectedRequirementId,
          openedRequirementId: state.openedRequirementId === requirementId ? null : state.openedRequirementId,
          rightPanelTab: state.openedRequirementId === requirementId ? 'editor' : state.rightPanelTab,
        };
      }),
    upsertBusinessRequirement: (businessRequirement) =>
      set((state) => {
        const exists = Boolean(state.workspace.businessRequirementsById[businessRequirement.id]);
        const businessRequirementOrder = exists
          ? state.workspace.businessRequirementOrder
          : [...state.workspace.businessRequirementOrder, businessRequirement.id];

        return {
          workspace: {
            ...state.workspace,
            businessRequirementsById: {
              ...state.workspace.businessRequirementsById,
              [businessRequirement.id]: businessRequirement,
            },
            businessRequirementOrder,
          },
          selectedBusinessRequirementId: businessRequirement.id,
        };
      }),
    removeBusinessRequirement: (businessRequirementId) =>
      set((state) => {
        const businessRequirementsById = { ...state.workspace.businessRequirementsById };
        delete businessRequirementsById[businessRequirementId];

        const businessRequirementOrder = state.workspace.businessRequirementOrder.filter(
          (id) => id !== businessRequirementId,
        );
        const selectedBusinessRequirementId =
          state.selectedBusinessRequirementId === businessRequirementId
            ? (businessRequirementOrder[0] ?? null)
            : state.selectedBusinessRequirementId;

        return {
          workspace: {
            ...state.workspace,
            businessRequirementsById,
            businessRequirementOrder,
          },
          selectedBusinessRequirementId,
        };
      }),
    replaceOverview: (overview) =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          overview,
        },
      })),
    updateOverviewBasics: (patch) =>
      set((state) => ({
        workspace: {
          ...state.workspace,
          overview: {
            ...state.workspace.overview,
            ...patch,
          },
        },
      })),
    upsertOverviewListItem: (list, item) =>
      set((state) => {
        const { overview } = state.workspace;
        switch (list) {
          case 'objectives':
            return {
              workspace: {
                ...state.workspace,
                overview: {
                  ...overview,
                  objectives: upsertTextLines(overview.objectives, item as ProjectOverviewTextLine),
                },
              },
            };
          case 'assumptions':
            return {
              workspace: {
                ...state.workspace,
                overview: {
                  ...overview,
                  assumptions: upsertTextLines(overview.assumptions, item as ProjectOverviewTextLine),
                },
              },
            };
          case 'dependencies':
            return {
              workspace: {
                ...state.workspace,
                overview: {
                  ...overview,
                  dependencies: upsertTextLines(overview.dependencies, item as ProjectOverviewTextLine),
                },
              },
            };
          case 'restrictions':
            return {
              workspace: {
                ...state.workspace,
                overview: {
                  ...overview,
                  restrictions: upsertTextLines(overview.restrictions, item as ProjectOverviewTextLine),
                },
              },
            };
          case 'scopeIncluded':
            return {
              workspace: {
                ...state.workspace,
                overview: {
                  ...overview,
                  scopeIncluded: upsertScopeLines(overview.scopeIncluded, item as ProjectOverviewScopeLine),
                },
              },
            };
          case 'scopeExcluded':
            return {
              workspace: {
                ...state.workspace,
                overview: {
                  ...overview,
                  scopeExcluded: upsertScopeLines(overview.scopeExcluded, item as ProjectOverviewScopeLine),
                },
              },
            };
          case 'stakeholders':
            return {
              workspace: {
                ...state.workspace,
                overview: {
                  ...overview,
                  stakeholders: upsertStakeholderLines(overview.stakeholders, item as ProjectOverviewStakeholderLine),
                },
              },
            };
          default:
            return state;
        }
      }),
    removeOverviewListItem: (list, id) =>
      set((state) => {
        const { overview } = state.workspace;
        const filterOut = <T extends { id: string }>(rows: T[]) => rows.filter((row) => row.id !== id);

        switch (list) {
          case 'objectives':
            return {
              workspace: {
                ...state.workspace,
                overview: { ...overview, objectives: filterOut(overview.objectives) },
              },
            };
          case 'assumptions':
            return {
              workspace: {
                ...state.workspace,
                overview: { ...overview, assumptions: filterOut(overview.assumptions) },
              },
            };
          case 'dependencies':
            return {
              workspace: {
                ...state.workspace,
                overview: { ...overview, dependencies: filterOut(overview.dependencies) },
              },
            };
          case 'restrictions':
            return {
              workspace: {
                ...state.workspace,
                overview: { ...overview, restrictions: filterOut(overview.restrictions) },
              },
            };
          case 'scopeIncluded':
            return {
              workspace: {
                ...state.workspace,
                overview: { ...overview, scopeIncluded: filterOut(overview.scopeIncluded) },
              },
            };
          case 'scopeExcluded':
            return {
              workspace: {
                ...state.workspace,
                overview: { ...overview, scopeExcluded: filterOut(overview.scopeExcluded) },
              },
            };
          case 'stakeholders':
            return {
              workspace: {
                ...state.workspace,
                overview: { ...overview, stakeholders: filterOut(overview.stakeholders) },
              },
            };
          default:
            return state;
        }
      }),
    sendAssistantMessage: (message) =>
      set((state) => {
        const trimmedMessage = message.trim();
        if (!trimmedMessage) {
          return state;
        }

        const reply = createAssistantDemoReply(
          trimmedMessage,
          state.workspace,
          state.openedRequirementId ?? state.selectedRequirementId,
        );
        const proposalIds = reply.proposals.map((proposal) => proposal.id);

        return {
          assistantThread: [
            ...state.assistantThread,
            {
              id: `assistant-user-${state.assistantThread.length + 1}`,
              role: 'user',
              content: trimmedMessage,
              timestamp: 'Ahora',
            },
            {
              id: `assistant-reply-${state.assistantThread.length + 2}`,
              role: 'assistant',
              content: reply.content,
              timestamp: 'Ahora',
              proposalIds: proposalIds.length > 0 ? proposalIds : undefined,
            },
          ],
          assistantPendingProposals: [...state.assistantPendingProposals, ...reply.proposals],
        };
      }),
    applyProposal: (proposalId) =>
      set((state) => {
        const proposal = state.assistantPendingProposals.find((candidate) => candidate.id === proposalId);

        if (!proposal) {
          return state;
        }

        return {
          workspace: applyWorkspaceOperations(state.workspace, proposal.operations),
          assistantPendingProposals: state.assistantPendingProposals.filter((candidate) => candidate.id !== proposalId),
          lastAppliedBatch: {
            workspace: structuredClone(state.workspace),
            proposals: [proposal],
          },
        };
      }),
    rejectProposal: (proposalId) =>
      set((state) => ({
        assistantPendingProposals: state.assistantPendingProposals.filter((candidate) => candidate.id !== proposalId),
      })),
    applyAllProposals: () =>
      set((state) => {
        if (state.assistantPendingProposals.length === 0) {
          return state;
        }

        return {
          workspace: applyWorkspaceOperations(
            state.workspace,
            state.assistantPendingProposals.flatMap((proposal) => proposal.operations),
          ),
          assistantPendingProposals: [],
          lastAppliedBatch: {
            workspace: structuredClone(state.workspace),
            proposals: structuredClone(state.assistantPendingProposals),
          },
        };
      }),
    undoLastBatch: () =>
      set((state) => {
        if (!state.lastAppliedBatch) {
          return state;
        }

        return {
          workspace: state.lastAppliedBatch.workspace,
          assistantPendingProposals: [...state.lastAppliedBatch.proposals, ...state.assistantPendingProposals],
          lastAppliedBatch: null,
        };
      }),
  }));
}
