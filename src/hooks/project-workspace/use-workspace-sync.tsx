'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import {
  renameProjectFn,
  updateBusinessRequirementFn,
  updateGlossaryTermFn,
  updateProjectAssumptionItemFn,
  updateProjectDependencyItemFn,
  updateProjectModuleFn,
  updateProjectObjectiveItemFn,
  updateProjectOverviewBasicsFn,
  updateProjectOverviewStakeholderFn,
  updateProjectRequirementFn,
  updateProjectRestrictionItemFn,
  updateProjectRoleFn,
  updateProjectScopeAreaItemFn,
  updateRequirementAcceptanceCriterionFn,
} from '#/server/fn/projects.fn';
import {
  deleteOutboxEntry,
  outboxId,
  readProjectEntries,
  saveOutboxEntry,
  serializeOperation,
} from '#/lib/project-workspace/sync-outbox';
import { readJsonSseEvents } from '#/lib/sse';
import { idleEntityState } from '#/lib/project-workspace/sync-types';
import type {
  EntitySyncState,
  EntitySyncStatus,
  EnqueueInput,
  WorkspaceSyncContextValue,
  WorkspaceSyncEntry,
  WorkspaceSyncEntryMap,
  WorkspaceSyncScope,
  WorkspaceSyncSummary,
} from '#/lib/project-workspace/sync-types';
import { useProjectWorkspaceStore } from '#/hooks/project-workspace/use-project-workspace-store';
import type {
  ProjectBusinessRequirementRecord,
  ProjectGlossaryTermRecord,
  ProjectOverviewScopeLine,
  ProjectOverviewStakeholderLine,
  ProjectOverviewTextLine,
  ProjectRequirementRecord,
  ProjectRequirementSetQualityRecord,
  ProjectRoleRecord,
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

const DEFAULT_DEBOUNCE_MS = 700;
const QUALITY_REEVALUATION_DELAY_MS = 10_000;

const WorkspaceSyncContext = createContext<WorkspaceSyncContextValue | null>(null);

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'No se pudo guardar el cambio.';
}

function isConflictError(error: unknown) {
  return error instanceof Error && error.message.startsWith('CONFLICT:');
}

function toIsoDateString(value: Date | string | null) {
  if (!value) {
    return null;
  }

  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapGlossaryTerm(record: { id: string; term: string; definition: string }): ProjectGlossaryTermRecord {
  return {
    id: record.id,
    term: record.term,
    definition: record.definition,
  };
}

function mapRole(record: { id: string; name: string; objective: string }): ProjectRoleRecord {
  return {
    id: record.id,
    name: record.name,
    objective: record.objective,
  };
}

function mapRequirement(record: {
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
    state: 'pending' | 'ready' | 'outdated' | 'failed' | 'not-evaluable';
  };
  qualityAnalysis:
    | (Omit<NonNullable<ProjectRequirementRecord['qualityAnalysis']>, 'updatedAt'> & {
        updatedAt: Date | string | null;
      })
    | null;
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

type ServerBusinessRequirement = Omit<
  Awaited<ReturnType<typeof updateBusinessRequirementFn>>['businessRequirement'],
  'createdAt' | 'updatedAt'
> & {
  createdAt: Date | string;
  updatedAt: Date | string;
};

function mapBusinessRequirement(record: ServerBusinessRequirement): ProjectBusinessRequirementRecord {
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
      updatedAt: record.qualityAnalysis.updatedAt ? new Date(record.qualityAnalysis.updatedAt).toISOString() : null,
    },
    createdAt: toIsoDateString(record.createdAt),
    updatedAt: toIsoDateString(record.updatedAt),
  };
}

function mapRequirementSetQualityAnalysis(
  analysis: Awaited<ReturnType<typeof updateBusinessRequirementFn>>['requirementSetQualityAnalysis'],
): ProjectRequirementSetQualityRecord | null {
  if (!analysis) {
    return null;
  }

  return {
    ...analysis,
    updatedAt: analysis.updatedAt ? new Date(analysis.updatedAt).toISOString() : null,
  };
}

type QualityStreamEventData = {
  requirement?: Parameters<typeof mapRequirement>[0];
  businessRequirement?: ServerBusinessRequirement;
  message?: string;
};

async function parseStreamErrorResponse(response: Response, fallback: string) {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? fallback;
  } catch {
    return fallback;
  }
}

function startAutosyncRequirementQualityStream(input: {
  projectId: string;
  requirementId: string;
  upsertRequirement: (requirement: ProjectRequirementRecord) => void;
}) {
  void startAutosyncQualityStream({
    projectId: input.projectId,
    target: 'requirement',
    requirementId: input.requirementId,
    upsertRequirement: input.upsertRequirement,
  }).catch((error: unknown) => {
    toast.warning(getErrorMessage(error));
  });
}

function startAutosyncBusinessRequirementQualityStream(input: {
  projectId: string;
  businessRequirementId: string;
  upsertBusinessRequirement: (businessRequirement: ProjectBusinessRequirementRecord) => void;
}) {
  void startAutosyncQualityStream({
    projectId: input.projectId,
    target: 'businessRequirement',
    businessRequirementId: input.businessRequirementId,
    upsertBusinessRequirement: input.upsertBusinessRequirement,
  }).catch((error: unknown) => {
    toast.warning(getErrorMessage(error));
  });
}

async function startAutosyncQualityStream(input: {
  projectId: string;
  target: 'requirement' | 'businessRequirement';
  requirementId?: string;
  businessRequirementId?: string;
  upsertRequirement?: (requirement: ProjectRequirementRecord) => void;
  upsertBusinessRequirement?: (businessRequirement: ProjectBusinessRequirementRecord) => void;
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
        generateTitle: false,
        analyzeQuality: true,
        suggestStructure: false,
      }),
    },
  );

  if (!response.ok) {
    throw new Error(await parseStreamErrorResponse(response, 'No se pudo iniciar la reevaluacion de calidad.'));
  }

  for await (const streamEvent of readJsonSseEvents(response)) {
    const data = streamEvent.data as QualityStreamEventData;

    if (streamEvent.event === 'error') {
      throw new Error(data.message ?? 'No se pudo completar la reevaluacion de calidad.');
    }

    if (streamEvent.event !== 'quality-done') {
      continue;
    }

    if (data.requirement && input.upsertRequirement) {
      input.upsertRequirement(mapRequirement(data.requirement));
    }

    if (data.businessRequirement && input.upsertBusinessRequirement) {
      input.upsertBusinessRequirement(mapBusinessRequirement(data.businessRequirement));
    }
  }
}

function withServerVersion(entry: WorkspaceSyncEntry, version: number | null): WorkspaceSyncEntry {
  if (version == null) {
    return entry;
  }

  if (entry.operation.type === 'requirement.update') {
    const operation = {
      ...entry.operation,
      baseVersion: version,
    };
    return {
      ...entry,
      operation,
      signature: serializeOperation(operation),
    };
  }

  if (entry.operation.type === 'businessRequirement.update') {
    const operation = {
      ...entry.operation,
      baseVersion: version,
    };
    return {
      ...entry,
      operation,
      signature: serializeOperation(operation),
    };
  }

  return entry;
}

export function WorkspaceSyncProvider({ children }: { children: React.ReactNode }) {
  const workspace = useProjectWorkspaceStore((state) => state.workspace);
  const updateProjectName = useProjectWorkspaceStore((state) => state.updateProjectName);
  const updateModule = useProjectWorkspaceStore((state) => state.updateModule);
  const updateRequirement = useProjectWorkspaceStore((state) => state.updateRequirement);
  const updateAcceptanceCriterion = useProjectWorkspaceStore((state) => state.updateAcceptanceCriterion);
  const updateBusinessRequirement = useProjectWorkspaceStore((state) => state.updateBusinessRequirement);
  const updateRole = useProjectWorkspaceStore((state) => state.updateRole);
  const updateGlossaryTerm = useProjectWorkspaceStore((state) => state.updateGlossaryTerm);
  const updateOverviewBasics = useProjectWorkspaceStore((state) => state.updateOverviewBasics);
  const upsertOverviewListItem = useProjectWorkspaceStore((state) => state.upsertOverviewListItem);
  const upsertRequirement = useProjectWorkspaceStore((state) => state.upsertRequirement);
  const upsertBusinessRequirement = useProjectWorkspaceStore((state) => state.upsertBusinessRequirement);
  const setRequirementSetQualityAnalysis = useProjectWorkspaceStore((state) => state.setRequirementSetQualityAnalysis);
  const upsertGlossaryTerm = useProjectWorkspaceStore((state) => state.upsertGlossaryTerm);
  const upsertRole = useProjectWorkspaceStore((state) => state.upsertRole);
  const [entries, setEntries] = useState<WorkspaceSyncEntryMap>({});
  const [entityStates, setEntityStates] = useState<Record<string, EntitySyncState>>({});
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const entriesRef = useRef(entries);
  const savingKeysRef = useRef(new Set<string>());
  const savingPromisesRef = useRef<Record<string, Promise<void> | undefined>>({});
  const timeoutRefs = useRef<Record<string, number>>({});
  const qualityTimeoutRefs = useRef<Record<string, number>>({});
  const flushEntityRef = useRef<(entityKey: string) => Promise<void>>(async () => undefined);

  const setEntriesAndRef = useCallback((updater: (previous: WorkspaceSyncEntryMap) => WorkspaceSyncEntryMap) => {
    setEntries((previous) => {
      const next = updater(previous);
      entriesRef.current = next;
      return next;
    });
  }, []);

  const setEntityState = useCallback((entityKey: string, status: EntitySyncStatus, error: string | null = null) => {
    setEntityStates((previous) => ({
      ...previous,
      [entityKey]: {
        status,
        error,
        updatedAt: Date.now(),
      },
    }));
  }, []);

  const applyLocalEntry = useCallback(
    (entry: WorkspaceSyncEntry) => {
      const { operation } = entry;

      switch (operation.type) {
        case 'project.update':
          updateProjectName(operation.name);
          break;
        case 'requirement.update':
          updateRequirement(operation.requirementId, operation.input);
          break;
        case 'acceptanceCriterion.update':
          updateAcceptanceCriterion(operation.requirementId, operation.criterionId, operation.text);
          break;
        case 'businessRequirement.update':
          updateBusinessRequirement(operation.businessRequirementId, {
            ...operation.input,
            text: operation.input.description,
            scopeLabels: workspace.businessRequirementCatalogs.scopeAreas
              .filter((scopeArea) => operation.input.scopeAreaIds.includes(scopeArea.id))
              .map((scopeArea) => scopeArea.description),
          });
          break;
        case 'module.update':
          updateModule(operation.moduleId, operation.input);
          break;
        case 'glossaryTerm.update':
          updateGlossaryTerm(operation.glossaryTermId, operation.input);
          break;
        case 'role.update':
          updateRole(operation.roleId, operation.input);
          break;
        case 'overviewBasics.update':
          updateOverviewBasics(operation.input);
          break;
        case 'overviewTextLine.update':
          upsertOverviewListItem(operation.list, {
            id: operation.itemId,
            text: operation.text,
            sortOrder: operation.sortOrder,
          } satisfies ProjectOverviewTextLine);
          break;
        case 'overviewScopeLine.update':
          upsertOverviewListItem(operation.list, {
            id: operation.scopeAreaId,
            description: operation.description,
            sortOrder: operation.sortOrder,
          } satisfies ProjectOverviewScopeLine);
          break;
        case 'overviewStakeholder.update':
          upsertOverviewListItem('stakeholders', {
            id: operation.stakeholderId,
            name: operation.name,
            description: operation.description,
          } satisfies ProjectOverviewStakeholderLine);
          break;
      }
    },
    [
      updateAcceptanceCriterion,
      updateBusinessRequirement,
      updateGlossaryTerm,
      updateModule,
      updateOverviewBasics,
      updateProjectName,
      updateRequirement,
      updateRole,
      upsertOverviewListItem,
      workspace.businessRequirementCatalogs.scopeAreas,
    ],
  );

  const scheduleRequirementQualityReevaluation = useCallback(
    (projectId: string, requirementId: string) => {
      const key = `requirement:${requirementId}`;
      const existingTimeout = qualityTimeoutRefs.current[key];
      if (existingTimeout) {
        window.clearTimeout(existingTimeout);
      }

      qualityTimeoutRefs.current[key] = window.setTimeout(() => {
        delete qualityTimeoutRefs.current[key];
        startAutosyncRequirementQualityStream({
          projectId,
          requirementId,
          upsertRequirement,
        });
      }, QUALITY_REEVALUATION_DELAY_MS);
    },
    [upsertRequirement],
  );

  const scheduleBusinessRequirementQualityReevaluation = useCallback(
    (projectId: string, businessRequirementId: string) => {
      const key = `businessRequirement:${businessRequirementId}`;
      const existingTimeout = qualityTimeoutRefs.current[key];
      if (existingTimeout) {
        window.clearTimeout(existingTimeout);
      }

      qualityTimeoutRefs.current[key] = window.setTimeout(() => {
        delete qualityTimeoutRefs.current[key];
        startAutosyncBusinessRequirementQualityStream({
          projectId,
          businessRequirementId,
          upsertBusinessRequirement,
        });
      }, QUALITY_REEVALUATION_DELAY_MS);
    },
    [upsertBusinessRequirement],
  );

  const persistEntry = useCallback(
    async (entry: WorkspaceSyncEntry): Promise<{ serverVersion: number | null }> => {
      const { operation, projectId } = entry;

      switch (operation.type) {
        case 'project.update':
          await renameProjectFn({
            data: {
              projectId,
              name: operation.name,
            },
          });
          updateProjectName(operation.name);
          return { serverVersion: null };
        case 'requirement.update': {
          const record = await updateProjectRequirementFn({
            data: {
              projectId,
              requirementId: operation.requirementId,
              baseVersion: operation.baseVersion,
              input: {
                title: operation.input.title.trim() || null,
                description: operation.input.text,
                type: operation.input.type,
                level: operation.input.level,
                priority: operation.input.priority,
                risk: operation.input.risk,
                difficulty: operation.input.difficulty,
                status: operation.input.status,
                derivedFromBusinessRequirementId: operation.input.derivedFromBusinessRequirementId,
                derivedFromRequirementId: operation.input.parentRequirementId,
                justification: operation.input.justification,
              },
            },
          });
          const requirement = mapRequirement(record);
          upsertRequirement(requirement);
          scheduleRequirementQualityReevaluation(projectId, requirement.id);
          return { serverVersion: record.version };
        }
        case 'acceptanceCriterion.update': {
          const record = await updateRequirementAcceptanceCriterionFn({
            data: {
              projectId,
              requirementId: operation.requirementId,
              criterionId: operation.criterionId,
              text: operation.text,
            },
          });
          const requirement = mapRequirement(record);
          upsertRequirement(requirement);
          scheduleRequirementQualityReevaluation(projectId, requirement.id);
          return { serverVersion: record.version };
        }
        case 'businessRequirement.update': {
          const result = await updateBusinessRequirementFn({
            data: {
              projectId,
              businessRequirementId: operation.businessRequirementId,
              baseVersion: operation.baseVersion,
              input: {
                title: operation.input.title?.trim() || null,
                description: operation.input.description,
                priority: operation.input.priority,
                risk: operation.input.risk,
                categoryId: operation.input.categoryId,
                sourceTypeId: operation.input.sourceTypeId,
                scopeAreaIds: operation.input.scopeAreaIds,
                state: operation.input.state,
              },
            },
          });
          const businessRequirement = mapBusinessRequirement(result.businessRequirement);
          upsertBusinessRequirement(businessRequirement);
          scheduleBusinessRequirementQualityReevaluation(projectId, businessRequirement.id);
          setRequirementSetQualityAnalysis(mapRequirementSetQualityAnalysis(result.requirementSetQualityAnalysis));
          return { serverVersion: result.businessRequirement.version };
        }
        case 'module.update': {
          const record = await updateProjectModuleFn({
            data: {
              projectId,
              moduleId: operation.moduleId,
              name: operation.input.name,
              description: operation.input.description,
            },
          });
          updateModule(operation.moduleId, {
            name: record.name,
            description: record.description ?? '',
          });
          return { serverVersion: null };
        }
        case 'glossaryTerm.update': {
          const record = await updateGlossaryTermFn({
            data: {
              projectId,
              glossaryTermId: operation.glossaryTermId,
              term: operation.input.term,
              definition: operation.input.definition,
            },
          });
          upsertGlossaryTerm(mapGlossaryTerm(record));
          return { serverVersion: null };
        }
        case 'role.update': {
          const record = await updateProjectRoleFn({
            data: {
              projectId,
              roleId: operation.roleId,
              name: operation.input.name,
              objective: operation.input.objective,
            },
          });
          upsertRole(mapRole(record));
          return { serverVersion: null };
        }
        case 'overviewBasics.update':
          await updateProjectOverviewBasicsFn({
            data: {
              projectId,
              description: operation.input.description,
              problemStatement: operation.input.problemStatement,
              projectTypeId: operation.input.projectTypeId,
            },
          });
          return { serverVersion: null };
        case 'overviewTextLine.update': {
          const data = { projectId, itemId: operation.itemId, text: operation.text };
          if (operation.list === 'objectives') {
            await updateProjectObjectiveItemFn({ data });
          } else if (operation.list === 'assumptions') {
            await updateProjectAssumptionItemFn({ data });
          } else if (operation.list === 'dependencies') {
            await updateProjectDependencyItemFn({ data });
          } else {
            await updateProjectRestrictionItemFn({ data });
          }
          return { serverVersion: null };
        }
        case 'overviewScopeLine.update':
          await updateProjectScopeAreaItemFn({
            data: {
              projectId,
              scopeAreaId: operation.scopeAreaId,
              description: operation.description,
            },
          });
          return { serverVersion: null };
        case 'overviewStakeholder.update':
          await updateProjectOverviewStakeholderFn({
            data: {
              projectId,
              stakeholderId: operation.stakeholderId,
              name: operation.name,
              description: operation.description ?? '',
            },
          });
          return { serverVersion: null };
      }
    },
    [
      setRequirementSetQualityAnalysis,
      scheduleBusinessRequirementQualityReevaluation,
      scheduleRequirementQualityReevaluation,
      updateModule,
      updateProjectName,
      upsertBusinessRequirement,
      upsertGlossaryTerm,
      upsertRequirement,
      upsertRole,
    ],
  );

  const flushEntityAsync = useCallback(
    (entityKey: string) => {
      const activeSave = savingPromisesRef.current[entityKey];
      if (activeSave) {
        return activeSave;
      }

      const savePromise = (async () => {
        const entry = entriesRef.current[entityKey];
        if (!entry) {
          return;
        }

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setEntityState(entityKey, 'dirty');
          return;
        }

        savingKeysRef.current.add(entityKey);
        setEntityState(entityKey, 'saving');

        try {
          const result = await persistEntry(entry);

          const latestEntry = entriesRef.current[entityKey];
          if (latestEntry && latestEntry.signature !== entry.signature) {
            const nextEntry = withServerVersion(latestEntry, result.serverVersion);
            setEntriesAndRef((previous) => ({
              ...previous,
              [entityKey]: nextEntry,
            }));
            applyLocalEntry(nextEntry);
            setEntityState(entityKey, 'dirty');
            void saveOutboxEntry(nextEntry);
            window.setTimeout(() => {
              void flushEntityRef.current(entityKey);
            }, 0);
            return;
          }

          setEntriesAndRef((previous) => {
            const next = { ...previous };
            delete next[entityKey];
            return next;
          });
          setEntityState(entityKey, 'saved');
          setLastSavedAt(Date.now());
          void deleteOutboxEntry(entry.id);
        } catch (error) {
          const message = getErrorMessage(error);
          const status = isConflictError(error) ? 'conflict' : 'error';
          setEntityState(entityKey, status, message);
          toast.error(status === 'conflict' ? 'Hay un conflicto con cambios remotos.' : message);
        } finally {
          savingKeysRef.current.delete(entityKey);
        }
      })();

      const trackedPromise = savePromise.finally(() => {
        if (savingPromisesRef.current[entityKey] === trackedPromise) {
          delete savingPromisesRef.current[entityKey];
        }
      });
      savingPromisesRef.current[entityKey] = trackedPromise;
      return trackedPromise;
    },
    [applyLocalEntry, persistEntry, setEntriesAndRef, setEntityState],
  );

  useEffect(() => {
    flushEntityRef.current = flushEntityAsync;
  }, [flushEntityAsync]);

  const scheduleFlush = useCallback((entityKey: string, delayMs: number) => {
    const existingTimeout = timeoutRefs.current[entityKey];
    if (existingTimeout) {
      window.clearTimeout(existingTimeout);
    }

    timeoutRefs.current[entityKey] = window.setTimeout(() => {
      delete timeoutRefs.current[entityKey];
      void flushEntityRef.current(entityKey);
    }, delayMs);
  }, []);

  const enqueueChange = useCallback(
    ({ entityKey, scope, operation, debounceMs = DEFAULT_DEBOUNCE_MS }: EnqueueInput) => {
      if (operation.type === 'requirement.update' || operation.type === 'acceptanceCriterion.update') {
        const key = `requirement:${operation.requirementId}`;
        const existingTimeout = qualityTimeoutRefs.current[key];
        if (existingTimeout) {
          window.clearTimeout(existingTimeout);
          delete qualityTimeoutRefs.current[key];
        }
      }

      if (operation.type === 'businessRequirement.update') {
        const key = `businessRequirement:${operation.businessRequirementId}`;
        const existingTimeout = qualityTimeoutRefs.current[key];
        if (existingTimeout) {
          window.clearTimeout(existingTimeout);
          delete qualityTimeoutRefs.current[key];
        }
      }

      const entry: WorkspaceSyncEntry = {
        id: outboxId(workspace.project.id, entityKey),
        projectId: workspace.project.id,
        entityKey,
        scope,
        operation,
        signature: serializeOperation(operation),
        updatedAt: Date.now(),
      };

      setEntriesAndRef((previous) => ({
        ...previous,
        [entityKey]: entry,
      }));
      setEntityState(entityKey, 'dirty');
      void saveOutboxEntry(entry);
      scheduleFlush(entityKey, debounceMs);
    },
    [scheduleFlush, setEntriesAndRef, setEntityState, workspace.project.id],
  );

  const flushEntity = useCallback((entityKey: string) => {
    const existingTimeout = timeoutRefs.current[entityKey];
    if (existingTimeout) {
      window.clearTimeout(existingTimeout);
      delete timeoutRefs.current[entityKey];
    }
    return flushEntityRef.current(entityKey);
  }, []);

  const flushAll = useCallback(() => {
    return Promise.all(Object.keys(entriesRef.current).map((entityKey) => flushEntity(entityKey))).then(
      () => undefined,
    );
  }, [flushEntity]);

  useEffect(() => {
    let cancelled = false;

    readProjectEntries(workspace.project.id)
      .then((storedEntries) => {
        if (cancelled || storedEntries.length === 0) {
          return;
        }

        const nextEntries = Object.fromEntries(storedEntries.map((entry) => [entry.entityKey, entry]));
        entriesRef.current = nextEntries;
        setEntries(nextEntries);
        storedEntries.forEach((entry) => {
          applyLocalEntry(entry);
          setEntityState(entry.entityKey, 'dirty');
          scheduleFlush(entry.entityKey, 250);
        });
      })
      .catch(() => {
        toast.error('No se pudieron restaurar los cambios pendientes.');
      });

    return () => {
      cancelled = true;
    };
  }, [applyLocalEntry, scheduleFlush, setEntityState, workspace.project.id]);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      void flushAll();
    };
    const handleOffline = () => setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushAll]);

  useEffect(() => {
    return () => {
      Object.values(timeoutRefs.current).forEach((timeoutId) => window.clearTimeout(timeoutId));
      Object.values(qualityTimeoutRefs.current).forEach((timeoutId) => window.clearTimeout(timeoutId));
      Object.keys(entriesRef.current).forEach((entityKey) => {
        void flushEntityRef.current(entityKey);
      });
    };
  }, []);

  const getEntityState = useCallback(
    (entityKey: string) => {
      return (
        entityStates[entityKey] ?? (entries[entityKey] ? { ...idleEntityState, status: 'dirty' } : idleEntityState)
      );
    },
    [entries, entityStates],
  );

  const hasPendingInScope = useCallback(
    (scope: WorkspaceSyncScope) => Object.values(entries).some((entry) => entry?.scope === scope),
    [entries],
  );

  const summary = useMemo<WorkspaceSyncSummary>(() => {
    const stateValues = Object.values(entityStates);
    const pendingCount = Object.values(entries).filter(Boolean).length;
    const savingCount = stateValues.filter((state) => state.status === 'saving').length;
    const errorCount = stateValues.filter((state) => state.status === 'error').length;
    const conflictCount = stateValues.filter((state) => state.status === 'conflict').length;
    const status: EntitySyncStatus = !online
      ? 'dirty'
      : conflictCount > 0
        ? 'conflict'
        : errorCount > 0
          ? 'error'
          : savingCount > 0
            ? 'saving'
            : pendingCount > 0
              ? 'dirty'
              : lastSavedAt
                ? 'saved'
                : 'idle';

    return {
      status,
      pendingCount,
      savingCount,
      errorCount,
      conflictCount,
      lastSavedAt,
      online,
    };
  }, [entries, entityStates, lastSavedAt, online]);

  const value = useMemo<WorkspaceSyncContextValue>(
    () => ({
      enqueueChange,
      flushAll,
      flushEntity,
      getEntityState,
      hasPendingInScope,
      summary,
    }),
    [enqueueChange, flushAll, flushEntity, getEntityState, hasPendingInScope, summary],
  );

  return <WorkspaceSyncContext.Provider value={value}>{children}</WorkspaceSyncContext.Provider>;
}

export function useWorkspaceSync() {
  const context = useContext(WorkspaceSyncContext);
  if (!context) {
    throw new Error('useWorkspaceSync must be used within WorkspaceSyncProvider.');
  }

  return context;
}

export { workspaceSyncKeys } from '#/lib/project-workspace/sync-types';
