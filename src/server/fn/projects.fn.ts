import { createServerFn } from '@tanstack/react-start';

import { askBusinessRequirementsAssistantSchema } from '#/server/schemas/ai.schema';
import {
  assistantChangeSelectionSchema,
  answerProjectAssistantClarificationSchema,
  clearProjectAssistantThreadSchema,
  dismissProjectAssistantClarificationSchema,
  getProjectAssistantStateSchema,
  retryProjectAssistantMessageSchema,
  sendProjectAssistantMessageSchema,
} from '#/server/schemas/assistant.schema';
import {
  createBusinessRequirementSchema,
  applyRequirementCorrectionSchema,
  createProjectRequirementSchema,
  createGlossaryTermSchema,
  createProjectSchema,
  createProjectModuleSchema,
  createProjectObjectiveItemSchema,
  createProjectAssumptionItemSchema,
  createProjectDependencyItemSchema,
  createProjectRestrictionItemSchema,
  createProjectScopeAreaItemSchema,
  createProjectOverviewStakeholderSchema,
  createProjectRoleSchema,
  createRequirementAcceptanceCriterionSchema,
  createRequirementRelationSchema,
  deleteBusinessRequirementSchema,
  deleteProjectRequirementSchema,
  dismissRequirementAiSuggestionSchema,
  deleteRequirementAcceptanceCriterionSchema,
  deleteRequirementRelationSchema,
  deleteGlossaryTermSchema,
  deleteProjectSchema,
  deleteProjectObjectiveItemSchema,
  deleteProjectAssumptionItemSchema,
  deleteProjectDependencyItemSchema,
  deleteProjectRestrictionItemSchema,
  deleteProjectScopeAreaItemSchema,
  deleteProjectOverviewStakeholderSchema,
  deleteProjectModuleSchema,
  deleteProjectRoleSchema,
  completeProjectClarifyingQuestionsSchema,
  getProjectBusinessRequirementsWorkspaceSchema,
  getProjectClarifyingQuestionsSchema,
  getProjectGlossarySchema,
  getProjectModulesWorkspaceSchema,
  getProjectOverviewSchema,
  getRequirementHistorySchema,
  getProjectRolesSchema,
  getProjectSchema,
  getProjectsSchema,
  projectScopedSchema,
  reevaluateBusinessRequirementQualitySchema,
  reevaluateRequirementQualitySchema,
  reevaluateProjectRequirementSetQualitySchema,
  renameProjectSchema,
  updateBusinessRequirementSchema,
  updateGlossaryTermSchema,
  updateProjectRequirementSchema,
  updateProjectObjectiveItemSchema,
  updateProjectAssumptionItemSchema,
  updateProjectDependencyItemSchema,
  updateProjectRestrictionItemSchema,
  updateProjectScopeAreaItemSchema,
  updateProjectOverviewStakeholderSchema,
  updateProjectOverviewBasicsSchema,
  updateProjectModuleSchema,
  updateProjectRoleSchema,
  updateRequirementAcceptanceCriterionSchema,
} from '#/server/schemas/project.schema';
import {
  createBusinessRequirement,
  applyRequirementCorrection,
  createProjectRequirement,
  createGlossaryTerm,
  createProject,
  createProjectModule,
  createProjectObjectiveItem,
  createProjectAssumptionItem,
  createProjectDependencyItem,
  createProjectRestrictionItem,
  createProjectScopeAreaItem,
  createProjectOverviewStakeholder,
  createProjectRole,
  createRequirementAcceptanceCriterion,
  createRequirementRelation,
  deleteBusinessRequirement,
  deleteProjectRequirement,
  dismissRequirementAiSuggestion,
  deleteRequirementAcceptanceCriterion,
  deleteRequirementRelation,
  deleteGlossaryTerm,
  deleteProject,
  deleteProjectObjectiveItem,
  deleteProjectAssumptionItem,
  deleteProjectDependencyItem,
  deleteProjectRestrictionItem,
  deleteProjectScopeAreaItem,
  deleteProjectOverviewStakeholder,
  deleteProjectModule,
  deleteProjectRole,
  getBusinessRequirementCatalogs,
  getProject,
  getProjectBusinessRequirementsWorkspace,
  getProjectGlossary,
  getProjectModulesWorkspace,
  getProjectOverview,
  getRequirementHistory,
  getProjectRoles,
  getProjectCreationCatalogs,
  getProjects,
  askBusinessRequirementsAssistantForProject,
  renameProject,
  reevaluateBusinessRequirementQuality,
  reevaluateRequirementQuality,
  reevaluateProjectRequirementSetQuality,
  suggestRequirementCorrection,
  updateBusinessRequirement,
  updateGlossaryTerm,
  updateProjectRequirement,
  updateProjectObjectiveItem,
  updateProjectAssumptionItem,
  updateProjectDependencyItem,
  updateProjectRestrictionItem,
  updateProjectScopeAreaItem,
  updateProjectOverviewStakeholder,
  updateProjectOverviewBasics,
  updateProjectModule,
  updateProjectRole,
  updateRequirementAcceptanceCriterion,
} from '#/server/services/project.service';
import {
  completeProjectClarifyingQuestions,
  ensureProjectInitialData,
  getProjectClarifyingQuestions,
  getProjectInitialDataStatus,
  rerunProjectInitialData,
  resetProjectGeneratedWorkspaceData,
  skipProjectInitialData,
} from '#/server/services/project-initial-data.service';
import {
  answerProjectAssistantClarification,
  applyAssistantProposalChanges,
  clearProjectAssistantThread,
  dismissProjectAssistantClarification,
  getProjectAssistantState,
  rejectAssistantProposalChanges,
  retryProjectAssistantMessage,
  sendProjectAssistantMessage,
  undoAssistantProposalChanges,
} from '#/server/services/assistant.service';
import { requireSession } from '#/server/auth';

export const getProjectsFn = createServerFn({
  method: 'GET',
})
  .inputValidator(getProjectsSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getProjects(session.session.userId, data.limit);
  });

export const getProjectFn = createServerFn({
  method: 'GET',
})
  .inputValidator(getProjectSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getProject(session.session.userId, data.projectId);
  });

export const getProjectCreationCatalogsFn = createServerFn({
  method: 'GET',
}).handler(async () => {
  await requireSession();
  return getProjectCreationCatalogs();
});

export const createProjectFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createProjectSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createProject(session.session.userId, data);
  });

export const ensureProjectInitialDataFn = createServerFn({
  method: 'POST',
})
  .inputValidator(projectScopedSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return ensureProjectInitialData(session.session.userId, data);
  });

export const getProjectInitialDataStatusFn = createServerFn({
  method: 'GET',
})
  .inputValidator(projectScopedSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getProjectInitialDataStatus(session.session.userId, data);
  });

export const getProjectClarifyingQuestionsFn = createServerFn({
  method: 'GET',
})
  .inputValidator(getProjectClarifyingQuestionsSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getProjectClarifyingQuestions(session.session.userId, data);
  });

export const completeProjectClarifyingQuestionsFn = createServerFn({
  method: 'POST',
})
  .inputValidator(completeProjectClarifyingQuestionsSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return completeProjectClarifyingQuestions(session.session.userId, data);
  });

export const skipProjectInitialDataFn = createServerFn({
  method: 'POST',
})
  .inputValidator(projectScopedSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return skipProjectInitialData(session.session.userId, data);
  });

export const resetProjectGeneratedWorkspaceDataFn = createServerFn({
  method: 'POST',
})
  .inputValidator(projectScopedSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return resetProjectGeneratedWorkspaceData(session.session.userId, data);
  });

export const rerunProjectInitialDataFn = createServerFn({
  method: 'POST',
})
  .inputValidator(projectScopedSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return rerunProjectInitialData(session.session.userId, data);
  });

export const getProjectGlossaryFn = createServerFn({
  method: 'GET',
})
  .inputValidator(getProjectGlossarySchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getProjectGlossary(session.session.userId, data);
  });

export const createGlossaryTermFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createGlossaryTermSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createGlossaryTerm(session.session.userId, data);
  });

export const updateGlossaryTermFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateGlossaryTermSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return updateGlossaryTerm(session.session.userId, data);
  });

export const deleteGlossaryTermFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteGlossaryTermSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await deleteGlossaryTerm(session.session.userId, data);
  });

export const getProjectRolesFn = createServerFn({
  method: 'GET',
})
  .inputValidator(getProjectRolesSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getProjectRoles(session.session.userId, data);
  });

export const createProjectRoleFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createProjectRoleSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createProjectRole(session.session.userId, data);
  });

export const updateProjectRoleFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateProjectRoleSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return updateProjectRole(session.session.userId, data);
  });

export const deleteProjectRoleFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteProjectRoleSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await deleteProjectRole(session.session.userId, data);
  });

export const getProjectModulesWorkspaceFn = createServerFn({
  method: 'GET',
})
  .inputValidator(getProjectModulesWorkspaceSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getProjectModulesWorkspace(session.session.userId, data);
  });

export const createProjectRequirementFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createProjectRequirementSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createProjectRequirement(session.session.userId, data);
  });

export const updateProjectRequirementFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateProjectRequirementSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return updateProjectRequirement(session.session.userId, data);
  });

export const getRequirementHistoryFn = createServerFn({
  method: 'GET',
})
  .inputValidator(getRequirementHistorySchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getRequirementHistory(session.session.userId, data);
  });

export const deleteProjectRequirementFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteProjectRequirementSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return deleteProjectRequirement(session.session.userId, data);
  });

export const createRequirementAcceptanceCriterionFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createRequirementAcceptanceCriterionSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createRequirementAcceptanceCriterion(session.session.userId, data);
  });

export const updateRequirementAcceptanceCriterionFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateRequirementAcceptanceCriterionSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return updateRequirementAcceptanceCriterion(session.session.userId, data);
  });

export const deleteRequirementAcceptanceCriterionFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteRequirementAcceptanceCriterionSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return deleteRequirementAcceptanceCriterion(session.session.userId, data);
  });

export const createRequirementRelationFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createRequirementRelationSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createRequirementRelation(session.session.userId, data);
  });

export const deleteRequirementRelationFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteRequirementRelationSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return deleteRequirementRelation(session.session.userId, data);
  });

export const dismissRequirementAiSuggestionFn = createServerFn({
  method: 'POST',
})
  .inputValidator(dismissRequirementAiSuggestionSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return dismissRequirementAiSuggestion(session.session.userId, data);
  });

export const reevaluateRequirementQualityFn = createServerFn({
  method: 'POST',
})
  .inputValidator(reevaluateRequirementQualitySchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return reevaluateRequirementQuality(session.session.userId, data);
  });

export const suggestRequirementCorrectionFn = createServerFn({
  method: 'POST',
})
  .inputValidator(reevaluateRequirementQualitySchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return suggestRequirementCorrection(session.session.userId, data);
  });

export const applyRequirementCorrectionFn = createServerFn({
  method: 'POST',
})
  .inputValidator(applyRequirementCorrectionSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return applyRequirementCorrection(session.session.userId, data);
  });

export const createProjectModuleFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createProjectModuleSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createProjectModule(session.session.userId, data);
  });

export const updateProjectModuleFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateProjectModuleSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return updateProjectModule(session.session.userId, data);
  });

export const deleteProjectModuleFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteProjectModuleSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return deleteProjectModule(session.session.userId, data);
  });

export const getProjectBusinessRequirementsWorkspaceFn = createServerFn({
  method: 'GET',
})
  .inputValidator(getProjectBusinessRequirementsWorkspaceSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getProjectBusinessRequirementsWorkspace(session.session.userId, data);
  });

export const getBusinessRequirementCatalogsFn = createServerFn({
  method: 'GET',
})
  .inputValidator(projectScopedSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getBusinessRequirementCatalogs(session.session.userId, data.projectId);
  });

export const createBusinessRequirementFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createBusinessRequirementSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createBusinessRequirement(session.session.userId, data);
  });

export const updateBusinessRequirementFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateBusinessRequirementSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return updateBusinessRequirement(session.session.userId, data);
  });

export const deleteBusinessRequirementFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteBusinessRequirementSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return deleteBusinessRequirement(session.session.userId, data);
  });

export const reevaluateBusinessRequirementQualityFn = createServerFn({
  method: 'POST',
})
  .inputValidator(reevaluateBusinessRequirementQualitySchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return reevaluateBusinessRequirementQuality(session.session.userId, data);
  });

export const reevaluateProjectRequirementSetQualityFn = createServerFn({
  method: 'POST',
})
  .inputValidator(reevaluateProjectRequirementSetQualitySchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return reevaluateProjectRequirementSetQuality(session.session.userId, data);
  });

export const askBusinessRequirementsAssistantFn = createServerFn({
  method: 'POST',
})
  .inputValidator(askBusinessRequirementsAssistantSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return askBusinessRequirementsAssistantForProject(session.session.userId, data);
  });

export const getProjectAssistantStateFn = createServerFn({
  method: 'GET',
})
  .inputValidator(getProjectAssistantStateSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getProjectAssistantState(session.session.userId, data);
  });

export const clearProjectAssistantThreadFn = createServerFn({
  method: 'POST',
})
  .inputValidator(clearProjectAssistantThreadSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return clearProjectAssistantThread(session.session.userId, data);
  });

export const sendProjectAssistantMessageFn = createServerFn({
  method: 'POST',
})
  .inputValidator(sendProjectAssistantMessageSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return sendProjectAssistantMessage(session.session.userId, data);
  });

export const retryProjectAssistantMessageFn = createServerFn({
  method: 'POST',
})
  .inputValidator(retryProjectAssistantMessageSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return retryProjectAssistantMessage(session.session.userId, data);
  });

export const answerProjectAssistantClarificationFn = createServerFn({
  method: 'POST',
})
  .inputValidator(answerProjectAssistantClarificationSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return answerProjectAssistantClarification(session.session.userId, data);
  });

export const dismissProjectAssistantClarificationFn = createServerFn({
  method: 'POST',
})
  .inputValidator(dismissProjectAssistantClarificationSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return dismissProjectAssistantClarification(session.session.userId, data);
  });

export const applyAssistantProposalChangesFn = createServerFn({
  method: 'POST',
})
  .inputValidator(assistantChangeSelectionSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return applyAssistantProposalChanges(session.session.userId, data);
  });

export const rejectAssistantProposalChangesFn = createServerFn({
  method: 'POST',
})
  .inputValidator(assistantChangeSelectionSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return rejectAssistantProposalChanges(session.session.userId, data);
  });

export const undoAssistantProposalChangesFn = createServerFn({
  method: 'POST',
})
  .inputValidator(assistantChangeSelectionSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return undoAssistantProposalChanges(session.session.userId, data);
  });

export const deleteProjectFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteProjectSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await deleteProject(session.session.userId, data.projectId);
  });

export const renameProjectFn = createServerFn({
  method: 'POST',
})
  .inputValidator(renameProjectSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await renameProject(session.session.userId, data.projectId, data.name);
  });

export const getProjectOverviewFn = createServerFn({
  method: 'GET',
})
  .inputValidator(getProjectOverviewSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return getProjectOverview(session.session.userId, data);
  });

export const updateProjectOverviewBasicsFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateProjectOverviewBasicsSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return updateProjectOverviewBasics(session.session.userId, data);
  });

export const createProjectObjectiveItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createProjectObjectiveItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createProjectObjectiveItem(session.session.userId, data);
  });

export const updateProjectObjectiveItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateProjectObjectiveItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await updateProjectObjectiveItem(session.session.userId, data);
  });

export const deleteProjectObjectiveItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteProjectObjectiveItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await deleteProjectObjectiveItem(session.session.userId, data);
  });

export const createProjectAssumptionItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createProjectAssumptionItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createProjectAssumptionItem(session.session.userId, data);
  });

export const updateProjectAssumptionItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateProjectAssumptionItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await updateProjectAssumptionItem(session.session.userId, data);
  });

export const deleteProjectAssumptionItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteProjectAssumptionItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await deleteProjectAssumptionItem(session.session.userId, data);
  });

export const createProjectDependencyItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createProjectDependencyItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createProjectDependencyItem(session.session.userId, data);
  });

export const updateProjectDependencyItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateProjectDependencyItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await updateProjectDependencyItem(session.session.userId, data);
  });

export const deleteProjectDependencyItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteProjectDependencyItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await deleteProjectDependencyItem(session.session.userId, data);
  });

export const createProjectRestrictionItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createProjectRestrictionItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createProjectRestrictionItem(session.session.userId, data);
  });

export const updateProjectRestrictionItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateProjectRestrictionItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await updateProjectRestrictionItem(session.session.userId, data);
  });

export const deleteProjectRestrictionItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteProjectRestrictionItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await deleteProjectRestrictionItem(session.session.userId, data);
  });

export const createProjectScopeAreaItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createProjectScopeAreaItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createProjectScopeAreaItem(session.session.userId, data);
  });

export const updateProjectScopeAreaItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateProjectScopeAreaItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await updateProjectScopeAreaItem(session.session.userId, data);
  });

export const deleteProjectScopeAreaItemFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteProjectScopeAreaItemSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await deleteProjectScopeAreaItem(session.session.userId, data);
  });

export const createProjectOverviewStakeholderFn = createServerFn({
  method: 'POST',
})
  .inputValidator(createProjectOverviewStakeholderSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    return createProjectOverviewStakeholder(session.session.userId, data);
  });

export const updateProjectOverviewStakeholderFn = createServerFn({
  method: 'POST',
})
  .inputValidator(updateProjectOverviewStakeholderSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await updateProjectOverviewStakeholder(session.session.userId, data);
  });

export const deleteProjectOverviewStakeholderFn = createServerFn({
  method: 'POST',
})
  .inputValidator(deleteProjectOverviewStakeholderSchema)
  .handler(async ({ data }) => {
    const session = await requireSession();
    await deleteProjectOverviewStakeholder(session.session.userId, data);
  });
