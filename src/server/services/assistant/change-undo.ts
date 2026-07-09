import * as projectRepo from '#/server/repositories/projects.repository';
import { scopeKindForOverviewList } from '#/server/schemas/assistant.schema';
import type { AssistantOperation } from '#/server/schemas/assistant.schema';
import {
  createProjectAssumptionItem,
  createProjectDependencyItem,
  createProjectObjectiveItem,
  createProjectOverviewStakeholder,
  createProjectRestrictionItem,
  createProjectRole,
  createProjectScopeAreaItem,
  createRequirementRelation,
  deleteBusinessRequirement,
  deleteGlossaryTerm,
  deleteProjectAssumptionItem,
  deleteProjectDependencyItem,
  deleteProjectModule,
  deleteProjectObjectiveItem,
  deleteProjectOverviewStakeholder,
  deleteProjectRequirement,
  deleteProjectRestrictionItem,
  deleteProjectRole,
  deleteProjectScopeAreaItem,
  deleteRequirementAcceptanceCriterion,
  deleteRequirementRelation,
  renameProject,
  updateBusinessRequirement,
  updateGlossaryTerm,
  updateProjectAssumptionItem,
  updateProjectDependencyItem,
  updateProjectModule,
  updateProjectObjectiveItem,
  updateProjectOverviewBasics,
  updateProjectOverviewStakeholder,
  updateProjectRequirement,
  updateProjectRestrictionItem,
  updateProjectRole,
  updateProjectScopeAreaItem,
  updateRequirementAcceptanceCriterion,
} from '#/server/services/project.service';

type UndoableChange = {
  entityId: string | null;
  beforeJson: unknown | null;
  afterJson: unknown | null;
};

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('El cambio no tiene un snapshot valido para deshacer.');
  }

  return value as Record<string, unknown>;
}

function optionalString(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === 'string' ? value : null;
}

function requiredString(record: Record<string, unknown>, key: string) {
  const value = optionalString(record, key);
  if (value == null) {
    throw new Error(`El snapshot no contiene ${key}.`);
  }

  return value;
}

function stringArray(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function requireEntityId(change: UndoableChange) {
  if (!change.entityId) {
    throw new Error('El cambio aplicado no registro la entidad afectada y no se puede deshacer.');
  }

  return change.entityId;
}

async function undoOverviewListCreate(
  userId: string,
  projectId: string,
  operation: AssistantOperation,
  entityId: string,
) {
  if (operation.type !== 'overview.list.create') return null;

  if (operation.list === 'objectives') return deleteProjectObjectiveItem(userId, { projectId, itemId: entityId });
  if (operation.list === 'assumptions') return deleteProjectAssumptionItem(userId, { projectId, itemId: entityId });
  if (operation.list === 'dependencies') return deleteProjectDependencyItem(userId, { projectId, itemId: entityId });
  if (operation.list === 'restrictions') return deleteProjectRestrictionItem(userId, { projectId, itemId: entityId });
  if (operation.list === 'stakeholders')
    return deleteProjectOverviewStakeholder(userId, { projectId, stakeholderId: entityId });
  return deleteProjectScopeAreaItem(userId, { projectId, scopeAreaId: entityId });
}

async function undoOverviewListUpdate(
  userId: string,
  projectId: string,
  operation: AssistantOperation,
  before: Record<string, unknown>,
) {
  if (operation.type !== 'overview.list.update') return null;

  if (operation.list === 'objectives') {
    return updateProjectObjectiveItem(userId, {
      projectId,
      itemId: operation.itemId,
      text: requiredString(before, 'text'),
    });
  }
  if (operation.list === 'assumptions') {
    return updateProjectAssumptionItem(userId, {
      projectId,
      itemId: operation.itemId,
      text: requiredString(before, 'text'),
    });
  }
  if (operation.list === 'dependencies') {
    return updateProjectDependencyItem(userId, {
      projectId,
      itemId: operation.itemId,
      text: requiredString(before, 'text'),
    });
  }
  if (operation.list === 'restrictions') {
    return updateProjectRestrictionItem(userId, {
      projectId,
      itemId: operation.itemId,
      text: requiredString(before, 'text'),
    });
  }
  if (operation.list === 'stakeholders') {
    return updateProjectOverviewStakeholder(userId, {
      projectId,
      stakeholderId: operation.itemId,
      name: requiredString(before, 'name'),
      description: optionalString(before, 'description') ?? '',
    });
  }
  return updateProjectScopeAreaItem(userId, {
    projectId,
    scopeAreaId: operation.itemId,
    description: requiredString(before, 'description'),
  });
}

async function undoOverviewListDelete(
  userId: string,
  projectId: string,
  operation: AssistantOperation,
  before: Record<string, unknown>,
) {
  if (operation.type !== 'overview.list.delete') return null;

  if (operation.list === 'objectives')
    return createProjectObjectiveItem(userId, { projectId, text: requiredString(before, 'text') });
  if (operation.list === 'assumptions')
    return createProjectAssumptionItem(userId, { projectId, text: requiredString(before, 'text') });
  if (operation.list === 'dependencies')
    return createProjectDependencyItem(userId, { projectId, text: requiredString(before, 'text') });
  if (operation.list === 'restrictions')
    return createProjectRestrictionItem(userId, { projectId, text: requiredString(before, 'text') });
  if (operation.list === 'stakeholders') {
    return createProjectOverviewStakeholder(userId, {
      projectId,
      name: requiredString(before, 'name'),
      description: optionalString(before, 'description') ?? '',
    });
  }
  return createProjectScopeAreaItem(userId, {
    projectId,
    kind: scopeKindForOverviewList(operation.list),
    description: requiredString(before, 'description'),
  });
}

export async function undoOperation(
  userId: string,
  projectId: string,
  operation: AssistantOperation,
  change: UndoableChange,
) {
  const before = change.beforeJson == null ? null : asRecord(change.beforeJson);

  switch (operation.type) {
    case 'project.rename':
      return renameProject(userId, projectId, requiredString(asRecord(change.beforeJson), 'name'));
    case 'overview.updateBasics':
      return updateProjectOverviewBasics(userId, {
        projectId,
        description: requiredString(asRecord(change.beforeJson), 'description'),
        problemStatement: requiredString(asRecord(change.beforeJson), 'problemStatement'),
        projectTypeId: requiredString(asRecord(change.beforeJson), 'projectTypeId'),
      });
    case 'overview.list.create':
      return undoOverviewListCreate(userId, projectId, operation, requireEntityId(change));
    case 'overview.list.update':
      return undoOverviewListUpdate(userId, projectId, operation, asRecord(change.beforeJson));
    case 'overview.list.delete':
      return undoOverviewListDelete(userId, projectId, operation, asRecord(change.beforeJson));
    case 'module.create':
      return deleteProjectModule(userId, { projectId, moduleId: requireEntityId(change) });
    case 'module.update':
      return updateProjectModule(userId, {
        projectId,
        moduleId: operation.moduleId,
        parentId: optionalString(asRecord(change.beforeJson), 'parentId'),
        name: requiredString(asRecord(change.beforeJson), 'name'),
        description: optionalString(asRecord(change.beforeJson), 'description') ?? '',
      });
    case 'module.delete':
      await projectRepo.restoreProjectModuleFromSnapshot(projectId, asRecord(change.beforeJson));
      return null;
    case 'requirement.create':
      return deleteProjectRequirement(userId, { projectId, requirementId: requireEntityId(change) });
    case 'requirement.update': {
      const snapshot = asRecord(change.beforeJson);
      return updateProjectRequirement(
        userId,
        {
          projectId,
          requirementId: operation.requirementId,
          moduleId: optionalString(snapshot, 'moduleId') ?? undefined,
          input: {
            title: optionalString(snapshot, 'title'),
            description: requiredString(snapshot, 'description'),
            type: requiredString(snapshot, 'type') as never,
            level: requiredString(snapshot, 'level') as never,
            priority: requiredString(snapshot, 'priority') as never,
            risk: requiredString(snapshot, 'risk') as never,
            difficulty: requiredString(snapshot, 'difficulty') as never,
            status: requiredString(snapshot, 'state') as never,
            derivedFromBusinessRequirementId: optionalString(snapshot, 'derivedFromBusinessRequirementId'),
            derivedFromRequirementId: optionalString(snapshot, 'parentRequirementId'),
            justification: optionalString(snapshot, 'justification') ?? '',
          },
        },
        { recordHistory: false },
      );
    }
    case 'requirement.delete':
      await projectRepo.restoreProjectRequirementFromSnapshot(projectId, asRecord(change.beforeJson));
      return null;
    case 'requirementRelation.create':
      return deleteRequirementRelation(userId, { projectId, relationId: requireEntityId(change) });
    case 'requirementRelation.delete':
      await projectRepo.restoreRequirementRelationFromSnapshot(projectId, asRecord(change.beforeJson));
      return null;
    case 'acceptanceCriterion.create':
      return deleteRequirementAcceptanceCriterion(
        userId,
        { projectId, requirementId: operation.requirementId, criterionId: requireEntityId(change) },
        { recordHistory: false },
      );
    case 'acceptanceCriterion.update':
      return updateRequirementAcceptanceCriterion(
        userId,
        {
          projectId,
          requirementId: operation.requirementId,
          criterionId: operation.criterionId,
          text:
            optionalString(asRecord(change.beforeJson), 'text') ??
            requiredString(asRecord(change.beforeJson), 'criterionText'),
        },
        { recordHistory: false },
      );
    case 'businessRequirement.create':
      return deleteBusinessRequirement(userId, { projectId, businessRequirementId: requireEntityId(change) });
    case 'businessRequirement.update': {
      const snapshot = asRecord(change.beforeJson);
      return updateBusinessRequirement(userId, {
        projectId,
        businessRequirementId: operation.businessRequirementId,
        input: {
          title: optionalString(snapshot, 'title'),
          description: requiredString(snapshot, 'description'),
          priority: optionalString(snapshot, 'priority') as never,
          risk: optionalString(snapshot, 'risk') as never,
          categoryId: optionalString(snapshot, 'categoryId'),
          sourceTypeId: optionalString(snapshot, 'sourceTypeId'),
          state: requiredString(snapshot, 'state') as never,
          scopeAreaIds: stringArray(snapshot, 'scopeAreaIds'),
        },
      });
    }
    case 'businessRequirement.delete':
      await projectRepo.restoreBusinessRequirementFromSnapshot(projectId, asRecord(change.beforeJson));
      return null;
    case 'quality.reevaluate':
      return null;
    case 'glossary.create':
      return deleteGlossaryTerm(userId, { projectId, glossaryTermId: requireEntityId(change) });
    case 'glossary.update':
      return updateGlossaryTerm(userId, {
        projectId,
        glossaryTermId: operation.glossaryTermId,
        term: requiredString(asRecord(change.beforeJson), 'term'),
        definition: requiredString(asRecord(change.beforeJson), 'definition'),
      });
    case 'glossary.delete':
      await projectRepo.restoreGlossaryTermFromSnapshot(projectId, asRecord(change.beforeJson));
      return null;
    case 'role.create':
      return deleteProjectRole(userId, { projectId, roleId: requireEntityId(change) });
    case 'role.update':
      return updateProjectRole(userId, {
        projectId,
        roleId: operation.roleId,
        name: requiredString(asRecord(change.beforeJson), 'name'),
        objective: requiredString(asRecord(change.beforeJson), 'objective'),
      });
    case 'role.delete':
      await projectRepo.restoreProjectRoleFromSnapshot(projectId, asRecord(change.beforeJson));
      return null;
  }

  return before;
}
