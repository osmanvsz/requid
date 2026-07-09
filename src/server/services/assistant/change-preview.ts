import type { PersistableAssistantChange } from '#/server/repositories/assistant.repository';
import { assistantOperationSchema } from '#/server/schemas/assistant.schema';
import type { AssistantGeneratedChange, AssistantOperation } from '#/server/schemas/assistant.schema';
import type { BusinessRequirementEditorInput, RequirementEditorInput } from '#/server/schemas/project.schema';
import type { ProjectSnapshot } from './snapshot';

type OverviewListName =
  | 'objectives'
  | 'assumptions'
  | 'dependencies'
  | 'restrictions'
  | 'scopeIncluded'
  | 'scopeExcluded'
  | 'stakeholders';

type PreviewContext = {
  existingModuleIds: Set<string>;
  moduleIdsByName: Map<string, string | null>;
  moduleTempIds: Set<string>;
  rootModuleTempIds: Set<string>;
  submoduleTempIds: Set<string>;
  moduleTempIdsByName: Map<string, string | null>;
  existingRequirementIds: Set<string>;
  requirementIdsByCode: Map<string, string | null>;
  requirementTempIds: Set<string>;
  requirementTempIdsByCode: Map<string, string | null>;
};

function asRecord(value: unknown) {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function requireEntity<T>(entity: T | undefined | null, message: string): T {
  if (!entity) {
    throw new Error(message);
  }
  return entity;
}

function getOperationEntity(operation: AssistantOperation) {
  if (operation.type.startsWith('businessRequirement.')) {
    return {
      operationType: operation.type,
      entityType: 'businessRequirement',
      entityId: 'businessRequirementId' in operation ? operation.businessRequirementId : null,
    };
  }

  if (operation.type.startsWith('requirement.') || operation.type.startsWith('acceptanceCriterion.')) {
    return {
      operationType: operation.type,
      entityType: operation.type.startsWith('acceptanceCriterion.') ? 'acceptanceCriterion' : 'requirement',
      entityId:
        'requirementId' in operation
          ? operation.requirementId
          : 'criterionId' in operation
            ? operation.criterionId
            : null,
    };
  }

  if (operation.type.startsWith('requirementRelation.')) {
    return {
      operationType: operation.type,
      entityType: 'requirementRelation',
      entityId: 'relationId' in operation ? operation.relationId : null,
    };
  }

  if (operation.type.startsWith('module.')) {
    return {
      operationType: operation.type,
      entityType: 'module',
      entityId: 'moduleId' in operation ? operation.moduleId : null,
    };
  }

  if (operation.type.startsWith('glossary.')) {
    return {
      operationType: operation.type,
      entityType: 'glossaryTerm',
      entityId: 'glossaryTermId' in operation ? operation.glossaryTermId : null,
    };
  }

  if (operation.type.startsWith('role.')) {
    return {
      operationType: operation.type,
      entityType: 'role',
      entityId: 'roleId' in operation ? operation.roleId : null,
    };
  }

  const entityId = 'itemId' in operation && typeof operation.itemId === 'string' ? operation.itemId : null;

  return {
    operationType: operation.type,
    entityType: operation.type.startsWith('overview.') ? 'overview' : 'project',
    entityId,
  };
}

function findOverviewItem(snapshot: ProjectSnapshot, list: OverviewListName, itemId: string) {
  switch (list) {
    case 'objectives':
      return snapshot.overview.objectives.find((item) => item.id === itemId) ?? null;
    case 'assumptions':
      return snapshot.overview.assumptions.find((item) => item.id === itemId) ?? null;
    case 'dependencies':
      return snapshot.overview.dependencies.find((item) => item.id === itemId) ?? null;
    case 'restrictions':
      return snapshot.overview.restrictions.find((item) => item.id === itemId) ?? null;
    case 'scopeIncluded':
      return snapshot.overview.scopeIncluded.find((item) => item.id === itemId) ?? null;
    case 'scopeExcluded':
      return snapshot.overview.scopeExcluded.find((item) => item.id === itemId) ?? null;
    case 'stakeholders':
      return snapshot.overview.stakeholders.find((item) => item.id === itemId) ?? null;
  }
}

function findRequirementRelation(snapshot: ProjectSnapshot, relationId: string) {
  return (
    snapshot.requirements
      .flatMap((requirement) => requirement.relations)
      .find((relation) => relation.id === relationId) ?? null
  );
}

function normalizeLookup(value: string) {
  return value
    .trim()
    .toLocaleLowerCase('es-MX')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ');
}

function addUniqueLookup(
  map: Map<string, string | null>,
  label: string | null | undefined,
  value: string | null | undefined,
) {
  if (!label || !value) {
    return;
  }

  const key = normalizeLookup(label);

  if (!key) {
    return;
  }

  map.set(key, map.has(key) ? null : value);
}

function getUniqueLookup(map: Map<string, string | null>, label: string) {
  return map.get(normalizeLookup(label)) ?? null;
}

function getStringField(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function getOnlyValue(values: Set<string>) {
  return values.size === 1 ? (values.values().next().value ?? null) : null;
}

function createPreviewContext(snapshot: ProjectSnapshot): PreviewContext {
  const context: PreviewContext = {
    existingModuleIds: new Set(snapshot.modules.map((module) => module.id)),
    moduleIdsByName: new Map(),
    moduleTempIds: new Set(),
    rootModuleTempIds: new Set(),
    submoduleTempIds: new Set(),
    moduleTempIdsByName: new Map(),
    existingRequirementIds: new Set(snapshot.requirements.map((requirement) => requirement.id)),
    requirementIdsByCode: new Map(),
    requirementTempIds: new Set(),
    requirementTempIdsByCode: new Map(),
  };

  snapshot.modules.forEach((module) => addUniqueLookup(context.moduleIdsByName, module.name, module.id));
  snapshot.requirements.forEach((requirement) => {
    addUniqueLookup(context.requirementIdsByCode, requirement.code, requirement.id);
    addUniqueLookup(context.requirementIdsByCode, requirement.title, requirement.id);
  });

  return context;
}

function resolveExistingModuleReference(context: PreviewContext, reference: string) {
  if (context.existingModuleIds.has(reference)) {
    return reference;
  }

  return getUniqueLookup(context.moduleIdsByName, reference);
}

function resolveModuleTempReference(context: PreviewContext, reference: string) {
  if (context.moduleTempIds.has(reference)) {
    return reference;
  }

  return getUniqueLookup(context.moduleTempIdsByName, reference);
}

function resolveExistingRequirementReference(context: PreviewContext, reference: string) {
  if (context.existingRequirementIds.has(reference)) {
    return reference;
  }

  return getUniqueLookup(context.requirementIdsByCode, reference);
}

function resolveRequirementTempReference(context: PreviewContext, reference: string) {
  if (context.requirementTempIds.has(reference)) {
    return reference;
  }

  return getUniqueLookup(context.requirementTempIdsByCode, reference);
}

function setExistingModuleReference(
  operation: Record<string, unknown>,
  idKey: string,
  tempIdKey: string,
  moduleId: string,
) {
  operation[idKey] = moduleId;
  delete operation[tempIdKey];
}

function setTempModuleReference(operation: Record<string, unknown>, idKey: string, tempIdKey: string, tempId: string) {
  operation[tempIdKey] = tempId;
  delete operation[idKey];
}

function setExistingRequirementReference(
  operation: Record<string, unknown>,
  idKey: string,
  tempIdKey: string,
  requirementId: string,
) {
  operation[idKey] = requirementId;
  delete operation[tempIdKey];
}

function setTempRequirementReference(
  operation: Record<string, unknown>,
  idKey: string,
  tempIdKey: string,
  tempId: string,
) {
  operation[tempIdKey] = tempId;
  delete operation[idKey];
}

function resolveModuleReference(
  context: PreviewContext,
  reference: string,
  fallbackTempId: string | null = null,
): { kind: 'existing'; id: string } | { kind: 'temp'; id: string } | null {
  const existingModuleId = resolveExistingModuleReference(context, reference);

  if (existingModuleId) {
    return { kind: 'existing', id: existingModuleId };
  }

  const moduleTempId = resolveModuleTempReference(context, reference);

  if (moduleTempId) {
    return { kind: 'temp', id: moduleTempId };
  }

  return fallbackTempId ? { kind: 'temp', id: fallbackTempId } : null;
}

function resolveRequirementReference(
  context: PreviewContext,
  reference: string,
): { kind: 'existing'; id: string } | { kind: 'temp'; id: string } | null {
  const existingRequirementId = resolveExistingRequirementReference(context, reference);

  if (existingRequirementId) {
    return { kind: 'existing', id: existingRequirementId };
  }

  const requirementTempId = resolveRequirementTempReference(context, reference);

  if (requirementTempId) {
    return { kind: 'temp', id: requirementTempId };
  }

  return null;
}

function repairModuleCreateOperation(operation: Record<string, unknown>, context: PreviewContext) {
  const parentId = getStringField(operation, 'parentId');
  const parentTempId = getStringField(operation, 'parentTempId');
  const fallbackParentTempId = getOnlyValue(context.rootModuleTempIds);

  if (parentId) {
    const resolvedParent = resolveModuleReference(context, parentId, parentTempId ? null : fallbackParentTempId);

    if (resolvedParent?.kind === 'existing') {
      setExistingModuleReference(operation, 'parentId', 'parentTempId', resolvedParent.id);
      return;
    }

    if (resolvedParent?.kind === 'temp') {
      setTempModuleReference(operation, 'parentId', 'parentTempId', resolvedParent.id);
      return;
    }

    delete operation.parentId;
  }

  const resolvedParentTempId = getStringField(operation, 'parentTempId');

  if (!resolvedParentTempId) {
    return;
  }

  const resolvedParent = resolveModuleReference(context, resolvedParentTempId, fallbackParentTempId);

  if (resolvedParent?.kind === 'existing') {
    setExistingModuleReference(operation, 'parentId', 'parentTempId', resolvedParent.id);
    return;
  }

  if (resolvedParent?.kind === 'temp') {
    setTempModuleReference(operation, 'parentId', 'parentTempId', resolvedParent.id);
    return;
  }

  delete operation.parentTempId;
}

function repairRequirementCreateOperation(operation: Record<string, unknown>, context: PreviewContext) {
  const moduleId = getStringField(operation, 'moduleId');
  const moduleTempId = getStringField(operation, 'moduleTempId');
  const fallbackSubmoduleTempId = getOnlyValue(context.submoduleTempIds);

  if (moduleId) {
    const resolvedModule = resolveModuleReference(context, moduleId, moduleTempId ? null : fallbackSubmoduleTempId);

    if (resolvedModule?.kind === 'existing') {
      setExistingModuleReference(operation, 'moduleId', 'moduleTempId', resolvedModule.id);
      return;
    }

    if (resolvedModule?.kind === 'temp') {
      setTempModuleReference(operation, 'moduleId', 'moduleTempId', resolvedModule.id);
      return;
    }

    delete operation.moduleId;
  }

  const resolvedModuleTempId = getStringField(operation, 'moduleTempId');

  if (!resolvedModuleTempId) {
    return;
  }

  const resolvedModule = resolveModuleReference(context, resolvedModuleTempId, fallbackSubmoduleTempId);

  if (resolvedModule?.kind === 'existing') {
    setExistingModuleReference(operation, 'moduleId', 'moduleTempId', resolvedModule.id);
    return;
  }

  if (resolvedModule?.kind === 'temp') {
    setTempModuleReference(operation, 'moduleId', 'moduleTempId', resolvedModule.id);
  }
}

function repairRequirementRelationCreateOperation(operation: Record<string, unknown>, context: PreviewContext) {
  for (const [idKey, tempIdKey] of [
    ['sourceRequirementId', 'sourceRequirementTempId'],
    ['targetRequirementId', 'targetRequirementTempId'],
  ] as const) {
    const requirementId = getStringField(operation, idKey);

    if (requirementId) {
      const resolvedRequirement = resolveRequirementReference(context, requirementId);

      if (resolvedRequirement?.kind === 'existing') {
        setExistingRequirementReference(operation, idKey, tempIdKey, resolvedRequirement.id);
        continue;
      }

      if (resolvedRequirement?.kind === 'temp') {
        setTempRequirementReference(operation, idKey, tempIdKey, resolvedRequirement.id);
        continue;
      }
    }

    const requirementTempId = getStringField(operation, tempIdKey);

    if (!requirementTempId) {
      continue;
    }

    const resolvedRequirement = resolveRequirementReference(context, requirementTempId);

    if (resolvedRequirement?.kind === 'existing') {
      setExistingRequirementReference(operation, idKey, tempIdKey, resolvedRequirement.id);
      continue;
    }

    if (resolvedRequirement?.kind === 'temp') {
      setTempRequirementReference(operation, idKey, tempIdKey, resolvedRequirement.id);
    }
  }
}

function repairGeneratedOperation(operation: AssistantGeneratedChange['operation'], context: PreviewContext) {
  const repaired = { ...asRecord(operation) };

  if (repaired.type === 'module.create' || repaired.type === 'module.update') {
    repairModuleCreateOperation(repaired, context);
  }

  if (repaired.type === 'requirement.create' || repaired.type === 'requirement.update') {
    repairRequirementCreateOperation(repaired, context);
  }

  if (repaired.type === 'requirementRelation.create') {
    repairRequirementRelationCreateOperation(repaired, context);
  }

  return repaired;
}

function registerOperationTempId(operation: AssistantOperation, context: PreviewContext) {
  if (!('tempId' in operation) || !operation.tempId) {
    return;
  }

  if (operation.type === 'module.create') {
    context.moduleTempIds.add(operation.tempId);
    addUniqueLookup(context.moduleTempIdsByName, operation.name, operation.tempId);

    if (operation.parentId || operation.parentTempId) {
      context.submoduleTempIds.add(operation.tempId);
    } else {
      context.rootModuleTempIds.add(operation.tempId);
    }
  }

  if (operation.type === 'requirement.create') {
    context.requirementTempIds.add(operation.tempId);
    addUniqueLookup(context.requirementTempIdsByCode, operation.input.title, operation.tempId);
  }
}

function buildRequirementUpdatePreview(
  current: ProjectSnapshot['requirements'][number],
  input: Partial<RequirementEditorInput>,
  targetModule: ProjectSnapshot['modules'][number] | null = null,
) {
  const derivedFromBusinessRequirementId =
    input.derivedFromBusinessRequirementId === undefined
      ? input.derivedFromRequirementId === undefined
        ? current.derivedFromBusinessRequirementId
        : null
      : input.derivedFromBusinessRequirementId;
  const derivedFromRequirementId =
    input.derivedFromRequirementId === undefined
      ? input.derivedFromBusinessRequirementId === undefined
        ? current.parentRequirementId
        : null
      : input.derivedFromRequirementId;

  return {
    title: input.title === undefined ? current.title : input.title,
    description: input.description ?? current.description,
    type: input.type ?? current.type,
    level: input.level ?? current.level,
    priority: input.priority ?? current.priority,
    risk: input.risk ?? current.risk,
    difficulty: input.difficulty ?? current.difficulty,
    status: input.status ?? current.state,
    derivedFromBusinessRequirementId,
    derivedFromRequirementId,
    justification: input.justification ?? current.justification,
    moduleId: targetModule?.id ?? current.moduleId,
    parentModuleId: targetModule ? targetModule.parentId : current.parentModuleId,
  };
}

function buildBusinessRequirementUpdatePreview(
  current: ProjectSnapshot['businessRequirements'][number],
  input: Partial<BusinessRequirementEditorInput>,
) {
  return {
    title: input.title === undefined ? current.title : input.title,
    description: input.description ?? current.description,
    priority: input.priority === undefined ? current.priority : input.priority,
    risk: input.risk === undefined ? current.risk : input.risk,
    categoryId: input.categoryId === undefined ? current.categoryId : input.categoryId,
    sourceTypeId: input.sourceTypeId === undefined ? current.sourceTypeId : input.sourceTypeId,
    scopeAreaIds: input.scopeAreaIds === undefined ? current.scopeAreaIds : input.scopeAreaIds,
    state: input.state ?? current.state,
  };
}

function validateCatalogIds(snapshot: ProjectSnapshot, input: Partial<BusinessRequirementEditorInput>) {
  if (
    input.categoryId &&
    !snapshot.businessRequirementCatalogs.categories.some((category) => category.id === input.categoryId)
  ) {
    throw new Error('La categoría propuesta no existe en este proyecto.');
  }

  if (
    input.sourceTypeId &&
    !snapshot.businessRequirementCatalogs.sourceTypes.some((source) => source.id === input.sourceTypeId)
  ) {
    throw new Error('La fuente propuesta no existe en este proyecto.');
  }

  if (
    input.scopeAreaIds?.some(
      (scopeAreaId) =>
        !snapshot.businessRequirementCatalogs.scopeAreas.some(
          (scopeArea) => scopeArea.id === scopeAreaId && scopeArea.kind === 'INCLUDED',
        ),
    )
  ) {
    throw new Error('El alcance propuesto no existe en los alcances incluidos del proyecto.');
  }
}

function buildChangePreview(
  snapshot: ProjectSnapshot,
  generated: AssistantGeneratedChange,
  context: PreviewContext,
): PersistableAssistantChange {
  const operation = assistantOperationSchema.parse(repairGeneratedOperation(generated.operation, context));
  const dependencyTempIds: string[] = [];

  if ('parentTempId' in operation && operation.parentTempId && !context.moduleTempIds.has(operation.parentTempId)) {
    throw new Error(`El módulo temporal ${operation.parentTempId} no existe en cambios previos.`);
  }

  if ('moduleTempId' in operation && operation.moduleTempId && !context.moduleTempIds.has(operation.moduleTempId)) {
    throw new Error(`El submódulo temporal ${operation.moduleTempId} no existe en cambios previos.`);
  }

  if (
    'sourceRequirementTempId' in operation &&
    operation.sourceRequirementTempId &&
    !context.requirementTempIds.has(operation.sourceRequirementTempId)
  ) {
    throw new Error(`El requerimiento temporal ${operation.sourceRequirementTempId} no existe en cambios previos.`);
  }

  if (
    'targetRequirementTempId' in operation &&
    operation.targetRequirementTempId &&
    !context.requirementTempIds.has(operation.targetRequirementTempId)
  ) {
    throw new Error(`El requerimiento temporal ${operation.targetRequirementTempId} no existe en cambios previos.`);
  }

  if ('parentTempId' in operation && operation.parentTempId) {
    dependencyTempIds.push(operation.parentTempId);
  }

  if ('moduleTempId' in operation && operation.moduleTempId) {
    dependencyTempIds.push(operation.moduleTempId);
  }

  if ('sourceRequirementTempId' in operation && operation.sourceRequirementTempId) {
    dependencyTempIds.push(operation.sourceRequirementTempId);
  }

  if ('targetRequirementTempId' in operation && operation.targetRequirementTempId) {
    dependencyTempIds.push(operation.targetRequirementTempId);
  }

  const entity = getOperationEntity(operation);
  let beforeJson: unknown | null = null;
  let afterJson: unknown | null = null;

  switch (operation.type) {
    case 'project.rename':
      beforeJson = { name: snapshot.project.name };
      afterJson = { name: operation.name };
      break;
    case 'overview.updateBasics':
      requireEntity(
        snapshot.overview.projectTypes.find((projectType) => projectType.id === operation.projectTypeId),
        'El tipo de proyecto propuesto no existe.',
      );
      beforeJson = {
        description: snapshot.overview.description,
        problemStatement: snapshot.overview.problemStatement,
        projectTypeId: snapshot.overview.projectTypeId,
      };
      afterJson = {
        description: operation.description,
        problemStatement: operation.problemStatement,
        projectTypeId: operation.projectTypeId,
      };
      break;
    case 'overview.list.create':
      beforeJson = null;
      afterJson = operation;
      break;
    case 'overview.list.update':
      beforeJson = requireEntity(
        findOverviewItem(snapshot, operation.list, operation.itemId),
        'El elemento del overview no existe.',
      );
      afterJson = { ...asRecord(beforeJson), ...operation };
      break;
    case 'overview.list.delete':
      beforeJson = requireEntity(
        findOverviewItem(snapshot, operation.list, operation.itemId),
        'El elemento del overview no existe.',
      );
      afterJson = null;
      break;
    case 'module.create':
      if (operation.parentId) {
        const parent = requireEntity(
          snapshot.modules.find((module) => module.id === operation.parentId),
          'El módulo padre no existe.',
        );
        if (parent.parentId) {
          throw new Error('Solo se puede crear un submódulo debajo de un módulo raíz.');
        }
      }
      beforeJson = null;
      afterJson = operation;
      break;
    case 'module.update': {
      const current = requireEntity(
        snapshot.modules.find((module) => module.id === operation.moduleId),
        'El módulo no existe.',
      );
      const movesModule = operation.parentId !== undefined || Boolean(operation.parentTempId);
      let targetParentId = current.parentId;

      if (operation.parentId !== undefined) {
        targetParentId = operation.parentId;
      }

      if (operation.parentTempId) {
        if (!context.rootModuleTempIds.has(operation.parentTempId)) {
          throw new Error('El módulo padre temporal debe ser un módulo raíz.');
        }
        targetParentId = operation.parentTempId;
      }

      if (movesModule && targetParentId && targetParentId !== operation.parentTempId) {
        if (targetParentId === current.id) {
          throw new Error('Un módulo no puede moverse debajo de sí mismo.');
        }
        const parent = requireEntity(
          snapshot.modules.find((module) => module.id === targetParentId),
          'El módulo padre no existe.',
        );
        if (parent.parentId) {
          throw new Error('Solo se puede mover un submódulo debajo de un módulo raíz.');
        }
      }

      if (movesModule && targetParentId && current.childIds.length > 0) {
        throw new Error('No se puede mover un módulo con submódulos debajo de otro módulo.');
      }

      if (movesModule && !targetParentId && current.parentId && current.requirementCount > 0) {
        throw new Error('No se puede convertir en módulo raíz un submódulo que contiene requerimientos.');
      }

      beforeJson = current;
      afterJson = {
        ...current,
        parentId: targetParentId,
        name: operation.name ?? current.name,
        description: operation.description === undefined ? current.description : operation.description,
      };
      break;
    }
    case 'module.delete':
      beforeJson = requireEntity(
        snapshot.modules.find((module) => module.id === operation.moduleId),
        'El módulo no existe.',
      );
      afterJson = null;
      break;
    case 'requirement.create': {
      if (!operation.moduleId && !operation.moduleTempId) {
        throw new Error('La creación de requerimientos requiere un submódulo destino.');
      }
      if (operation.moduleId) {
        const targetModule = requireEntity(
          snapshot.modules.find((module) => module.id === operation.moduleId),
          'El submódulo destino no existe.',
        );
        if (!targetModule.parentId) {
          throw new Error('Los requerimientos normales deben crearse dentro de un submódulo.');
        }
      }
      if (
        operation.input.derivedFromBusinessRequirementId &&
        !snapshot.businessRequirements.some((item) => item.id === operation.input.derivedFromBusinessRequirementId)
      ) {
        throw new Error('El requerimiento de negocio origen no existe.');
      }
      if (
        operation.input.derivedFromRequirementId &&
        !snapshot.requirements.some((item) => item.id === operation.input.derivedFromRequirementId)
      ) {
        throw new Error('El requerimiento origen no existe.');
      }
      beforeJson = null;
      afterJson = operation;
      break;
    }
    case 'requirement.update': {
      const current = requireEntity(
        snapshot.requirements.find((requirement) => requirement.id === operation.requirementId),
        'El requerimiento no existe.',
      );
      let targetModule: ProjectSnapshot['modules'][number] | null = null;

      if (operation.moduleId) {
        targetModule = requireEntity(
          snapshot.modules.find((module) => module.id === operation.moduleId),
          'El submódulo destino no existe.',
        );
        if (!targetModule.parentId) {
          throw new Error('Los requerimientos normales deben moverse dentro de un submódulo.');
        }
      }

      if (operation.moduleTempId && !context.submoduleTempIds.has(operation.moduleTempId)) {
        throw new Error('El destino temporal del requerimiento debe ser un submódulo.');
      }

      if (
        operation.input.derivedFromBusinessRequirementId &&
        !snapshot.businessRequirements.some((item) => item.id === operation.input.derivedFromBusinessRequirementId)
      ) {
        throw new Error('El requerimiento de negocio origen no existe.');
      }
      if (
        operation.input.derivedFromRequirementId &&
        !snapshot.requirements.some((item) => item.id === operation.input.derivedFromRequirementId)
      ) {
        throw new Error('El requerimiento origen no existe.');
      }

      beforeJson = current;
      afterJson = {
        ...buildRequirementUpdatePreview(current, operation.input, targetModule),
        ...(operation.moduleTempId ? { moduleId: null, moduleTempId: operation.moduleTempId } : {}),
      };
      break;
    }
    case 'requirement.delete':
      beforeJson = requireEntity(
        snapshot.requirements.find((requirement) => requirement.id === operation.requirementId),
        'El requerimiento no existe.',
      );
      afterJson = null;
      break;
    case 'requirementRelation.create': {
      const sourceReference = operation.sourceRequirementId ?? operation.sourceRequirementTempId;
      const targetReference = operation.targetRequirementId ?? operation.targetRequirementTempId;

      if (!sourceReference || !targetReference) {
        throw new Error('La relacion requiere requerimiento origen y destino.');
      }

      if (sourceReference === targetReference) {
        throw new Error('Un requerimiento no puede relacionarse consigo mismo.');
      }

      if (operation.sourceRequirementId) {
        requireEntity(
          snapshot.requirements.find((requirement) => requirement.id === operation.sourceRequirementId),
          'El requerimiento origen no existe.',
        );
      }

      if (operation.targetRequirementId) {
        requireEntity(
          snapshot.requirements.find((requirement) => requirement.id === operation.targetRequirementId),
          'El requerimiento destino no existe.',
        );
      }

      beforeJson = null;
      afterJson = operation;
      break;
    }
    case 'requirementRelation.delete':
      beforeJson = requireEntity(findRequirementRelation(snapshot, operation.relationId), 'La relacion no existe.');
      afterJson = null;
      break;
    case 'acceptanceCriterion.create':
      beforeJson = requireEntity(
        snapshot.requirements.find((requirement) => requirement.id === operation.requirementId),
        'El requerimiento no existe.',
      );
      afterJson = { text: operation.text };
      break;
    case 'acceptanceCriterion.update': {
      const requirement = requireEntity(
        snapshot.requirements.find((item) => item.id === operation.requirementId),
        'El requerimiento no existe.',
      );
      beforeJson = requireEntity(
        requirement.acceptanceCriteria.find((criterion) => criterion.id === operation.criterionId),
        'El criterio de aceptación no existe.',
      );
      afterJson = { ...asRecord(beforeJson), text: operation.text };
      break;
    }
    case 'businessRequirement.create':
      validateCatalogIds(snapshot, operation.input);
      beforeJson = null;
      afterJson = operation.input;
      break;
    case 'businessRequirement.update': {
      const current = requireEntity(
        snapshot.businessRequirements.find((requirement) => requirement.id === operation.businessRequirementId),
        'El requerimiento de negocio no existe.',
      );
      validateCatalogIds(snapshot, operation.input);
      beforeJson = current;
      afterJson = buildBusinessRequirementUpdatePreview(current, operation.input);
      break;
    }
    case 'businessRequirement.delete':
      beforeJson = requireEntity(
        snapshot.businessRequirements.find((requirement) => requirement.id === operation.businessRequirementId),
        'El requerimiento de negocio no existe.',
      );
      afterJson = null;
      break;
    case 'quality.reevaluate':
      if (operation.target === 'businessRequirement') {
        if (!operation.businessRequirementId) {
          throw new Error('La reevaluación de calidad requiere un requerimiento de negocio.');
        }
        beforeJson = requireEntity(
          snapshot.businessRequirements.find((requirement) => requirement.id === operation.businessRequirementId),
          'El requerimiento de negocio no existe.',
        );
      } else {
        beforeJson = { target: 'projectRequirementSet' };
      }
      afterJson = { target: operation.target };
      break;
    case 'glossary.create':
      beforeJson = null;
      afterJson = { term: operation.term, definition: operation.definition };
      break;
    case 'glossary.update': {
      const current = requireEntity(
        snapshot.glossary.find((term) => term.id === operation.glossaryTermId),
        'El término del glosario no existe.',
      );
      beforeJson = current;
      afterJson = {
        ...current,
        term: operation.term ?? current.term,
        definition: operation.definition ?? current.definition,
      };
      break;
    }
    case 'glossary.delete':
      beforeJson = requireEntity(
        snapshot.glossary.find((term) => term.id === operation.glossaryTermId),
        'El término del glosario no existe.',
      );
      afterJson = null;
      break;
    case 'role.create':
      beforeJson = null;
      afterJson = { name: operation.name, objective: operation.objective };
      break;
    case 'role.update': {
      const current = requireEntity(
        snapshot.roles.find((role) => role.id === operation.roleId),
        'El rol no existe.',
      );
      beforeJson = current;
      afterJson = {
        ...current,
        name: operation.name ?? current.name,
        objective: operation.objective ?? current.objective,
      };
      break;
    }
    case 'role.delete':
      beforeJson = requireEntity(
        snapshot.roles.find((role) => role.id === operation.roleId),
        'El rol no existe.',
      );
      afterJson = null;
      break;
  }

  registerOperationTempId(operation, context);

  return {
    title: generated.title,
    summary: generated.summary,
    operationType: entity.operationType,
    entityType: entity.entityType,
    entityId: typeof entity.entityId === 'string' ? entity.entityId : null,
    operation,
    beforeJson,
    afterJson,
    dependsOnChangeIds: dependencyTempIds,
  };
}

export function buildPersistableChanges(snapshot: ProjectSnapshot, changes: AssistantGeneratedChange[]) {
  const context = createPreviewContext(snapshot);
  return changes.map((change) => buildChangePreview(snapshot, change, context));
}
