import type {
  AssistantProposal,
  BusinessRequirementCatalogs,
  OverviewListKey,
  ProjectBusinessRequirementRecord,
  ProjectGlossaryTermRecord,
  ProjectModuleNode,
  ProjectOverviewRecord,
  ProjectOverviewScopeLine,
  ProjectOverviewStakeholderLine,
  ProjectOverviewTextLine,
  ProjectRequirementRecord,
  ProjectRequirementSetQualityRecord,
  ProjectRoleRecord,
  ProjectWorkspaceData,
  RightPanelTab,
  WorkspaceSection,
} from '#/components/project-workspace/types';

export type WorkspaceState = {
  workspace: ProjectWorkspaceData;
  sidebarOpen: boolean;
  activeSection: WorkspaceSection;
  selectedModuleId: string | null;
  focusedSubmoduleId: string | null;
  selectedRequirementId: string | null;
  openedRequirementId: string | null;
  selectedGlossaryTermId: string | null;
  selectedRoleId: string | null;
  selectedBusinessRequirementId: string | null;
  rightPanelTab: RightPanelTab;
  expandedModuleIds: string[];
  assistantThread: ProjectWorkspaceData['assistantThread'];
  assistantPendingProposals: AssistantProposal[];
  lastAppliedBatch: {
    workspace: ProjectWorkspaceData;
    proposals: AssistantProposal[];
  } | null;
};

export type WorkspaceActions = {
  setSidebarOpen: (open: boolean) => void;
  setActiveSection: (section: WorkspaceSection) => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  toggleExpandedModule: (moduleId: string) => void;
  setExpandedModule: (moduleId: string, expanded: boolean) => void;
  selectModule: (moduleId: string) => void;
  focusSubmodule: (moduleId: string) => void;
  selectRequirement: (requirementId: string) => void;
  openRequirementDetail: (requirementId: string) => void;
  closeRequirementDetail: () => void;
  selectGlossaryTerm: (termId: string) => void;
  selectRole: (roleId: string) => void;
  selectBusinessRequirement: (businessRequirementId: string) => void;
  updateProjectName: (name: string) => void;
  updateModule: (moduleId: string, patch: { name?: string; description?: string }) => void;
  updateRequirement: (requirementId: string, patch: Record<string, unknown>) => void;
  updateAcceptanceCriterion: (requirementId: string, criterionId: string, text: string) => void;
  appendAcceptanceCriterion: (
    requirementId: string,
    criterion: ProjectRequirementRecord['acceptanceCriteria'][number],
  ) => void;
  updateBusinessRequirement: (
    businessRequirementId: string,
    patch: Partial<
      Pick<
        ProjectBusinessRequirementRecord,
        | 'title'
        | 'description'
        | 'text'
        | 'version'
        | 'priority'
        | 'risk'
        | 'state'
        | 'categoryId'
        | 'categoryLabel'
        | 'sourceTypeId'
        | 'sourceTypeLabel'
        | 'scopeAreaIds'
        | 'scopeLabels'
      >
    >,
  ) => void;
  updateRole: (roleId: string, patch: { name?: string; objective?: string }) => void;
  updateGlossaryTerm: (glossaryTermId: string, patch: { term?: string; definition?: string }) => void;
  replaceGlossaryTerms: (terms: ProjectGlossaryTermRecord[]) => void;
  replaceRoles: (roles: ProjectRoleRecord[]) => void;
  replaceModulesWorkspace: (modules: ProjectModuleNode[], requirements: ProjectRequirementRecord[]) => void;
  replaceBusinessRequirements: (businessRequirements: ProjectBusinessRequirementRecord[]) => void;
  setBusinessRequirementCatalogs: (catalogs: BusinessRequirementCatalogs) => void;
  setRequirementSetQualityAnalysis: (requirementSetQualityAnalysis: ProjectRequirementSetQualityRecord | null) => void;
  upsertRequirementSetQualityAnalysis: (requirementSetQualityAnalysis: ProjectRequirementSetQualityRecord) => void;
  replaceRequirementSetQualityAnalyses: (analyses: ProjectRequirementSetQualityRecord[]) => void;
  upsertGlossaryTerm: (term: ProjectGlossaryTermRecord) => void;
  removeGlossaryTerm: (glossaryTermId: string) => void;
  upsertRole: (role: ProjectRoleRecord) => void;
  removeRole: (roleId: string) => void;
  upsertModule: (module: ProjectModuleNode) => void;
  removeModule: (moduleId: string) => void;
  upsertRequirement: (requirement: ProjectRequirementRecord) => void;
  removeRequirement: (requirementId: string) => void;
  upsertBusinessRequirement: (businessRequirement: ProjectBusinessRequirementRecord) => void;
  removeBusinessRequirement: (businessRequirementId: string) => void;
  replaceOverview: (overview: ProjectOverviewRecord) => void;
  updateOverviewBasics: (
    patch: Partial<Pick<ProjectOverviewRecord, 'description' | 'problemStatement' | 'projectTypeId'>>,
  ) => void;
  upsertOverviewListItem: (
    list: OverviewListKey,
    item: ProjectOverviewTextLine | ProjectOverviewScopeLine | ProjectOverviewStakeholderLine,
  ) => void;
  removeOverviewListItem: (list: OverviewListKey, id: string) => void;
  sendAssistantMessage: (message: string) => void;
  applyProposal: (proposalId: string) => void;
  rejectProposal: (proposalId: string) => void;
  applyAllProposals: () => void;
  undoLastBatch: () => void;
};

export type WorkspaceStore = WorkspaceState & WorkspaceActions;
