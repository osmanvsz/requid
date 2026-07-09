import * as projectRepo from '#/server/repositories/projects.repository';
import { scopeKindForOverviewList } from '#/server/schemas/assistant.schema';
import type { AssistantOperation } from '#/server/schemas/assistant.schema';
import { requirementEditorSchema } from '#/server/schemas/project.schema';
import type { BusinessRequirementEditorInput, RequirementEditorInput } from '#/server/schemas/project.schema';
import {
  createBusinessRequirement,
  createGlossaryTerm,
  createProjectAssumptionItem,
  createProjectDependencyItem,
  createProjectModule,
  createProjectObjectiveItem,
  createProjectOverviewStakeholder,
  createProjectRequirement,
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
  deleteRequirementRelation,
  deleteProjectRestrictionItem,
  deleteProjectRole,
  deleteProjectScopeAreaItem,
  reevaluateBusinessRequirementQuality,
  reevaluateRequirementQuality,
  reevaluateProjectRequirementSetQuality,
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
import { buildProjectSnapshot } from './snapshot';

function requireEntity<T>(entity: T | undefined | null, message: string): T {
  if (!entity) {
    throw new Error(message);
  }
  return entity;
}

function mergeRequirementInput(
  current: Awaited<ReturnType<typeof projectRepo.findWorkspaceRequirementById>>,
  patch: Partial<RequirementEditorInput>,
) {
  const requirement = requireEntity(current, 'El requerimiento no existe.');
  const derivedFromBusinessRequirementId =
    patch.derivedFromBusinessRequirementId === undefined
      ? patch.derivedFromRequirementId === undefined
        ? requirement.derivedFromBusinessRequirementId
        : null
      : patch.derivedFromBusinessRequirementId;
  const derivedFromRequirementId =
    patch.derivedFromRequirementId === undefined
      ? patch.derivedFromBusinessRequirementId === undefined
        ? requirement.parentRequirementId
        : null
      : patch.derivedFromRequirementId;

  return requirementEditorSchema.parse({
    title: patch.title === undefined ? requirement.title : patch.title,
    description: patch.description ?? requirement.description,
    type: patch.type ?? requirement.type,
    level: patch.level ?? requirement.level,
    priority: patch.priority ?? requirement.priority,
    risk: patch.risk ?? requirement.risk,
    difficulty: patch.difficulty ?? requirement.difficulty,
    status: patch.status ?? requirement.state,
    derivedFromBusinessRequirementId,
    derivedFromRequirementId,
    justification: patch.justification ?? requirement.justification,
  });
}

function mergeBusinessRequirementInput(
  current: Awaited<ReturnType<typeof projectRepo.findBusinessRequirementById>>,
  patch: Partial<BusinessRequirementEditorInput>,
) {
  const requirement = requireEntity(current, 'El requerimiento de negocio no existe.');

  return {
    title: patch.title === undefined ? requirement.title : patch.title,
    description: patch.description ?? requirement.description,
    priority: patch.priority === undefined ? requirement.priority : patch.priority,
    risk: patch.risk === undefined ? requirement.risk : patch.risk,
    categoryId: patch.categoryId === undefined ? requirement.categoryId : patch.categoryId,
    sourceTypeId: patch.sourceTypeId === undefined ? requirement.sourceTypeId : patch.sourceTypeId,
    scopeAreaIds:
      patch.scopeAreaIds === undefined ? requirement.scopes.map((scope) => scope.scopeArea.id) : patch.scopeAreaIds,
    state: patch.state ?? requirement.state,
  };
}

async function applyOverviewListOperation(userId: string, projectId: string, operation: AssistantOperation) {
  if (!operation.type.startsWith('overview.list.')) {
    return;
  }

  switch (operation.type) {
    case 'overview.list.create':
      if (operation.list === 'objectives')
        return createProjectObjectiveItem(userId, { projectId, text: operation.text ?? '' });
      if (operation.list === 'assumptions')
        return createProjectAssumptionItem(userId, { projectId, text: operation.text ?? '' });
      if (operation.list === 'dependencies')
        return createProjectDependencyItem(userId, { projectId, text: operation.text ?? '' });
      if (operation.list === 'restrictions')
        return createProjectRestrictionItem(userId, { projectId, text: operation.text ?? '' });
      if (operation.list === 'stakeholders') {
        return createProjectOverviewStakeholder(userId, {
          projectId,
          name: operation.name ?? '',
          description: operation.description ?? '',
        });
      }
      return createProjectScopeAreaItem(userId, {
        projectId,
        kind: scopeKindForOverviewList(operation.list),
        description: operation.description ?? '',
      });
    case 'overview.list.update':
      if (operation.list === 'objectives') {
        return updateProjectObjectiveItem(userId, { projectId, itemId: operation.itemId, text: operation.text ?? '' });
      }
      if (operation.list === 'assumptions') {
        return updateProjectAssumptionItem(userId, { projectId, itemId: operation.itemId, text: operation.text ?? '' });
      }
      if (operation.list === 'dependencies') {
        return updateProjectDependencyItem(userId, { projectId, itemId: operation.itemId, text: operation.text ?? '' });
      }
      if (operation.list === 'restrictions') {
        return updateProjectRestrictionItem(userId, {
          projectId,
          itemId: operation.itemId,
          text: operation.text ?? '',
        });
      }
      if (operation.list === 'stakeholders') {
        return updateProjectOverviewStakeholder(userId, {
          projectId,
          stakeholderId: operation.itemId,
          name: operation.name ?? '',
          description: operation.description ?? '',
        });
      }
      return updateProjectScopeAreaItem(userId, {
        projectId,
        scopeAreaId: operation.itemId,
        description: operation.description ?? '',
      });
    case 'overview.list.delete':
      if (operation.list === 'objectives')
        return deleteProjectObjectiveItem(userId, { projectId, itemId: operation.itemId });
      if (operation.list === 'assumptions')
        return deleteProjectAssumptionItem(userId, { projectId, itemId: operation.itemId });
      if (operation.list === 'dependencies')
        return deleteProjectDependencyItem(userId, { projectId, itemId: operation.itemId });
      if (operation.list === 'restrictions')
        return deleteProjectRestrictionItem(userId, { projectId, itemId: operation.itemId });
      if (operation.list === 'stakeholders') {
        return deleteProjectOverviewStakeholder(userId, { projectId, stakeholderId: operation.itemId });
      }
      return deleteProjectScopeAreaItem(userId, { projectId, scopeAreaId: operation.itemId });
  }
}

export async function applyOperation(
  userId: string,
  projectId: string,
  operation: AssistantOperation,
  tempIdMap: Map<string, string>,
) {
  switch (operation.type) {
    case 'project.rename':
      return renameProject(userId, projectId, operation.name);
    case 'overview.updateBasics':
      return updateProjectOverviewBasics(userId, {
        projectId,
        description: operation.description,
        problemStatement: operation.problemStatement,
        projectTypeId: operation.projectTypeId,
      });
    case 'overview.list.create':
    case 'overview.list.update':
    case 'overview.list.delete':
      return applyOverviewListOperation(userId, projectId, operation);
    case 'module.create': {
      const parentId =
        operation.parentId ?? (operation.parentTempId ? tempIdMap.get(operation.parentTempId) : null) ?? null;
      const created = await createProjectModule(userId, {
        projectId,
        name: operation.name,
        description: operation.description ?? '',
        parentId,
      });
      if (operation.tempId) {
        tempIdMap.set(operation.tempId, created.id);
      }
      return created;
    }
    case 'module.update': {
      const current = requireEntity(
        (await buildProjectSnapshot(projectId)).modules.find((module) => module.id === operation.moduleId),
        'El módulo no existe.',
      );
      const movesModule = operation.parentId !== undefined || Boolean(operation.parentTempId);
      const parentId = operation.parentTempId ? tempIdMap.get(operation.parentTempId) : operation.parentId;

      if (movesModule && parentId === undefined) {
        throw new Error('No se pudo resolver el módulo padre destino.');
      }

      return updateProjectModule(userId, {
        projectId,
        moduleId: operation.moduleId,
        ...(movesModule ? { parentId: parentId ?? null } : {}),
        name: operation.name ?? current.name,
        description: operation.description === undefined ? (current.description ?? '') : (operation.description ?? ''),
      });
    }
    case 'module.delete':
      return deleteProjectModule(userId, { projectId, moduleId: operation.moduleId });
    case 'requirement.create': {
      const moduleId = operation.moduleId ?? (operation.moduleTempId ? tempIdMap.get(operation.moduleTempId) : null);
      if (!moduleId) {
        throw new Error('No se pudo resolver el submódulo destino del requerimiento.');
      }
      const created = await createProjectRequirement(
        userId,
        {
          projectId,
          moduleId,
          input: operation.input,
        },
        { analyzeQuality: false, recordHistory: false, generateTitle: false },
      );
      if (operation.tempId) {
        tempIdMap.set(operation.tempId, created.id);
      }
      for (const criterion of operation.acceptanceCriteria) {
        await projectRepo.createRequirementAcceptanceCriterionWithText(created.id, criterion);
      }
      return projectRepo.findWorkspaceRequirementById(projectId, created.id);
    }
    case 'requirement.update': {
      const moduleId =
        operation.moduleId ?? (operation.moduleTempId ? tempIdMap.get(operation.moduleTempId) : undefined);
      if (operation.moduleTempId && !moduleId) {
        throw new Error('No se pudo resolver el submódulo destino del requerimiento.');
      }
      const input = mergeRequirementInput(
        await projectRepo.findWorkspaceRequirementById(projectId, operation.requirementId),
        operation.input,
      );
      return updateProjectRequirement(
        userId,
        {
          projectId,
          requirementId: operation.requirementId,
          ...(moduleId ? { moduleId } : {}),
          input,
        },
        {
          recordHistory: false,
        },
      );
    }
    case 'requirement.delete':
      return deleteProjectRequirement(userId, { projectId, requirementId: operation.requirementId });
    case 'requirementRelation.create': {
      const sourceRequirementId =
        operation.sourceRequirementId ??
        (operation.sourceRequirementTempId ? tempIdMap.get(operation.sourceRequirementTempId) : null);
      const targetRequirementId =
        operation.targetRequirementId ??
        (operation.targetRequirementTempId ? tempIdMap.get(operation.targetRequirementTempId) : null);

      if (!sourceRequirementId || !targetRequirementId) {
        throw new Error('No se pudo resolver la relacion entre requerimientos.');
      }

      return createRequirementRelation(userId, {
        projectId,
        sourceRequirementId,
        targetRequirementId,
        type: operation.relationType,
      });
    }
    case 'requirementRelation.delete':
      return deleteRequirementRelation(userId, {
        projectId,
        relationId: operation.relationId,
      });
    case 'acceptanceCriterion.create':
      return projectRepo.createRequirementAcceptanceCriterionWithText(operation.requirementId, operation.text);
    case 'acceptanceCriterion.update':
      return updateRequirementAcceptanceCriterion(
        userId,
        {
          projectId,
          requirementId: operation.requirementId,
          criterionId: operation.criterionId,
          text: operation.text,
        },
        {
          recordHistory: false,
        },
      );
    case 'businessRequirement.create': {
      const created = await createBusinessRequirement(userId, {
        projectId,
        input: operation.input,
      });
      if (operation.tempId) {
        tempIdMap.set(operation.tempId, created.businessRequirement.id);
      }
      return created;
    }
    case 'businessRequirement.update': {
      const input = mergeBusinessRequirementInput(
        await projectRepo.findBusinessRequirementById(projectId, operation.businessRequirementId),
        operation.input,
      );
      return updateBusinessRequirement(userId, {
        projectId,
        businessRequirementId: operation.businessRequirementId,
        input,
      });
    }
    case 'businessRequirement.delete':
      return deleteBusinessRequirement(userId, {
        projectId,
        businessRequirementId: operation.businessRequirementId,
      });
    case 'quality.reevaluate':
      if (operation.target === 'requirement') {
        if (!operation.requirementId) {
          throw new Error('La reevaluación requiere un requerimiento.');
        }
        return reevaluateRequirementQuality(userId, {
          projectId,
          requirementId: operation.requirementId,
        });
      }
      if (operation.target === 'businessRequirement') {
        if (!operation.businessRequirementId) {
          throw new Error('La reevaluación requiere un requerimiento de negocio.');
        }
        return reevaluateBusinessRequirementQuality(userId, {
          projectId,
          businessRequirementId: operation.businessRequirementId,
        });
      }
      return reevaluateProjectRequirementSetQuality(userId, { projectId });
    case 'glossary.create':
      return createGlossaryTerm(userId, {
        projectId,
        term: operation.term,
        definition: operation.definition,
      });
    case 'glossary.update': {
      const current = requireEntity(
        (await buildProjectSnapshot(projectId)).glossary.find((term) => term.id === operation.glossaryTermId),
        'El término del glosario no existe.',
      );
      return updateGlossaryTerm(userId, {
        projectId,
        glossaryTermId: operation.glossaryTermId,
        term: operation.term ?? current.term,
        definition: operation.definition ?? current.definition,
      });
    }
    case 'glossary.delete':
      return deleteGlossaryTerm(userId, { projectId, glossaryTermId: operation.glossaryTermId });
    case 'role.create':
      return createProjectRole(userId, {
        projectId,
        name: operation.name,
        objective: operation.objective,
      });
    case 'role.update': {
      const current = requireEntity(
        (await buildProjectSnapshot(projectId)).roles.find((role) => role.id === operation.roleId),
        'El rol no existe.',
      );
      return updateProjectRole(userId, {
        projectId,
        roleId: operation.roleId,
        name: operation.name ?? current.name,
        objective: operation.objective ?? current.objective,
      });
    }
    case 'role.delete':
      return deleteProjectRole(userId, { projectId, roleId: operation.roleId });
  }
}

export function getCreatedEntityId(operation: AssistantOperation, result: unknown) {
  if (!result || typeof result !== 'object') {
    return null;
  }

  if (operation.type === 'businessRequirement.create') {
    const businessRequirement = (result as { businessRequirement?: { id?: unknown } }).businessRequirement;
    return typeof businessRequirement?.id === 'string' ? businessRequirement.id : null;
  }

  const id = (result as { id?: unknown }).id;
  return typeof id === 'string' ? id : null;
}
