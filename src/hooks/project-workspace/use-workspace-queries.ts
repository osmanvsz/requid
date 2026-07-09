'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  getBusinessRequirementCatalogsFn,
  getProjectAssistantStateFn,
  getProjectBusinessRequirementsWorkspaceFn,
  getProjectFn,
  getProjectGlossaryFn,
  getProjectModulesWorkspaceFn,
  getProjectOverviewFn,
  getRequirementHistoryFn,
  getProjectRolesFn,
} from '#/server/fn/projects.fn';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import { useWorkspaceSync } from '#/hooks/project-workspace/use-workspace-sync';
import type {
  BusinessRequirementCatalogs,
  ProjectBusinessRequirementRecord,
  ProjectGlossaryTermRecord,
  ProjectModuleNode,
  ProjectOverviewRecord,
  ProjectRequirementRecord,
  ProjectRequirementSetQualityRecord,
  ProjectRoleRecord,
  ProjectWorkspaceData,
  RequirementAiSuggestionRecord,
  RequirementDifficulty,
  RequirementLevel,
  RequirementPriority,
  RequirementRelationRecord,
  RequirementRelationType,
  RequirementRisk,
  RequirementStatus,
  RequirementType,
} from '#/components/project-workspace/types';

function toIsoDateString(value: Date | string | null) {
  if (!value) {
    return null;
  }

  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function getErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof Error)) {
    return fallback;
  }

  const message = error.message.trim();
  if (!message) {
    return fallback;
  }

  const exposesInternalDetails =
    /\bat\s+\S+\s+\(/.test(message) ||
    message.includes('\n') ||
    message.includes('PrismaClient') ||
    message.includes('TRPCError') ||
    message.includes('Error:') ||
    /^[A-Z_]+:/.test(message);

  return exposesInternalDetails ? fallback : message;
}

export function mapGlossaryTerm(record: { id: string; term: string; definition: string }): ProjectGlossaryTermRecord {
  return {
    id: record.id,
    term: record.term,
    definition: record.definition,
  };
}

export function mapRole(record: { id: string; name: string; objective: string }): ProjectRoleRecord {
  return {
    id: record.id,
    name: record.name,
    objective: record.objective,
  };
}

export function mapModule(record: {
  id: string;
  parentId: string | null;
  name: string;
  description: string | null;
  sortOrder: number;
  childIds: string[];
  requirementCount: number;
}): ProjectModuleNode {
  return {
    id: record.id,
    parentId: record.parentId,
    name: record.name,
    description: record.description ?? '',
    sortOrder: record.sortOrder,
    childIds: record.childIds,
    requirementIds: [],
    requirementCount: record.requirementCount,
  };
}

export function mapRequirement(record: {
  id: string;
  code: string;
  title: string;
  description: string;
  moduleId: string;
  parentModuleId: string | null;
  type: string;
  level: string;
  priority: string;
  risk: string;
  difficulty: string;
  state: string;
  version: number;
  derivedFromBusinessRequirementId: string | null;
  parentRequirementId: string | null;
  childRequirementIds: string[];
  relatedRequirementIds: string[];
  relations: Array<
    Omit<RequirementRelationRecord, 'type'> & {
      type: string;
    }
  >;
  acceptanceCriteria: Array<{
    id: string;
    code: string;
    text: string;
  }>;
  justification: string;
  qualityStatus: {
    verified: boolean;
    issues: string[];
    summary: string;
    score: number | null;
    state: 'pending' | 'ready' | 'outdated' | 'failed';
  };
  qualityAnalysis: {
    status: 'READY' | 'FAILED' | 'NOT_EVALUABLE';
    overallScore: number | null;
    isPassing: boolean | null;
    summary: string | null;
    updatedAt: Date | null;
    isStale: boolean;
    attributes: Array<{
      attribute:
        | 'NECESSARY'
        | 'APPROPRIATE'
        | 'UNAMBIGUOUS'
        | 'COMPLETE'
        | 'SINGULAR'
        | 'FEASIBLE'
        | 'VERIFIABLE'
        | 'CORRECT'
        | 'CONFORMING';
      score: number;
      passed: boolean;
      message: string;
      reason: string | null;
      recommendation: string | null;
      sortOrder: number;
    }>;
  } | null;
  aiSuggestions: Array<
    Omit<RequirementAiSuggestionRecord, 'kind' | 'details' | 'createdAt' | 'updatedAt'> & {
      kind: string;
      details: unknown;
      createdAt: Date | string;
      updatedAt: Date | string;
    }
  >;
  historySummary: string;
}): ProjectRequirementRecord {
  const submoduleId = record.moduleId;
  const rootModuleId = record.parentModuleId ?? record.moduleId;

  return {
    id: record.id,
    code: record.code,
    title: record.title,
    text: record.description,
    moduleId: rootModuleId,
    submoduleId,
    type: record.type as RequirementType,
    level: record.level as RequirementLevel,
    priority: record.priority as RequirementPriority,
    risk: record.risk as RequirementRisk,
    difficulty: record.difficulty as RequirementDifficulty,
    status: record.state as RequirementStatus,
    version: record.version,
    derivedFromBusinessRequirementId: record.derivedFromBusinessRequirementId,
    parentRequirementId: record.parentRequirementId,
    childRequirementIds: record.childRequirementIds,
    relatedRequirementIds: record.relatedRequirementIds,
    relations: record.relations.map((relation) => ({
      ...relation,
      type: relation.type as RequirementRelationType,
    })),
    acceptanceCriteria: record.acceptanceCriteria,
    justification: record.justification,
    qualityStatus: record.qualityStatus,
    qualityAnalysis: record.qualityAnalysis
      ? {
          ...record.qualityAnalysis,
          updatedAt: record.qualityAnalysis.updatedAt ? new Date(record.qualityAnalysis.updatedAt).toISOString() : null,
        }
      : null,
    aiSuggestions: record.aiSuggestions.map((suggestion) => ({
      ...suggestion,
      kind: suggestion.kind as RequirementAiSuggestionRecord['kind'],
      details:
        suggestion.details && typeof suggestion.details === 'object' && !Array.isArray(suggestion.details)
          ? (suggestion.details as Record<string, unknown>)
          : null,
      createdAt: new Date(suggestion.createdAt).toISOString(),
      updatedAt: new Date(suggestion.updatedAt).toISOString(),
    })),
    historySummary: record.historySummary,
  };
}

export function mapModulesWorkspace(data: Awaited<ReturnType<typeof getProjectModulesWorkspaceFn>>) {
  const requirements = data.requirements.map(mapRequirement);
  const requirementsByModuleId = new Map<string, string[]>();

  requirements.forEach((requirement) => {
    const next = requirementsByModuleId.get(requirement.submoduleId) ?? [];
    next.push(requirement.id);
    requirementsByModuleId.set(requirement.submoduleId, next);
  });

  const modules = data.modules.map((module) => ({
    ...mapModule(module),
    requirementIds: requirementsByModuleId.get(module.id) ?? [],
  }));

  return {
    modules,
    requirements,
  };
}

export type ServerBusinessRequirement = Awaited<
  ReturnType<typeof getProjectBusinessRequirementsWorkspaceFn>
>['businessRequirements'][number];

export function mapBusinessRequirement(
  record: Omit<ServerBusinessRequirement, 'createdAt' | 'updatedAt'> & {
    createdAt: Date | string;
    updatedAt: Date | string;
  },
): ProjectBusinessRequirementRecord {
  return {
    id: record.id,
    code: record.code,
    title: record.title,
    description: record.description,
    text: record.description,
    version: record.version,
    priority: record.priority,
    risk: record.risk,
    state: record.state,
    categoryId: record.categoryId,
    categoryLabel: record.categoryLabel,
    sourceTypeId: record.sourceTypeId,
    sourceTypeLabel: record.sourceTypeLabel,
    scopeAreaIds: record.scopeAreaIds,
    scopeLabels: record.scopeLabels,
    derivedRequirementIds: record.derivedRequirementSummaries.map((summary) => summary.id),
    derivedRequirementSummaries: record.derivedRequirementSummaries,
    qualityAnalysis: {
      ...record.qualityAnalysis,
      updatedAt: toIsoDateString(record.qualityAnalysis.updatedAt),
    },
    createdAt: toIsoDateString(record.createdAt),
    updatedAt: toIsoDateString(record.updatedAt),
  };
}

export function mapRequirementSetQualityAnalysis(
  analysis: {
    id: string;
    scopeType: 'PROJECT' | 'BUSINESS_REQUIREMENTS' | 'MODULE';
    scopeKey: string;
    moduleId: string | null;
    status: 'READY' | 'FAILED' | 'NOT_EVALUABLE';
    overallScore: number | null;
    isPassing: boolean | null;
    summary: string | null;
    updatedAt: Date | string | null;
    attributes: Array<{
      attribute: 'COMPLETE' | 'CONSISTENT' | 'FEASIBLE' | 'COMPREHENSIBLE' | 'ABLE_TO_BE_VALIDATED';
      score: number;
      passed: boolean;
      message: string;
      sortOrder: number;
    }>;
  } | null,
): ProjectRequirementSetQualityRecord | null {
  if (!analysis) {
    return null;
  }

  return {
    ...analysis,
    updatedAt: toIsoDateString(analysis.updatedAt),
  };
}

export function mapRequirementSetQualityAnalyses(
  analyses: Array<NonNullable<Parameters<typeof mapRequirementSetQualityAnalysis>[0]>> | null | undefined,
): ProjectRequirementSetQualityRecord[] {
  return (analyses ?? [])
    .map((analysis) => mapRequirementSetQualityAnalysis(analysis))
    .filter((analysis): analysis is ProjectRequirementSetQualityRecord => Boolean(analysis));
}

export function mapBusinessRequirementCatalogs(
  catalogs: Awaited<ReturnType<typeof getBusinessRequirementCatalogsFn>>,
): BusinessRequirementCatalogs {
  return catalogs;
}

export function projectQueryKey(projectId: string) {
  return ['project-workspace', projectId, 'project'] as const;
}

export function glossaryQueryKey(projectId: string) {
  return ['project-workspace', projectId, 'glossary'] as const;
}

export function roleQueryKey(projectId: string) {
  return ['project-workspace', projectId, 'roles'] as const;
}

export function modulesWorkspaceQueryKey(projectId: string) {
  return ['project-workspace', projectId, 'modules'] as const;
}

export function requirementHistoryQueryKey(projectId: string, requirementId: string | null) {
  return ['project-workspace', projectId, 'requirement-history', requirementId] as const;
}

export function businessRequirementsWorkspaceQueryKey(projectId: string) {
  return ['project-workspace', projectId, 'business-requirements'] as const;
}

export function businessRequirementCatalogsQueryKey(projectId: string) {
  return ['project-workspace', projectId, 'business-requirement-catalogs'] as const;
}

export function overviewQueryKey(projectId: string) {
  return ['project-workspace', projectId, 'overview'] as const;
}

export function assistantQueryKey(projectId: string) {
  return ['project-workspace', projectId, 'assistant'] as const;
}

export function projectInitialDataStatusQueryKey(projectId: string) {
  return ['project-workspace', projectId, 'initial-data-status'] as const;
}

export function initialDataWorkspaceQueryKeys(projectId: string) {
  return [
    projectQueryKey(projectId),
    glossaryQueryKey(projectId),
    roleQueryKey(projectId),
    modulesWorkspaceQueryKey(projectId),
    businessRequirementsWorkspaceQueryKey(projectId),
    businessRequirementCatalogsQueryKey(projectId),
    overviewQueryKey(projectId),
  ];
}

export function mapProjectOverview(data: Awaited<ReturnType<typeof getProjectOverviewFn>>): ProjectOverviewRecord {
  return {
    description: data.description,
    problemStatement: data.problemStatement,
    status: data.status,
    language: data.language,
    projectTypeId: data.projectTypeId,
    objectives: data.objectives,
    assumptions: data.assumptions,
    dependencies: data.dependencies,
    restrictions: data.restrictions,
    scopeIncluded: data.scopeIncluded,
    scopeExcluded: data.scopeExcluded,
    stakeholders: data.stakeholders,
    projectTypes: data.projectTypes,
  };
}

export function useProjectQuery(projectId: string) {
  return useQuery({
    queryKey: projectQueryKey(projectId),
    queryFn: () => getProjectFn({ data: { projectId } }),
  });
}

export function useProjectGlossaryQuery(projectId: string) {
  return useQuery({
    queryKey: glossaryQueryKey(projectId),
    queryFn: () => getProjectGlossaryFn({ data: { projectId } }),
  });
}

export function useProjectRolesQuery(projectId: string) {
  return useQuery({
    queryKey: roleQueryKey(projectId),
    queryFn: () => getProjectRolesFn({ data: { projectId } }),
  });
}

export function useProjectModulesWorkspaceQuery(projectId: string) {
  return useQuery({
    queryKey: modulesWorkspaceQueryKey(projectId),
    queryFn: () => getProjectModulesWorkspaceFn({ data: { projectId } }),
  });
}

export function useRequirementHistoryQuery(projectId: string, requirementId: string | null, open: boolean) {
  return useQuery({
    queryKey: requirementHistoryQueryKey(projectId, requirementId),
    queryFn: () => {
      if (!requirementId) {
        return Promise.resolve([]);
      }
      return getRequirementHistoryFn({ data: { projectId, requirementId } });
    },
    enabled: open && Boolean(requirementId),
  });
}

export function useProjectBusinessRequirementsWorkspaceQuery(projectId: string) {
  return useQuery({
    queryKey: businessRequirementsWorkspaceQueryKey(projectId),
    queryFn: () => getProjectBusinessRequirementsWorkspaceFn({ data: { projectId } }),
  });
}

export function useBusinessRequirementCatalogsQuery(projectId: string) {
  return useQuery({
    queryKey: businessRequirementCatalogsQueryKey(projectId),
    queryFn: () => getBusinessRequirementCatalogsFn({ data: { projectId } }),
  });
}

export function useProjectOverviewQuery(projectId: string) {
  return useQuery({
    queryKey: overviewQueryKey(projectId),
    queryFn: () => getProjectOverviewFn({ data: { projectId } }),
  });
}

export function useProjectAssistantStateQuery(projectId: string) {
  return useQuery({
    queryKey: assistantQueryKey(projectId),
    queryFn: () => getProjectAssistantStateFn({ data: { projectId } }),
  });
}

function computeInitials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return (parts[0]?.[0] ?? '?').toUpperCase();
  return ((parts[0]?.[0] ?? '') + (parts[parts.length - 1]?.[0] ?? '')).toUpperCase();
}

function buildInitialWorkspaceData(data: {
  project: Awaited<ReturnType<typeof getProjectFn>>;
  modulesData: Awaited<ReturnType<typeof getProjectModulesWorkspaceFn>>;
  businessRequirementsData: Awaited<ReturnType<typeof getProjectBusinessRequirementsWorkspaceFn>>;
  catalogsData: Awaited<ReturnType<typeof getBusinessRequirementCatalogsFn>>;
  rolesData: Awaited<ReturnType<typeof getProjectRolesFn>>;
  glossaryData: Awaited<ReturnType<typeof getProjectGlossaryFn>>;
  overviewData: Awaited<ReturnType<typeof getProjectOverviewFn>>;
}): ProjectWorkspaceData {
  const { project, modulesData, businessRequirementsData, catalogsData, rolesData, glossaryData, overviewData } = data;

  const { modules, requirements } = mapModulesWorkspace(modulesData);
  const modulesById = Object.fromEntries(modules.map((m) => [m.id, m]));
  const rootModuleIds = modules
    .filter((m) => m.parentId == null)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((m) => m.id);

  const requirementsById = Object.fromEntries(requirements.map((r) => [r.id, r]));

  const businessRequirements = businessRequirementsData.businessRequirements.map(mapBusinessRequirement);
  const businessRequirementsById = Object.fromEntries(businessRequirements.map((br) => [br.id, br]));
  const businessRequirementOrder = businessRequirements.map((br) => br.id);

  const roles = rolesData.map(mapRole);
  const rolesById = Object.fromEntries(roles.map((r) => [r.id, r]));
  const roleOrder = roles.map((r) => r.id);

  const glossaryTerms = glossaryData.map(mapGlossaryTerm);
  const glossaryTermsById = Object.fromEntries(glossaryTerms.map((t) => [t.id, t]));
  const glossaryOrder = glossaryTerms.map((t) => t.id);

  const defaultModuleId = rootModuleIds[0] ?? null;
  const defaultSubmoduleId = defaultModuleId ? (modulesById[defaultModuleId].childIds[0] ?? defaultModuleId) : null;
  const defaultRequirementId = defaultSubmoduleId ? (modulesById[defaultSubmoduleId].requirementIds[0] ?? null) : null;

  const requirementSetQualityAnalysis = mapRequirementSetQualityAnalysis(
    businessRequirementsData.requirementSetQualityAnalysis,
  );
  const requirementSetQualityAnalyses = mapRequirementSetQualityAnalyses(
    businessRequirementsData.requirementSetQualityAnalyses,
  );

  return {
    project: {
      id: project.id,
      name: project.name,
      brandName: 'Requid',
      ownerName: project.owner.name ?? 'Sin propietario',
      ownerInitials: computeInitials(project.owner.name),
      ownerImageUrl: project.owner.imageUrl,
    },
    overview: mapProjectOverview(overviewData),
    modulesById,
    rootModuleIds,
    requirementsById,
    businessRequirementsById,
    businessRequirementOrder,
    businessRequirementCatalogs: mapBusinessRequirementCatalogs(catalogsData),
    requirementSetQualityAnalysis,
    requirementSetQualityAnalysesByScopeKey: Object.fromEntries(
      requirementSetQualityAnalyses.map((analysis) => [analysis.scopeKey, analysis]),
    ),
    rolesById,
    roleOrder,
    glossaryTermsById,
    glossaryOrder,
    assistantThread: [],
    assistantProposals: [],
    defaultModuleId,
    defaultSubmoduleId,
    defaultRequirementId,
  };
}

export function useWorkspaceBootstrap(projectId: string): {
  workspace: ProjectWorkspaceData | null;
  progress: number;
  error: Error | null;
} {
  const projectQuery = useProjectQuery(projectId);
  const glossaryQuery = useProjectGlossaryQuery(projectId);
  const rolesQuery = useProjectRolesQuery(projectId);
  const modulesQuery = useProjectModulesWorkspaceQuery(projectId);
  const businessRequirementsQuery = useProjectBusinessRequirementsWorkspaceQuery(projectId);
  const businessRequirementCatalogsQuery = useBusinessRequirementCatalogsQuery(projectId);
  const overviewQuery = useProjectOverviewQuery(projectId);

  const queries = [
    projectQuery,
    glossaryQuery,
    rolesQuery,
    modulesQuery,
    businessRequirementsQuery,
    businessRequirementCatalogsQuery,
    overviewQuery,
  ];

  const errorQuery = queries.find((q) => q.isError);
  const error = errorQuery?.error instanceof Error ? errorQuery.error : null;

  const loadedCount = queries.filter((q) => q.data !== undefined).length;
  const progress = Math.round((loadedCount / queries.length) * 100);

  const workspace = useMemo(() => {
    if (
      !projectQuery.data ||
      !glossaryQuery.data ||
      !rolesQuery.data ||
      !modulesQuery.data ||
      !businessRequirementsQuery.data ||
      !businessRequirementCatalogsQuery.data ||
      !overviewQuery.data
    ) {
      return null;
    }

    return buildInitialWorkspaceData({
      project: projectQuery.data,
      modulesData: modulesQuery.data,
      businessRequirementsData: businessRequirementsQuery.data,
      catalogsData: businessRequirementCatalogsQuery.data,
      rolesData: rolesQuery.data,
      glossaryData: glossaryQuery.data,
      overviewData: overviewQuery.data,
    });
  }, [
    projectQuery.data,
    glossaryQuery.data,
    rolesQuery.data,
    modulesQuery.data,
    businessRequirementsQuery.data,
    businessRequirementCatalogsQuery.data,
    overviewQuery.data,
  ]);

  return { workspace, progress, error };
}

export function usePersistedWorkspaceSections(projectId: string) {
  const { hasPendingInScope } = useWorkspaceSync();
  const glossaryQuery = useProjectGlossaryQuery(projectId);
  const rolesQuery = useProjectRolesQuery(projectId);
  const modulesQuery = useProjectModulesWorkspaceQuery(projectId);
  const businessRequirementsQuery = useProjectBusinessRequirementsWorkspaceQuery(projectId);
  const businessRequirementCatalogsQuery = useBusinessRequirementCatalogsQuery(projectId);
  const overviewQuery = useProjectOverviewQuery(projectId);
  const replaceGlossaryTerms = useProjectWorkspaceStore((state) => state.replaceGlossaryTerms);
  const replaceRoles = useProjectWorkspaceStore((state) => state.replaceRoles);
  const replaceModulesWorkspace = useProjectWorkspaceStore((state) => state.replaceModulesWorkspace);
  const replaceBusinessRequirements = useProjectWorkspaceStore((state) => state.replaceBusinessRequirements);
  const setBusinessRequirementCatalogs = useProjectWorkspaceStore((state) => state.setBusinessRequirementCatalogs);
  const setRequirementSetQualityAnalysis = useProjectWorkspaceStore((state) => state.setRequirementSetQualityAnalysis);
  const replaceRequirementSetQualityAnalyses = useProjectWorkspaceStore(
    (state) => state.replaceRequirementSetQualityAnalyses,
  );
  const replaceOverview = useProjectWorkspaceStore((state) => state.replaceOverview);
  const lastAppliedGlossaryRef = useRef<unknown>(null);
  const lastAppliedOverviewRef = useRef<unknown>(null);
  const lastAppliedRolesRef = useRef<unknown>(null);
  const lastAppliedModulesRef = useRef<unknown>(null);
  const lastAppliedBusinessRequirementsRef = useRef<unknown>(null);

  useEffect(() => {
    if (!glossaryQuery.data || hasPendingInScope('glossary')) {
      return;
    }
    if (lastAppliedGlossaryRef.current === glossaryQuery.data) {
      return;
    }

    lastAppliedGlossaryRef.current = glossaryQuery.data;
    replaceGlossaryTerms(glossaryQuery.data.map(mapGlossaryTerm));
  }, [glossaryQuery.data, hasPendingInScope, replaceGlossaryTerms]);

  useEffect(() => {
    if (!overviewQuery.data || hasPendingInScope('overview')) {
      return;
    }
    if (lastAppliedOverviewRef.current === overviewQuery.data) {
      return;
    }

    lastAppliedOverviewRef.current = overviewQuery.data;
    replaceOverview(mapProjectOverview(overviewQuery.data));
  }, [hasPendingInScope, overviewQuery.data, replaceOverview]);

  useEffect(() => {
    if (!rolesQuery.data || hasPendingInScope('roles')) {
      return;
    }
    if (lastAppliedRolesRef.current === rolesQuery.data) {
      return;
    }

    lastAppliedRolesRef.current = rolesQuery.data;
    replaceRoles(rolesQuery.data.map(mapRole));
  }, [hasPendingInScope, replaceRoles, rolesQuery.data]);

  useEffect(() => {
    if (!modulesQuery.data || hasPendingInScope('modules')) {
      return;
    }
    if (lastAppliedModulesRef.current === modulesQuery.data) {
      return;
    }

    lastAppliedModulesRef.current = modulesQuery.data;
    const workspace = mapModulesWorkspace(modulesQuery.data);
    replaceModulesWorkspace(workspace.modules, workspace.requirements);
    replaceRequirementSetQualityAnalyses(
      mapRequirementSetQualityAnalyses(modulesQuery.data.requirementSetQualityAnalyses),
    );
  }, [hasPendingInScope, modulesQuery.data, replaceModulesWorkspace, replaceRequirementSetQualityAnalyses]);

  useEffect(() => {
    if (!businessRequirementsQuery.data || hasPendingInScope('businessRequirements')) {
      return;
    }
    if (lastAppliedBusinessRequirementsRef.current === businessRequirementsQuery.data) {
      return;
    }

    lastAppliedBusinessRequirementsRef.current = businessRequirementsQuery.data;
    replaceBusinessRequirements(businessRequirementsQuery.data.businessRequirements.map(mapBusinessRequirement));
    setRequirementSetQualityAnalysis(
      mapRequirementSetQualityAnalysis(businessRequirementsQuery.data.requirementSetQualityAnalysis),
    );
    replaceRequirementSetQualityAnalyses(
      mapRequirementSetQualityAnalyses(businessRequirementsQuery.data.requirementSetQualityAnalyses),
    );
  }, [
    businessRequirementsQuery.data,
    hasPendingInScope,
    replaceBusinessRequirements,
    replaceRequirementSetQualityAnalyses,
    setRequirementSetQualityAnalysis,
  ]);

  useEffect(() => {
    if (!businessRequirementCatalogsQuery.data) {
      return;
    }

    setBusinessRequirementCatalogs(mapBusinessRequirementCatalogs(businessRequirementCatalogsQuery.data));
  }, [businessRequirementCatalogsQuery.data, setBusinessRequirementCatalogs]);

  return {
    glossaryQuery,
    rolesQuery,
    modulesQuery,
    businessRequirementsQuery,
    businessRequirementCatalogsQuery,
    overviewQuery,
  };
}
