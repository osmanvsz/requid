import type {
  AcceptanceCriterionRecord,
  AssistantProposal,
  ProjectModuleNode,
  ProjectRequirementRecord,
  ProjectWorkspaceData,
  RequirementDifficulty,
  RequirementLevel,
  RequirementPriority,
  RequirementRisk,
  RequirementStatus,
  RequirementType,
  WorkspacePatchOperation,
  WorkspaceSearchIndex,
  WorkspaceSearchResult,
} from './types';
import {
  requirementDifficultyLabelOptions,
  requirementLevelLabelOptions,
  requirementPriorityLabelOptions,
  requirementRiskLabelOptions,
  requirementStatusLabelOptions,
  requirementTypeLabelOptions,
} from '#/lib/requirements';

export const requirementTypeOptions: RequirementType[] = [...requirementTypeLabelOptions];

export const requirementLevelOptions: RequirementLevel[] = [...requirementLevelLabelOptions];

export const requirementPriorityOptions: RequirementPriority[] = [...requirementPriorityLabelOptions];

export const requirementRiskOptions: RequirementRisk[] = [...requirementRiskLabelOptions];

export const requirementDifficultyOptions: RequirementDifficulty[] = [...requirementDifficultyLabelOptions];

export const requirementStatusOptions: RequirementStatus[] = [...requirementStatusLabelOptions];

let localCounter = 0;

export function createLocalId(prefix: string) {
  localCounter += 1;
  return `${prefix}-${localCounter.toString(36).padStart(3, '0')}`;
}

export function normalizeQuery(value: string) {
  return value
    .trim()
    .toLocaleLowerCase('es-MX')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

type SearchField = {
  value: string | null | undefined;
  weight: number;
};

export type RequirementFilterSelection = {
  statuses: RequirementStatus[];
  priorities: RequirementPriority[];
};

function scoreSearchField(field: SearchField, normalizedQuery: string) {
  const normalizedValue = normalizeQuery(field.value ?? '');

  if (!normalizedValue || !normalizedQuery) {
    return 0;
  }

  if (normalizedValue === normalizedQuery) {
    return field.weight + 300;
  }

  if (normalizedValue.startsWith(normalizedQuery)) {
    return field.weight + 200;
  }

  if (normalizedValue.includes(normalizedQuery)) {
    return field.weight + 100;
  }

  return 0;
}

function getSearchScore(fields: SearchField[], normalizedQuery: string) {
  return fields.reduce((highestScore, field) => Math.max(highestScore, scoreSearchField(field, normalizedQuery)), 0);
}

function getModulePath(workspace: ProjectWorkspaceData, moduleId: string) {
  const moduleNode = workspace.modulesById[moduleId];
  const parent = moduleNode.parentId ? workspace.modulesById[moduleNode.parentId] : null;
  return parent ? `${parent.name} / ${moduleNode.name}` : moduleNode.name;
}

function getBusinessRequirementStateLabel(state: string) {
  switch (state) {
    case 'PROPOSED':
      return 'Propuesto';
    case 'IN_REVIEW':
      return 'En revisión';
    case 'APPROVED':
      return 'Validado';
    case 'REJECTED':
      return 'Rechazado';
    default:
      return state;
  }
}

function getBusinessPriorityLabel(priority: string | null) {
  switch (priority) {
    case 'LOW':
      return 'Baja';
    case 'MEDIUM':
      return 'Media';
    case 'HIGH':
      return 'Alta';
    case 'CRITICAL':
      return 'Crítica';
    default:
      return null;
  }
}

export function getTopLevelModuleId(workspace: ProjectWorkspaceData, moduleId: string) {
  let currentId = moduleId;
  let currentNode = workspace.modulesById[currentId];

  while (currentNode.parentId) {
    currentId = currentNode.parentId;
    currentNode = workspace.modulesById[currentId];
  }

  return currentId;
}

export function getModuleChildren(workspace: ProjectWorkspaceData, moduleId: string) {
  const moduleNode = workspace.modulesById[moduleId];
  return moduleNode.childIds.map((childId) => workspace.modulesById[childId]);
}

export function createWorkspaceSearchIndex(workspace: ProjectWorkspaceData, query: string): WorkspaceSearchIndex {
  const matchedModuleIds = new Set<string>();
  const matchedRequirementIds = new Set<string>();
  const matchedRoleIds = new Set<string>();
  const matchedGlossaryIds = new Set<string>();
  const matchedBusinessRequirementIds = new Set<string>();
  const results: WorkspaceSearchResult[] = [];

  const normalizedQuery = normalizeQuery(query);

  if (!normalizedQuery) {
    return {
      query,
      matchedModuleIds,
      matchedRequirementIds,
      matchedRoleIds,
      matchedGlossaryIds,
      matchedBusinessRequirementIds,
      results,
      counts: {
        modules: 0,
        requirements: 0,
        roles: 0,
        glossary: 0,
        businessRequirements: 0,
      },
    };
  }

  const includeModuleWithAncestors = (moduleId: string) => {
    let currentId: string | null = moduleId;
    while (currentId) {
      matchedModuleIds.add(currentId);
      currentId = workspace.modulesById[currentId].parentId;
    }
  };

  Object.values(workspace.modulesById).forEach((moduleNode) => {
    const parent = moduleNode.parentId ? workspace.modulesById[moduleNode.parentId] : null;
    const score = getSearchScore(
      [
        { value: moduleNode.name, weight: 120 },
        { value: moduleNode.description, weight: 70 },
        { value: parent?.name, weight: 55 },
      ],
      normalizedQuery,
    );

    if (score > 0) {
      includeModuleWithAncestors(moduleNode.id);
      results.push({
        id: `module:${moduleNode.id}`,
        kind: 'module',
        entityId: moduleNode.id,
        title: moduleNode.name,
        description: moduleNode.description || (parent ? `Submódulo de ${parent.name}` : 'Módulo del proyecto'),
        keywords: [moduleNode.name, moduleNode.description, parent?.name].filter(Boolean).join(' '),
        score,
        badges: [parent ? 'Submódulo' : 'Módulo', `${moduleNode.requirementCount} reqs.`],
        moduleId: moduleNode.id,
      });
    }
  });

  Object.values(workspace.requirementsById).forEach((requirement) => {
    const moduleNode = workspace.modulesById[requirement.moduleId];
    const submoduleNode = workspace.modulesById[requirement.submoduleId];
    const acceptanceCriteriaText = requirement.acceptanceCriteria.map((criterion) => criterion.text);
    const fields: SearchField[] = [
      { value: requirement.code, weight: 140 },
      { value: requirement.title, weight: 130 },
      { value: requirement.text, weight: 90 },
      { value: submoduleNode.name, weight: 75 },
      { value: moduleNode.name, weight: 70 },
      { value: requirement.status, weight: 60 },
      { value: requirement.priority, weight: 60 },
      { value: requirement.type, weight: 45 },
      { value: requirement.level, weight: 40 },
      { value: requirement.justification, weight: 35 },
      ...acceptanceCriteriaText.map((text) => ({ value: text, weight: 35 })),
    ];
    const score = getSearchScore(fields, normalizedQuery);

    if (score > 0) {
      matchedRequirementIds.add(requirement.id);
      includeModuleWithAncestors(requirement.submoduleId);
      results.push({
        id: `requirement:${requirement.id}`,
        kind: 'requirement',
        entityId: requirement.id,
        title: requirement.title || requirement.code,
        description: requirement.text,
        keywords: [
          requirement.code,
          requirement.title,
          requirement.text,
          moduleNode.name,
          submoduleNode.name,
          requirement.status,
          requirement.priority,
          requirement.type,
          requirement.level,
          requirement.justification,
          ...acceptanceCriteriaText,
        ]
          .filter(Boolean)
          .join(' '),
        score,
        badges: [
          requirement.code,
          requirement.status,
          requirement.priority,
          getModulePath(workspace, requirement.submoduleId),
        ],
        moduleId: requirement.moduleId,
        submoduleId: requirement.submoduleId,
      });
    }
  });

  Object.values(workspace.rolesById).forEach((role) => {
    const score = getSearchScore(
      [
        { value: role.name, weight: 100 },
        { value: role.objective, weight: 70 },
      ],
      normalizedQuery,
    );

    if (score > 0) {
      matchedRoleIds.add(role.id);
      results.push({
        id: `role:${role.id}`,
        kind: 'role',
        entityId: role.id,
        title: role.name,
        description: role.objective,
        keywords: [role.name, role.objective].join(' '),
        score,
        badges: ['Rol'],
      });
    }
  });

  Object.values(workspace.glossaryTermsById).forEach((term) => {
    const score = getSearchScore(
      [
        { value: term.term, weight: 100 },
        { value: term.definition, weight: 70 },
      ],
      normalizedQuery,
    );

    if (score > 0) {
      matchedGlossaryIds.add(term.id);
      results.push({
        id: `glossary:${term.id}`,
        kind: 'glossary',
        entityId: term.id,
        title: term.term,
        description: term.definition,
        keywords: [term.term, term.definition].join(' '),
        score,
        badges: ['Glosario'],
      });
    }
  });

  Object.values(workspace.businessRequirementsById).forEach((businessRequirement) => {
    const priorityLabel = getBusinessPriorityLabel(businessRequirement.priority);
    const stateLabel = getBusinessRequirementStateLabel(businessRequirement.state);
    const fields: SearchField[] = [
      { value: businessRequirement.code, weight: 130 },
      { value: businessRequirement.title, weight: 120 },
      { value: businessRequirement.description, weight: 85 },
      { value: stateLabel, weight: 65 },
      { value: priorityLabel, weight: 60 },
      { value: businessRequirement.categoryLabel, weight: 55 },
      { value: businessRequirement.sourceTypeLabel, weight: 50 },
      ...businessRequirement.scopeLabels.map((label) => ({ value: label, weight: 40 })),
    ];
    const score = getSearchScore(fields, normalizedQuery);

    if (score > 0) {
      matchedBusinessRequirementIds.add(businessRequirement.id);
      results.push({
        id: `businessRequirement:${businessRequirement.id}`,
        kind: 'businessRequirement',
        entityId: businessRequirement.id,
        title: businessRequirement.title || businessRequirement.code,
        description: businessRequirement.description,
        keywords: [
          businessRequirement.code,
          businessRequirement.title,
          businessRequirement.description,
          stateLabel,
          priorityLabel,
          businessRequirement.categoryLabel,
          businessRequirement.sourceTypeLabel,
          ...businessRequirement.scopeLabels,
        ]
          .filter(Boolean)
          .join(' '),
        score,
        badges: [businessRequirement.code, stateLabel, priorityLabel].filter(Boolean) as string[],
      });
    }
  });

  results.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }

    return left.title.localeCompare(right.title, 'es-MX');
  });

  return {
    query,
    matchedModuleIds,
    matchedRequirementIds,
    matchedRoleIds,
    matchedGlossaryIds,
    matchedBusinessRequirementIds,
    results,
    counts: {
      modules: results.filter((result) => result.kind === 'module').length,
      requirements: matchedRequirementIds.size,
      roles: matchedRoleIds.size,
      glossary: matchedGlossaryIds.size,
      businessRequirements: matchedBusinessRequirementIds.size,
    },
  };
}

export function requirementMatchesSearch(requirement: ProjectRequirementRecord, searchIndex: WorkspaceSearchIndex) {
  if (!normalizeQuery(searchIndex.query)) {
    return true;
  }

  return searchIndex.matchedRequirementIds.has(requirement.id);
}

export function moduleMatchesSearch(moduleNode: ProjectModuleNode, searchIndex: WorkspaceSearchIndex) {
  if (!normalizeQuery(searchIndex.query)) {
    return true;
  }

  return searchIndex.matchedModuleIds.has(moduleNode.id);
}

export function requirementMatchesFilters(requirement: ProjectRequirementRecord, filters: RequirementFilterSelection) {
  const matchesStatus = filters.statuses.length === 0 || filters.statuses.includes(requirement.status);
  const matchesPriority = filters.priorities.length === 0 || filters.priorities.includes(requirement.priority);

  return matchesStatus && matchesPriority;
}

export function requirementMatchesSearchAndFilters(
  requirement: ProjectRequirementRecord,
  searchIndex: WorkspaceSearchIndex,
  filters: RequirementFilterSelection,
) {
  return requirementMatchesSearch(requirement, searchIndex) && requirementMatchesFilters(requirement, filters);
}

export function filterRequirementsBySearchAndFilters(
  requirements: ProjectRequirementRecord[],
  searchIndex: WorkspaceSearchIndex,
  filters: RequirementFilterSelection,
) {
  return requirements.filter((requirement) => requirementMatchesSearchAndFilters(requirement, searchIndex, filters));
}

export function hasRequirementFilters(filters: RequirementFilterSelection) {
  return filters.statuses.length > 0 || filters.priorities.length > 0;
}

export function countRequirementChildren(workspace: ProjectWorkspaceData, requirementId: string) {
  if (!Object.hasOwn(workspace.requirementsById, requirementId)) {
    return 0;
  }

  return workspace.requirementsById[requirementId].childRequirementIds.length;
}

export function applyWorkspaceOperations(workspace: ProjectWorkspaceData, operations: WorkspacePatchOperation[]) {
  const nextWorkspace = structuredClone(workspace);

  operations.forEach((operation) => {
    switch (operation.type) {
      case 'update-project-name':
        nextWorkspace.project.name = operation.value;
        break;
      case 'update-module':
        nextWorkspace.modulesById[operation.moduleId] = {
          ...nextWorkspace.modulesById[operation.moduleId],
          ...operation.patch,
        };
        break;
      case 'update-requirement':
        nextWorkspace.requirementsById[operation.requirementId] = {
          ...nextWorkspace.requirementsById[operation.requirementId],
          ...operation.patch,
        };
        break;
      case 'append-acceptance-criterion':
        nextWorkspace.requirementsById[operation.requirementId].acceptanceCriteria = [
          ...nextWorkspace.requirementsById[operation.requirementId].acceptanceCriteria,
          operation.criterion,
        ];
        break;
      case 'create-child-requirement': {
        const { requirement } = operation;
        nextWorkspace.requirementsById[requirement.id] = requirement;
        nextWorkspace.modulesById[requirement.submoduleId].requirementIds = [
          ...nextWorkspace.modulesById[requirement.submoduleId].requirementIds,
          requirement.id,
        ];

        if (requirement.parentRequirementId) {
          nextWorkspace.requirementsById[requirement.parentRequirementId].childRequirementIds = [
            ...nextWorkspace.requirementsById[requirement.parentRequirementId].childRequirementIds,
            requirement.id,
          ];
        }
        break;
      }
      case 'update-business-requirement':
        nextWorkspace.businessRequirementsById[operation.businessRequirementId] = {
          ...nextWorkspace.businessRequirementsById[operation.businessRequirementId],
          ...operation.patch,
        };
        break;
      case 'update-role':
        nextWorkspace.rolesById[operation.roleId] = {
          ...nextWorkspace.rolesById[operation.roleId],
          ...operation.patch,
        };
        break;
      case 'update-glossary-term':
        nextWorkspace.glossaryTermsById[operation.glossaryTermId] = {
          ...nextWorkspace.glossaryTermsById[operation.glossaryTermId],
          ...operation.patch,
        };
        break;
    }
  });

  return nextWorkspace;
}

function createCriterion(requirement: ProjectRequirementRecord, text: string): AcceptanceCriterionRecord {
  const nextIndex = requirement.acceptanceCriteria.length + 1;

  return {
    id: createLocalId('criterion'),
    code: `CA-${String(nextIndex).padStart(2, '0')}`,
    text,
  };
}

function createChildRequirement(requirement: ProjectRequirementRecord): ProjectRequirementRecord {
  const nextChildIndex = requirement.childRequirementIds.length + 1;

  return {
    id: createLocalId('requirement'),
    code: `${requirement.code}.${nextChildIndex}`,
    title: 'Asegurar trazabilidad del intento de autenticación',
    text: 'El sistema deberá registrar el resultado de cada intento de autenticación para mantener trazabilidad operativa y facilitar auditorías posteriores.',
    moduleId: requirement.moduleId,
    submoduleId: requirement.submoduleId,
    type: requirement.type,
    level: requirement.level,
    priority: requirement.priority,
    risk: 'Medio',
    difficulty: 'Media',
    status: 'Propuesto',
    version: 1,
    derivedFromBusinessRequirementId: requirement.derivedFromBusinessRequirementId,
    parentRequirementId: requirement.id,
    childRequirementIds: [],
    relatedRequirementIds: [requirement.id],
    relations: [],
    acceptanceCriteria: [],
    justification:
      'Este requerimiento complementa el flujo principal para mejorar la trazabilidad de seguridad y el análisis posterior de incidentes.',
    qualityStatus: {
      verified: false,
      issues: ['Pendiente de revisión'],
      summary: 'El requerimiento propuesto aún no ha sido sometido al análisis de calidad y trazabilidad.',
      score: null,
      state: 'pending',
    },
    qualityAnalysis: null,
    aiSuggestions: [],
    historySummary: 'Generado localmente por el asistente como propuesta de desglose.',
  };
}

export function createAssistantDemoReply(
  message: string,
  workspace: ProjectWorkspaceData,
  requirementId: string | null,
) {
  const targetRequirement = requirementId ? workspace.requirementsById[requirementId] : null;

  if (!targetRequirement) {
    return {
      content:
        'Puedo ayudarte mejor si primero seleccionas un requerimiento o abres su detalle. Así el contexto del cambio queda más preciso.',
      proposals: [] as AssistantProposal[],
    };
  }

  const normalizedMessage = normalizeQuery(message);
  const proposals: AssistantProposal[] = [];

  if (normalizedMessage.includes('criterio') || normalizedMessage.includes('aceptacion')) {
    proposals.push({
      id: createLocalId('proposal'),
      title: `Agregar criterio a ${targetRequirement.code}`,
      description: 'Preparé un criterio de aceptación adicional para validar mejor el comportamiento esperado.',
      operations: [
        {
          type: 'append-acceptance-criterion',
          requirementId: targetRequirement.id,
          criterion: createCriterion(
            targetRequirement,
            'Cuando las credenciales sean válidas, el sistema deberá confirmar el acceso y redirigir al usuario al panel principal en menos de 2 segundos.',
          ),
        },
      ],
    });
  }

  if (
    normalizedMessage.includes('prioridad') ||
    normalizedMessage.includes('urgente') ||
    normalizedMessage.includes('riesgo')
  ) {
    proposals.push({
      id: createLocalId('proposal'),
      title: `Ajustar prioridad de ${targetRequirement.code}`,
      description:
        'Marqué el requerimiento como de alta prioridad y aumenté el riesgo para reflejar su impacto operativo.',
      operations: [
        {
          type: 'update-requirement',
          requirementId: targetRequirement.id,
          patch: {
            priority: 'Alta',
            risk: 'Medio',
            status: 'En revisión',
          },
        },
      ],
    });
  }

  if (
    normalizedMessage.includes('hijo') ||
    normalizedMessage.includes('desglosa') ||
    normalizedMessage.includes('subrequerimiento')
  ) {
    proposals.push({
      id: createLocalId('proposal'),
      title: `Desglosar ${targetRequirement.code}`,
      description: 'Preparé un requerimiento hijo para cubrir trazabilidad del intento de autenticación.',
      operations: [
        {
          type: 'create-child-requirement',
          requirement: createChildRequirement(targetRequirement),
        },
      ],
    });
  }

  if (normalizedMessage.includes('titulo') || normalizedMessage.includes('renombra')) {
    proposals.push({
      id: createLocalId('proposal'),
      title: `Refinar título de ${targetRequirement.code}`,
      description:
        'Hice el título más específico para que la intención del requerimiento sea más clara al leerlo fuera de contexto.',
      operations: [
        {
          type: 'update-requirement',
          requirementId: targetRequirement.id,
          patch: {
            title: 'Validar inicio de sesión con credenciales institucionales',
          },
        },
      ],
    });
  }

  if (proposals.length === 0) {
    proposals.push(
      {
        id: createLocalId('proposal'),
        title: `Mejorar redacción de ${targetRequirement.code}`,
        description: 'Ajusté el texto principal para que la condición y el resultado esperado queden más explícitos.',
        operations: [
          {
            type: 'update-requirement',
            requirementId: targetRequirement.id,
            patch: {
              text: 'El sistema deberá permitir al usuario iniciar sesión ingresando su número de empleado y contraseña institucional, validando ambas credenciales antes de habilitar el acceso.',
            },
          },
        ],
      },
      {
        id: createLocalId('proposal'),
        title: `Completar aceptación de ${targetRequirement.code}`,
        description: 'Añadí un criterio de aceptación orientado a respuesta del sistema y experiencia del usuario.',
        operations: [
          {
            type: 'append-acceptance-criterion',
            requirementId: targetRequirement.id,
            criterion: createCriterion(
              targetRequirement,
              'Cuando el usuario ingrese datos inválidos, el sistema deberá informar la causa del rechazo sin borrar la información válida ya capturada.',
            ),
          },
        ],
      },
    );
  }

  return {
    content:
      'Listo. Preparé cambios localmente para que puedas revisarlos antes de aplicarlos. Si quieres, puedo seguir refinando el mismo requerimiento o desglosarlo todavía más.',
    proposals,
  };
}
