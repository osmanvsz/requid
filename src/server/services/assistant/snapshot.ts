import * as projectRepo from '#/server/repositories/projects.repository';

function normalizeQuery(value: string) {
  return value
    .trim()
    .toLocaleLowerCase('es-MX')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

export async function buildProjectSnapshot(projectId: string) {
  const [project, overview, modulesWorkspace, businessWorkspace, catalogs, roles, glossary, creationCatalogs] =
    await Promise.all([
      projectRepo.findById(projectId),
      projectRepo.findProjectOverview(projectId),
      projectRepo.findModulesWorkspaceByProjectId(projectId),
      projectRepo.findBusinessRequirementsWorkspaceByProjectId(projectId),
      projectRepo.findBusinessRequirementCatalogs(projectId),
      projectRepo.findRolesByProjectId(projectId),
      projectRepo.findGlossaryTermsByProjectId(projectId),
      projectRepo.findActiveCreationCatalogs(),
    ]);

  if (!project || !overview) {
    throw new Error('No se encontró el proyecto para el asistente.');
  }

  return {
    project: {
      id: project.id,
      name: project.name,
    },
    overview: {
      description: overview.description,
      problemStatement: overview.problemStatement,
      projectTypeId: overview.projectTypeId,
      projectType: overview.projectType.name,
      language: overview.language.nativeName || overview.language.name,
      objectives: overview.objectives,
      assumptions: overview.assumptions,
      dependencies: overview.dependencies,
      restrictions: overview.restrictions,
      scopeIncluded: overview.scopeIncluded,
      scopeExcluded: overview.scopeExcluded,
      stakeholders: overview.stakeholders,
      projectTypes: creationCatalogs.projectTypes.map((projectType) => ({
        id: projectType.id,
        name: projectType.name,
      })),
    },
    modules: modulesWorkspace.modules.map((module) => ({
      id: module.id,
      parentId: module.parentId,
      name: module.name,
      description: module.description,
      childIds: module.childIds,
      requirementCount: module.requirementCount,
    })),
    requirements: modulesWorkspace.requirements.map((requirement) => ({
      id: requirement.id,
      code: requirement.code,
      title: requirement.title,
      description: requirement.description,
      moduleId: requirement.moduleId,
      parentModuleId: requirement.parentModuleId,
      type: requirement.type,
      level: requirement.level,
      priority: requirement.priority,
      risk: requirement.risk,
      difficulty: requirement.difficulty,
      state: requirement.state,
      version: requirement.version,
      derivedFromBusinessRequirementId: requirement.derivedFromBusinessRequirementId,
      parentRequirementId: requirement.parentRequirementId,
      relations: requirement.relations,
      acceptanceCriteria: requirement.acceptanceCriteria,
      justification: requirement.justification,
    })),
    businessRequirements: businessWorkspace.businessRequirements.map((requirement) => ({
      id: requirement.id,
      code: requirement.code,
      title: requirement.title,
      description: requirement.description,
      priority: requirement.priority,
      risk: requirement.risk,
      state: requirement.state,
      version: requirement.version,
      categoryId: requirement.categoryId,
      categoryLabel: requirement.categoryLabel,
      sourceTypeId: requirement.sourceTypeId,
      sourceTypeLabel: requirement.sourceTypeLabel,
      scopeAreaIds: requirement.scopeAreaIds,
      scopeLabels: requirement.scopeLabels,
      derivedRequirementSummaries: requirement.derivedRequirementSummaries,
    })),
    businessRequirementCatalogs: catalogs,
    roles: roles.map((role) => ({
      id: role.id,
      name: role.name,
      objective: role.objective,
    })),
    glossary: glossary.map((term) => ({
      id: term.id,
      term: term.term,
      definition: term.definition,
    })),
  };
}

export type ProjectSnapshot = Awaited<ReturnType<typeof buildProjectSnapshot>>;

export function searchSnapshot(snapshot: ProjectSnapshot, query: string, limit: number) {
  const normalized = normalizeQuery(query);
  const results: Array<{ entityType: string; entityId: string; label: string; summary: string }> = [];

  const pushIfMatch = (entityType: string, entityId: string, fields: string[], label: string, summary: string) => {
    if (results.length >= limit) {
      return;
    }

    if (fields.some((field) => normalizeQuery(field).includes(normalized))) {
      results.push({ entityType, entityId, label, summary });
    }
  };

  snapshot.modules.forEach((module) =>
    pushIfMatch('module', module.id, [module.name, module.description ?? ''], module.name, module.description ?? ''),
  );
  snapshot.requirements.forEach((requirement) =>
    pushIfMatch(
      'requirement',
      requirement.id,
      [requirement.code, requirement.title, requirement.description, requirement.justification],
      `${requirement.code}: ${requirement.title}`,
      requirement.description,
    ),
  );
  snapshot.businessRequirements.forEach((requirement) =>
    pushIfMatch(
      'businessRequirement',
      requirement.id,
      [requirement.code, requirement.title ?? '', requirement.description, requirement.categoryLabel ?? ''],
      `${requirement.code}: ${requirement.title ?? 'Sin título'}`,
      requirement.description,
    ),
  );
  snapshot.roles.forEach((role) =>
    pushIfMatch('role', role.id, [role.name, role.objective], role.name, role.objective),
  );
  snapshot.glossary.forEach((term) =>
    pushIfMatch('glossaryTerm', term.id, [term.term, term.definition], term.term, term.definition),
  );

  return results.slice(0, limit);
}

export function getEntityDetails(snapshot: ProjectSnapshot, entityType: string, entityId: string) {
  switch (entityType) {
    case 'module':
      return snapshot.modules.find((entity) => entity.id === entityId) ?? null;
    case 'requirement':
      return snapshot.requirements.find((entity) => entity.id === entityId) ?? null;
    case 'businessRequirement':
      return snapshot.businessRequirements.find((entity) => entity.id === entityId) ?? null;
    case 'role':
      return snapshot.roles.find((entity) => entity.id === entityId) ?? null;
    case 'glossaryTerm':
      return snapshot.glossary.find((entity) => entity.id === entityId) ?? null;
    default:
      return null;
  }
}
