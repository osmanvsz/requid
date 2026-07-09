import type {
  ProjectBusinessRequirementRecord,
  ProjectGlossaryTermRecord,
  ProjectModuleNode,
  ProjectRequirementRecord,
  ProjectRoleRecord,
} from '#/components/project-workspace/types';

export const workspaceSyncKeys = {
  project: () => 'project',
  requirement: (requirementId: string) => `requirement:${requirementId}`,
  acceptanceCriterion: (criterionId: string) => `acceptance-criterion:${criterionId}`,
  businessRequirement: (businessRequirementId: string) => `business-requirement:${businessRequirementId}`,
  module: (moduleId: string) => `module:${moduleId}`,
  glossaryTerm: (termId: string) => `glossary-term:${termId}`,
  role: (roleId: string) => `role:${roleId}`,
  overviewBasics: () => 'overview:basics',
  overviewTextLine: (list: OverviewTextListName, itemId: string) => `overview:${list}:${itemId}`,
  overviewScopeLine: (scopeAreaId: string) => `overview:scope:${scopeAreaId}`,
  overviewStakeholder: (stakeholderId: string) => `overview:stakeholder:${stakeholderId}`,
} as const;

export type WorkspaceSyncScope = 'project' | 'modules' | 'businessRequirements' | 'glossary' | 'roles' | 'overview';
export type EntitySyncStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict';
export type OverviewTextListName = 'objectives' | 'assumptions' | 'dependencies' | 'restrictions';

export type RequirementUpdateDraft = Pick<
  ProjectRequirementRecord,
  | 'title'
  | 'text'
  | 'type'
  | 'level'
  | 'priority'
  | 'risk'
  | 'difficulty'
  | 'status'
  | 'derivedFromBusinessRequirementId'
  | 'parentRequirementId'
  | 'justification'
>;

export type BusinessRequirementUpdateDraft = Pick<
  ProjectBusinessRequirementRecord,
  'title' | 'description' | 'priority' | 'risk' | 'categoryId' | 'sourceTypeId' | 'scopeAreaIds' | 'state'
>;

export type WorkspaceSyncOperation =
  | {
      type: 'project.update';
      name: string;
    }
  | {
      type: 'requirement.update';
      requirementId: string;
      baseVersion: number;
      input: RequirementUpdateDraft;
    }
  | {
      type: 'acceptanceCriterion.update';
      requirementId: string;
      criterionId: string;
      text: string;
    }
  | {
      type: 'businessRequirement.update';
      businessRequirementId: string;
      baseVersion: number;
      input: BusinessRequirementUpdateDraft;
    }
  | {
      type: 'module.update';
      moduleId: string;
      input: Pick<ProjectModuleNode, 'name' | 'description'>;
    }
  | {
      type: 'glossaryTerm.update';
      glossaryTermId: string;
      input: Pick<ProjectGlossaryTermRecord, 'term' | 'definition'>;
    }
  | {
      type: 'role.update';
      roleId: string;
      input: Pick<ProjectRoleRecord, 'name' | 'objective'>;
    }
  | {
      type: 'overviewBasics.update';
      input: {
        description: string;
        problemStatement: string;
        projectTypeId: string;
      };
    }
  | {
      type: 'overviewTextLine.update';
      list: OverviewTextListName;
      itemId: string;
      text: string;
      sortOrder: number;
    }
  | {
      type: 'overviewScopeLine.update';
      list: 'scopeIncluded' | 'scopeExcluded';
      scopeAreaId: string;
      description: string;
      sortOrder: number;
    }
  | {
      type: 'overviewStakeholder.update';
      stakeholderId: string;
      name: string;
      description: string | null;
    };

export type WorkspaceSyncEntry = {
  id: string;
  projectId: string;
  entityKey: string;
  scope: WorkspaceSyncScope;
  operation: WorkspaceSyncOperation;
  signature: string;
  updatedAt: number;
};

export type WorkspaceSyncEntryMap = Record<string, WorkspaceSyncEntry | undefined>;

export type EntitySyncState = {
  status: EntitySyncStatus;
  error: string | null;
  updatedAt: number;
};

export type WorkspaceSyncSummary = {
  status: EntitySyncStatus;
  pendingCount: number;
  savingCount: number;
  errorCount: number;
  conflictCount: number;
  lastSavedAt: number | null;
  online: boolean;
};

export type EnqueueInput = {
  entityKey: string;
  scope: WorkspaceSyncScope;
  operation: WorkspaceSyncOperation;
  debounceMs?: number;
};

export type WorkspaceSyncContextValue = {
  enqueueChange: (input: EnqueueInput) => void;
  flushEntity: (entityKey: string) => Promise<void>;
  flushAll: () => Promise<void>;
  getEntityState: (entityKey: string) => EntitySyncState;
  hasPendingInScope: (scope: WorkspaceSyncScope) => boolean;
  summary: WorkspaceSyncSummary;
};

export const idleEntityState: EntitySyncState = {
  status: 'idle',
  error: null,
  updatedAt: 0,
};
