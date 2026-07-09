export type WorkspaceSection = 'overview' | 'module' | 'glossary' | 'roles' | 'businessRequirements';

export type RightPanelTab = 'editor' | 'assistant';

export type RequirementType = 'Funcional' | 'No funcional' | 'Interfaz' | 'Datos' | 'Restricción' | 'Otro';
export type RequirementLevel = 'Negocio' | 'Usuario' | 'Sistema' | 'Software';
export type RequirementPriority = 'Baja' | 'Media' | 'Alta' | 'Crítica';
export type RequirementRisk = 'Bajo' | 'Medio' | 'Alto';
export type RequirementDifficulty = 'Fácil' | 'Media' | 'Alta';
export type RequirementStatus = 'Propuesto' | 'En revisión' | 'Validado' | 'Rechazado';
export type RequirementRelationType = 'RELATES_TO' | 'DEPENDS_ON' | 'CONFLICTS_WITH' | 'DUPLICATES' | 'REFINES';

export type QualityAnalysisStatus = 'READY' | 'FAILED' | 'NOT_EVALUABLE';
export type BusinessRequirementState = 'PROPOSED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';

export type BusinessRequirementQualityAttributeName =
  | 'NECESSARY'
  | 'APPROPRIATE'
  | 'UNAMBIGUOUS'
  | 'COMPLETE'
  | 'SINGULAR'
  | 'FEASIBLE'
  | 'VALIDATABLE'
  | 'CORRECT'
  | 'CONFORMING';

export type RequirementQualityAttributeName =
  | 'NECESSARY'
  | 'APPROPRIATE'
  | 'UNAMBIGUOUS'
  | 'COMPLETE'
  | 'SINGULAR'
  | 'FEASIBLE'
  | 'VERIFIABLE'
  | 'CORRECT'
  | 'CONFORMING';

export type RequirementSetQualityAttributeName =
  | 'COMPLETE'
  | 'CONSISTENT'
  | 'FEASIBLE'
  | 'COMPREHENSIBLE'
  | 'ABLE_TO_BE_VALIDATED';

export interface AcceptanceCriterionRecord {
  id: string;
  code: string;
  text: string;
}

export interface RequirementQualityStatus {
  verified: boolean;
  issues: string[];
  summary: string;
  score: number | null;
  state: 'pending' | 'ready' | 'outdated' | 'failed' | 'not-evaluable';
}

export interface RequirementQualityAttributeRecord {
  attribute: RequirementQualityAttributeName;
  score: number;
  passed: boolean;
  message: string;
  reason: string | null;
  recommendation: string | null;
  sortOrder: number;
}

export interface RequirementRelationRecord {
  id: string;
  type: RequirementRelationType;
  direction: 'outgoing' | 'incoming';
  sourceRequirementId: string;
  targetRequirementId: string;
  relatedRequirementId: string;
  relatedRequirementCode: string | null;
  relatedRequirementTitle: string | null;
  relatedRequirementDescription: string;
}

export interface RequirementQualityRecord {
  status: QualityAnalysisStatus;
  overallScore: number | null;
  isPassing: boolean | null;
  summary: string | null;
  updatedAt: string | null;
  isStale: boolean;
  attributes: RequirementQualityAttributeRecord[];
}

export type RequirementAiSuggestionKind = 'RELATION' | 'GROUPING';

export interface RequirementAiSuggestionRecord {
  id: string;
  kind: RequirementAiSuggestionKind;
  status: 'PENDING' | 'DISMISSED' | string;
  title: string | null;
  message: string;
  fingerprint: string;
  details: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectRequirementRecord {
  id: string;
  code: string;
  title: string;
  text: string;
  moduleId: string;
  submoduleId: string;
  type: RequirementType;
  level: RequirementLevel;
  priority: RequirementPriority;
  risk: RequirementRisk;
  difficulty: RequirementDifficulty;
  status: RequirementStatus;
  version: number;
  derivedFromBusinessRequirementId: string | null;
  parentRequirementId: string | null;
  childRequirementIds: string[];
  relatedRequirementIds: string[];
  relations: RequirementRelationRecord[];
  acceptanceCriteria: AcceptanceCriterionRecord[];
  justification: string;
  qualityStatus: RequirementQualityStatus;
  qualityAnalysis: RequirementQualityRecord | null;
  aiSuggestions: RequirementAiSuggestionRecord[];
  historySummary: string;
}

export interface BusinessRequirementQualityAttributeRecord {
  attribute: BusinessRequirementQualityAttributeName;
  score: number;
  passed: boolean;
  message: string;
  sortOrder: number;
}

export interface BusinessRequirementQualityRecord {
  status: QualityAnalysisStatus;
  overallScore: number | null;
  isPassing: boolean | null;
  summary: string | null;
  updatedAt: string | null;
  attributes: BusinessRequirementQualityAttributeRecord[];
}

export interface ProjectRequirementSetQualityAttributeRecord {
  attribute: RequirementSetQualityAttributeName;
  score: number;
  passed: boolean;
  message: string;
  sortOrder: number;
}

export interface ProjectRequirementSetQualityRecord {
  id: string;
  scopeType: RequirementSetQualityScopeType;
  scopeKey: string;
  moduleId: string | null;
  status: QualityAnalysisStatus;
  overallScore: number | null;
  isPassing: boolean | null;
  summary: string | null;
  updatedAt: string | null;
  attributes: ProjectRequirementSetQualityAttributeRecord[];
}

export type RequirementSetQualityScopeType = 'PROJECT' | 'BUSINESS_REQUIREMENTS' | 'MODULE';

export type RequirementSetQualityScope =
  | { scopeType: 'PROJECT'; moduleId?: null }
  | { scopeType: 'BUSINESS_REQUIREMENTS'; moduleId?: null }
  | { scopeType: 'MODULE'; moduleId: string };

export interface ProjectBusinessRequirementRecord {
  id: string;
  code: string;
  title: string | null;
  description: string;
  text: string;
  version: number;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | null;
  risk: 'LOW' | 'MEDIUM' | 'HIGH' | null;
  state: BusinessRequirementState;
  categoryId: string | null;
  categoryLabel: string | null;
  sourceTypeId: string | null;
  sourceTypeLabel: string | null;
  scopeAreaIds: string[];
  scopeLabels: string[];
  derivedRequirementIds: string[];
  derivedRequirementSummaries: Array<{
    id: string;
    code: string | null;
    title: string | null;
    description: string;
    moduleId: string | null;
    moduleName: string | null;
  }>;
  qualityAnalysis: BusinessRequirementQualityRecord;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ProjectRoleRecord {
  id: string;
  name: string;
  objective: string;
}

export interface ProjectGlossaryTermRecord {
  id: string;
  term: string;
  definition: string;
}

export interface ProjectModuleNode {
  id: string;
  name: string;
  description: string;
  parentId: string | null;
  sortOrder: number;
  childIds: string[];
  requirementIds: string[];
  requirementCount: number;
}

export interface ProjectWorkspaceProject {
  id: string;
  name: string;
  brandName: string;
  ownerName: string;
  ownerInitials: string;
  ownerImageUrl: string | null;
}

export interface BusinessRequirementCatalogOption {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sortOrder: number;
}

export interface BusinessRequirementScopeAreaOption {
  id: string;
  description: string;
  kind: 'INCLUDED' | 'EXCLUDED';
  sortOrder: number;
}

export interface BusinessRequirementCatalogs {
  categories: BusinessRequirementCatalogOption[];
  sourceTypes: BusinessRequirementCatalogOption[];
  scopeAreas: BusinessRequirementScopeAreaOption[];
  states: Array<{
    value: BusinessRequirementState;
    label: string;
  }>;
}

export type ProjectStatusLabel = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

export interface ProjectOverviewTextLine {
  id: string;
  text: string;
  sortOrder: number;
}

export interface ProjectOverviewScopeLine {
  id: string;
  description: string;
  sortOrder: number;
}

export interface ProjectOverviewStakeholderLine {
  id: string;
  name: string;
  description: string | null;
}

export interface ProjectOverviewRecord {
  description: string;
  problemStatement: string;
  status: ProjectStatusLabel;
  language: {
    id: string;
    name: string;
    nativeName: string;
  };
  projectTypeId: string;
  objectives: ProjectOverviewTextLine[];
  assumptions: ProjectOverviewTextLine[];
  dependencies: ProjectOverviewTextLine[];
  restrictions: ProjectOverviewTextLine[];
  scopeIncluded: ProjectOverviewScopeLine[];
  scopeExcluded: ProjectOverviewScopeLine[];
  stakeholders: ProjectOverviewStakeholderLine[];
  projectTypes: Array<{ id: string; name: string }>;
}

export type OverviewListKey =
  | 'objectives'
  | 'assumptions'
  | 'dependencies'
  | 'restrictions'
  | 'scopeIncluded'
  | 'scopeExcluded'
  | 'stakeholders';

export type WorkspacePatchOperation =
  | {
      type: 'update-project-name';
      value: string;
    }
  | {
      type: 'update-module';
      moduleId: string;
      patch: Partial<Pick<ProjectModuleNode, 'name' | 'description'>>;
    }
  | {
      type: 'update-requirement';
      requirementId: string;
      patch: Partial<
        Pick<
          ProjectRequirementRecord,
          | 'title'
          | 'text'
          | 'type'
          | 'level'
          | 'priority'
          | 'risk'
          | 'difficulty'
          | 'status'
          | 'version'
          | 'derivedFromBusinessRequirementId'
          | 'parentRequirementId'
          | 'justification'
        >
      >;
    }
  | {
      type: 'append-acceptance-criterion';
      requirementId: string;
      criterion: AcceptanceCriterionRecord;
    }
  | {
      type: 'create-child-requirement';
      requirement: ProjectRequirementRecord;
    }
  | {
      type: 'update-business-requirement';
      businessRequirementId: string;
      patch: Partial<
        Pick<
          ProjectBusinessRequirementRecord,
          | 'title'
          | 'description'
          | 'text'
          | 'state'
          | 'categoryId'
          | 'categoryLabel'
          | 'sourceTypeId'
          | 'sourceTypeLabel'
          | 'scopeAreaIds'
          | 'scopeLabels'
        >
      >;
    }
  | {
      type: 'update-role';
      roleId: string;
      patch: Partial<Pick<ProjectRoleRecord, 'name' | 'objective'>>;
    }
  | {
      type: 'update-glossary-term';
      glossaryTermId: string;
      patch: Partial<Pick<ProjectGlossaryTermRecord, 'term' | 'definition'>>;
    };

export interface AssistantProposal {
  id: string;
  title: string;
  description: string;
  operations: WorkspacePatchOperation[];
}

export interface AssistantThreadMessage {
  id: string;
  role: 'assistant' | 'user';
  content: string;
  timestamp: string;
  proposalIds?: string[];
}

export interface ProjectWorkspaceData {
  project: ProjectWorkspaceProject;
  overview: ProjectOverviewRecord;
  modulesById: Record<string, ProjectModuleNode>;
  rootModuleIds: string[];
  requirementsById: Record<string, ProjectRequirementRecord>;
  businessRequirementsById: Record<string, ProjectBusinessRequirementRecord>;
  businessRequirementOrder: string[];
  businessRequirementCatalogs: BusinessRequirementCatalogs;
  requirementSetQualityAnalysis: ProjectRequirementSetQualityRecord | null;
  requirementSetQualityAnalysesByScopeKey: Partial<Record<string, ProjectRequirementSetQualityRecord>>;
  rolesById: Record<string, ProjectRoleRecord>;
  roleOrder: string[];
  glossaryTermsById: Record<string, ProjectGlossaryTermRecord>;
  glossaryOrder: string[];
  assistantThread: AssistantThreadMessage[];
  assistantProposals: AssistantProposal[];
  defaultModuleId: string | null;
  defaultSubmoduleId: string | null;
  defaultRequirementId: string | null;
}

export type WorkspaceSearchResultKind = 'requirement' | 'module' | 'businessRequirement' | 'role' | 'glossary';

export interface WorkspaceSearchResult {
  id: string;
  kind: WorkspaceSearchResultKind;
  entityId: string;
  title: string;
  description: string;
  keywords: string;
  score: number;
  badges: string[];
  moduleId?: string;
  submoduleId?: string;
}

export interface WorkspaceSearchIndex {
  query: string;
  matchedModuleIds: Set<string>;
  matchedRequirementIds: Set<string>;
  matchedRoleIds: Set<string>;
  matchedGlossaryIds: Set<string>;
  matchedBusinessRequirementIds: Set<string>;
  results: WorkspaceSearchResult[];
  counts: {
    modules: number;
    requirements: number;
    roles: number;
    glossary: number;
    businessRequirements: number;
  };
}
