import { buildRequirementQualityStatus } from '#/lib/requirements';

import type {
  ProjectBusinessRequirementRecord,
  ProjectGlossaryTermRecord,
  ProjectModuleNode,
  ProjectOverviewScopeLine,
  ProjectOverviewStakeholderLine,
  ProjectOverviewTextLine,
  ProjectRequirementRecord,
  ProjectRoleRecord,
  ProjectWorkspaceData,
} from '#/components/project-workspace/types';
import type { WorkspaceState } from './types';

export function isRootModuleId(workspace: ProjectWorkspaceData, moduleId: string) {
  return workspace.modulesById[moduleId].parentId == null;
}

export function getInitialState(workspace: ProjectWorkspaceData): WorkspaceState {
  return {
    workspace,
    sidebarOpen: true,
    activeSection: 'module',
    selectedModuleId: workspace.defaultModuleId,
    focusedSubmoduleId: workspace.defaultSubmoduleId,
    selectedRequirementId: workspace.defaultRequirementId,
    openedRequirementId: null,
    selectedGlossaryTermId: null,
    selectedRoleId: null,
    selectedBusinessRequirementId: null,
    // selectedGlossaryTermId: workspace.glossaryOrder[0] ?? null,
    // selectedRoleId: workspace.roleOrder[0] ?? null,
    // selectedBusinessRequirementId: workspace.businessRequirementOrder[0] ?? null,
    rightPanelTab: 'editor',
    expandedModuleIds: workspace.defaultModuleId ? [workspace.defaultModuleId] : [],
    assistantThread: workspace.assistantThread,
    assistantPendingProposals: workspace.assistantProposals,
    lastAppliedBatch: null,
  };
}

export function buildGlossaryState(terms: ProjectGlossaryTermRecord[]) {
  return {
    glossaryTermsById: Object.fromEntries(terms.map((term) => [term.id, term])),
    glossaryOrder: terms.map((term) => term.id),
  };
}

export function buildRoleState(roles: ProjectRoleRecord[]) {
  return {
    rolesById: Object.fromEntries(roles.map((role) => [role.id, role])),
    roleOrder: roles.map((role) => role.id),
  };
}

export function buildModuleState(modules: ProjectModuleNode[], requirements: ProjectRequirementRecord[]) {
  const modulesById = Object.fromEntries(modules.map((module) => [module.id, module]));
  const rootModuleIds = modules
    .filter((module) => module.parentId == null)
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .map((module) => module.id);

  return {
    modulesById,
    rootModuleIds,
    requirementsById: Object.fromEntries(
      requirements.map((requirement) => [requirement.id, withRequirementQuality(requirement)]),
    ),
  };
}

export function withRequirementQuality(requirement: ProjectRequirementRecord): ProjectRequirementRecord {
  return {
    ...requirement,
    qualityStatus: buildRequirementQualityStatus({
      description: requirement.text,
      acceptanceCriteria: requirement.acceptanceCriteria,
      justification: requirement.justification,
      qualityAnalysis: requirement.qualityAnalysis,
    }),
  };
}

export function buildBusinessRequirementState(businessRequirements: ProjectBusinessRequirementRecord[]) {
  return {
    businessRequirementsById: Object.fromEntries(
      businessRequirements.map((requirement) => [requirement.id, requirement]),
    ),
    businessRequirementOrder: businessRequirements.map((requirement) => requirement.id),
  };
}

export function upsertTextLines(
  lines: ProjectOverviewTextLine[],
  item: ProjectOverviewTextLine,
): ProjectOverviewTextLine[] {
  const next = lines.some((x) => x.id === item.id) ? lines.map((x) => (x.id === item.id ? item : x)) : [...lines, item];
  return next.sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

export function upsertScopeLines(
  lines: ProjectOverviewScopeLine[],
  item: ProjectOverviewScopeLine,
): ProjectOverviewScopeLine[] {
  const next = lines.some((x) => x.id === item.id) ? lines.map((x) => (x.id === item.id ? item : x)) : [...lines, item];
  return next.sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

export function upsertStakeholderLines(
  lines: ProjectOverviewStakeholderLine[],
  item: ProjectOverviewStakeholderLine,
): ProjectOverviewStakeholderLine[] {
  const next = lines.some((x) => x.id === item.id) ? lines.map((x) => (x.id === item.id ? item : x)) : [...lines, item];
  return next.sort((a, b) => a.name.localeCompare(b.name));
}

export function getFirstRequirementIdForModule(workspace: ProjectWorkspaceData, moduleId: string | null) {
  if (!moduleId) {
    return null;
  }

  if (!Object.hasOwn(workspace.modulesById, moduleId)) {
    return null;
  }

  const moduleNode = workspace.modulesById[moduleId];

  if (moduleNode.requirementIds.length > 0) {
    return moduleNode.requirementIds[0] ?? null;
  }

  for (const childId of moduleNode.childIds) {
    const childRequirementId = Object.hasOwn(workspace.modulesById, childId)
      ? (workspace.modulesById[childId].requirementIds[0] ?? null)
      : null;
    if (childRequirementId) {
      return childRequirementId;
    }
  }

  return null;
}
