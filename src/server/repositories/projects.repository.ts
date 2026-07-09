import { prisma } from '#/db';
import {
  FilePurpose,
  Prisma,
  ProjectInitialDataStage,
  ProjectInitialDataStatus,
  ProjectScopeKind,
  ProjectStatus,
  QualityAnalysisStatus,
  RequirementSetQualityScopeType,
  RequirementState,
  StorageProvider,
} from '#/generated/prisma/client';
import type {
  BusinessRequirementQualityAttributeName,
  RequirementPriority,
  RequirementRisk,
  RequirementHistorySource,
  RequirementQualityAttributeName,
  RequirementRelationType,
  RequirementSetQualityAttributeName,
  RequirementType,
} from '#/generated/prisma/client';
import type {
  BusinessRequirementCatalogs,
  BusinessRequirementEditorInput,
  BusinessRequirementRecord,
  BusinessRequirementQualityRecord,
  ClarifyingOptionInput,
  ClarifyingQuestionInput,
  DerivedRequirementSummaryRecord,
  GlossaryTermRecord,
  ProjectModuleRecord,
  RequirementQualityRecord,
  ProjectRequirementSetQualityRecord,
  ProjectRoleInput,
  ProjectRoleRecord,
  StakeholderInput,
  ClarifyingAnswerInput,
} from '#/server/schemas/project.schema';
import type { InitialProjectDataGeneration } from '#/server/schemas/ai.schema';
import { buildRequirementQualityStatus, requirementCodePrefixesByType } from '#/lib/requirements';
import { logServerError, logServerInfo } from '#/server/logging';

export type UploadedProjectFile = {
  uploadedById: string;
  bucket: string;
  objectKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

export type ClarifyingQuestionSnapshot = {
  externalQuestionId: string;
  question: string;
  kind: ClarifyingQuestionInput['kind'];
  selectedOptionExternalId: string | null;
  selectedOptionExternalIds: string[];
  freeTextAnswer: string | null;
  options: ClarifyingOptionInput[];
};

export type ProjectClarifyingQuestionRecord = {
  id: string;
  externalQuestionId: string;
  question: string;
  kind: string;
  selectedOptionExternalId: string | null;
  selectedOptionExternalIds: Prisma.JsonValue | null;
  freeTextAnswer: string | null;
  sortOrder: number;
  options: Array<{
    id: string;
    externalOptionId: string;
    label: string;
    sortOrder: number;
  }>;
};

export type CreateProjectGraphInput = {
  ownerId: string;
  languageId: string;
  projectTypeId: string;
  name: string;
  description: string;
  problemStatement: string;
  objectives: string[];
  scopeIncluded: string[];
  scopeExcluded: string[];
  assumptions: string[];
  dependencies: string[];
  restrictions: string[];
  roles: ProjectRoleInput[];
  stakeholders: StakeholderInput[];
  clarifyingQuestions: ClarifyingQuestionSnapshot[];
  uploadedFile?: UploadedProjectFile;
};

export type WorkspaceRequirementRecord = {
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
  relations: WorkspaceRequirementRelationRecord[];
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
    state: 'pending' | 'ready' | 'outdated' | 'failed';
  };
  qualityAnalysis: RequirementQualityRecord | null;
  aiSuggestions: WorkspaceRequirementAiSuggestionRecord[];
  historySummary: string;
};

export type WorkspaceRequirementAiSuggestionRecord = {
  id: string;
  kind: string;
  status: string;
  title: string | null;
  message: string;
  fingerprint: string;
  details: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
};

export type WorkspaceRequirementRelationRecord = {
  id: string;
  type: RequirementRelationType;
  direction: 'outgoing' | 'incoming';
  sourceRequirementId: string;
  targetRequirementId: string;
  relatedRequirementId: string;
  relatedRequirementCode: string | null;
  relatedRequirementTitle: string | null;
  relatedRequirementDescription: string;
};

export type ProjectModulesWorkspaceRecord = {
  modules: ProjectModuleRecord[];
  requirements: WorkspaceRequirementRecord[];
  requirementSetQualityAnalyses: ProjectRequirementSetQualityRecord[];
};

export type ProjectBusinessRequirementsWorkspaceRecord = {
  businessRequirements: BusinessRequirementRecord[];
  requirementSetQualityAnalysis: ProjectRequirementSetQualityRecord | null;
  requirementSetQualityAnalyses: ProjectRequirementSetQualityRecord[];
};

const qualityContextListLimit = 40;
const structureSuggestionContextRequirementLimit = 40;

export type RequirementSetQualityScopeRecord =
  | { scopeType: RequirementSetQualityScopeType.PROJECT; moduleId?: null }
  | { scopeType: RequirementSetQualityScopeType.BUSINESS_REQUIREMENTS; moduleId?: null }
  | { scopeType: RequirementSetQualityScopeType.MODULE; moduleId: string };

export function getRequirementSetQualityScopeKey(scope: RequirementSetQualityScopeRecord) {
  if (scope.scopeType === RequirementSetQualityScopeType.MODULE) {
    return `MODULE:${scope.moduleId}`;
  }

  return scope.scopeType;
}

type RequirementUpdateInput = {
  moduleId?: string;
  title: string | null;
  description: string;
  type: string;
  level: string;
  priority: string;
  risk: string;
  difficulty: string;
  state: string;
  derivedFromBusinessRequirementId: string | null;
  derivedFromRequirementId: string | null;
  justification: string;
};

export type PersistRequirementHistoryEventInput = {
  projectId: string;
  requirementId: string;
  userId: string | null;
  source: RequirementHistorySource;
  operationType: string;
  title: string;
  summary: string;
  beforeJson: unknown | null;
  afterJson: unknown | null;
  changedFields: string[];
};

export type PersistAuditEventInput = {
  projectId: string;
  userId: string | null;
  entityType: string;
  entityId: string | null;
  operationType: string;
  source: string;
  beforeJson: unknown | null;
  afterJson: unknown | null;
  metadata?: unknown | null;
};

function asJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function businessRequirementUpdateData(input: BusinessRequirementEditorInput, categoryId: string | null) {
  return {
    title: input.title?.trim() || null,
    description: input.description.trim(),
    priority: input.priority ?? null,
    risk: input.risk ?? null,
    state: input.state,
    categoryId,
    sourceTypeId: input.sourceTypeId,
  };
}

function businessRequirementScopeCreateManyData(businessRequirementId: string, scopeAreaIds: string[]) {
  return Array.from(new Set(scopeAreaIds)).map((scopeAreaId) => ({
    businessRequirementId,
    scopeAreaId,
  }));
}

export async function findById(projectId: string) {
  return prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, name: true, ownerId: true, deletedAt: true },
  });
}

export async function findByIdWithOwner(projectId: string) {
  return prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      ownerId: true,
      deletedAt: true,
      owner: {
        select: {
          id: true,
          name: true,
          imageUrl: true,
          email: true,
        },
      },
    },
  });
}

export async function touchProject(projectId: string) {
  return prisma.project.update({
    where: { id: projectId },
    data: { updatedAt: new Date() },
    select: { id: true, updatedAt: true },
  });
}

export async function findGlossaryTermsByProjectId(projectId: string): Promise<GlossaryTermRecord[]> {
  return prisma.glossaryTerm.findMany({
    where: { projectId },
    orderBy: [{ term: 'asc' }],
    select: {
      id: true,
      term: true,
      definition: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function findGlossaryTermById(projectId: string, glossaryTermId: string) {
  return prisma.glossaryTerm.findFirst({
    where: {
      id: glossaryTermId,
      projectId,
    },
    select: {
      id: true,
      term: true,
      definition: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function findGlossaryTermByTerm(projectId: string, term: string) {
  return prisma.glossaryTerm.findFirst({
    where: {
      projectId,
      term: {
        equals: term,
        mode: Prisma.QueryMode.insensitive,
      },
    },
    select: {
      id: true,
      term: true,
    },
  });
}

export async function createGlossaryTerm(projectId: string, term: string, definition: string) {
  return prisma.glossaryTerm.create({
    data: {
      projectId,
      term,
      definition,
    },
    select: {
      id: true,
      term: true,
      definition: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updateGlossaryTerm(_projectId: string, glossaryTermId: string, term: string, definition: string) {
  return prisma.glossaryTerm.update({
    where: {
      id: glossaryTermId,
    },
    data: {
      term,
      definition,
    },
    select: {
      id: true,
      term: true,
      definition: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function deleteGlossaryTerm(_projectId: string, glossaryTermId: string) {
  return prisma.glossaryTerm.delete({
    where: {
      id: glossaryTermId,
    },
    select: {
      id: true,
    },
  });
}

export async function findRolesByProjectId(projectId: string): Promise<ProjectRoleRecord[]> {
  return prisma.projectRole.findMany({
    where: { projectId },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      objective: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function findRoleById(projectId: string, roleId: string) {
  return prisma.projectRole.findFirst({
    where: {
      id: roleId,
      projectId,
    },
    select: {
      id: true,
      name: true,
      objective: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function findRoleByName(projectId: string, name: string) {
  return prisma.projectRole.findFirst({
    where: {
      projectId,
      name: {
        equals: name,
        mode: Prisma.QueryMode.insensitive,
      },
    },
    select: {
      id: true,
      name: true,
    },
  });
}

export async function getNextProjectRoleSortOrder(projectId: string) {
  const result = await prisma.projectRole.aggregate({
    where: { projectId },
    _max: { sortOrder: true },
  });

  return (result._max.sortOrder ?? 0) + 1;
}

export async function createProjectRole(projectId: string, name: string, objective: string) {
  const sortOrder = await getNextProjectRoleSortOrder(projectId);

  return prisma.projectRole.create({
    data: {
      projectId,
      name,
      objective,
      sortOrder,
    },
    select: {
      id: true,
      name: true,
      objective: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updateProjectRole(_projectId: string, roleId: string, name: string, objective: string) {
  return prisma.projectRole.update({
    where: {
      id: roleId,
    },
    data: {
      name,
      objective,
    },
    select: {
      id: true,
      name: true,
      objective: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function deleteProjectRole(_projectId: string, roleId: string) {
  return prisma.projectRole.delete({
    where: {
      id: roleId,
    },
    select: {
      id: true,
    },
  });
}

const requirementTypeLabelMap = {
  FUNCTIONAL: 'Funcional',
  NON_FUNCTIONAL: 'No funcional',
  INTERFACE: 'Interfaz',
  DATA: 'Datos',
  CONSTRAINT: 'Restricción',
  OTHER: 'Otro',
} as const;

const requirementLevelLabelMap = {
  BUSINESS: 'Negocio',
  USER: 'Usuario',
  SYSTEM: 'Sistema',
  SOFTWARE: 'Software',
} as const;

const requirementPriorityLabelMap = {
  LOW: 'Baja',
  MEDIUM: 'Media',
  HIGH: 'Alta',
  CRITICAL: 'Crítica',
} as const;

const requirementRiskLabelMap = {
  LOW: 'Bajo',
  MEDIUM: 'Medio',
  HIGH: 'Alto',
} as const;

const requirementDifficultyLabelMap = {
  EASY: 'Fácil',
  MEDIUM: 'Media',
  HARD: 'Alta',
} as const;

const requirementStateLabelMap = {
  PROPOSED: 'Propuesto',
  IN_REVIEW: 'En revisión',
  APPROVED: 'Validado',
  REJECTED: 'Rechazado',
} as const;

function mapBusinessRequirementQualityAnalysis(
  analysis: {
    status: QualityAnalysisStatus;
    overallScore: number | null;
    isPassing: boolean | null;
    summary: string | null;
    updatedAt: Date;
    attributes: Array<{
      attribute: BusinessRequirementQualityAttributeName;
      score: number;
      passed: boolean;
      message: string;
      sortOrder: number;
    }>;
  } | null,
): BusinessRequirementQualityRecord {
  if (!analysis) {
    return {
      status: QualityAnalysisStatus.FAILED,
      overallScore: null,
      isPassing: null,
      summary: 'Todavía no se ha ejecutado el análisis de calidad.',
      updatedAt: null,
      attributes: [],
    };
  }

  return {
    status: analysis.status,
    overallScore: analysis.overallScore,
    isPassing: analysis.isPassing,
    summary: analysis.summary,
    updatedAt: analysis.updatedAt,
    attributes: analysis.attributes.map((attribute) => ({
      attribute: attribute.attribute,
      score: attribute.score,
      passed: attribute.passed,
      message: attribute.message,
      sortOrder: attribute.sortOrder,
    })),
  };
}

function mapProjectRequirementSetQualityAnalysis(
  analysis: {
    id: string;
    scopeType: RequirementSetQualityScopeType;
    scopeKey: string;
    moduleId: string | null;
    status: QualityAnalysisStatus;
    overallScore: number | null;
    isPassing: boolean | null;
    summary: string | null;
    updatedAt: Date;
    attributes: Array<{
      attribute: RequirementSetQualityAttributeName;
      score: number;
      passed: boolean;
      message: string;
      sortOrder: number;
    }>;
  } | null,
): ProjectRequirementSetQualityRecord | null {
  if (!analysis) {
    return null;
  }

  return {
    id: analysis.id,
    scopeType: analysis.scopeType,
    scopeKey: analysis.scopeKey,
    moduleId: analysis.moduleId,
    status: analysis.status,
    overallScore: analysis.overallScore,
    isPassing: analysis.isPassing,
    summary: analysis.summary,
    updatedAt: analysis.updatedAt,
    attributes: analysis.attributes.map((attribute) => ({
      attribute: attribute.attribute,
      score: attribute.score,
      passed: attribute.passed,
      message: attribute.message,
      sortOrder: attribute.sortOrder,
    })),
  };
}

function mapRequirementQualityAnalysis(
  analysis: {
    status: QualityAnalysisStatus;
    overallScore: number | null;
    isPassing: boolean | null;
    summary: string | null;
    updatedAt: Date;
    attributes: Array<{
      attribute: RequirementQualityAttributeName;
      score: number;
      passed: boolean;
      message: string;
      reason: string | null;
      recommendation: string | null;
      sortOrder: number;
    }>;
  } | null,
  requirementUpdatedAt: Date,
): RequirementQualityRecord | null {
  if (!analysis) {
    return null;
  }

  return {
    status: analysis.status,
    overallScore: analysis.overallScore,
    isPassing: analysis.isPassing,
    summary: analysis.summary,
    updatedAt: analysis.updatedAt,
    isStale: requirementUpdatedAt.getTime() > analysis.updatedAt.getTime(),
    attributes: analysis.attributes.map((attribute) => ({
      attribute: attribute.attribute,
      score: attribute.score,
      passed: attribute.passed,
      message: attribute.message,
      reason: attribute.reason,
      recommendation: attribute.recommendation,
      sortOrder: attribute.sortOrder,
    })),
  };
}

function mapDerivedRequirementSummary(requirement: {
  id: string;
  code: string | null;
  title: string | null;
  description: string;
  moduleId: string | null;
  module: {
    id: string;
    name: string;
  } | null;
}): DerivedRequirementSummaryRecord {
  return {
    id: requirement.id,
    code: requirement.code,
    title: requirement.title,
    description: requirement.description,
    moduleId: requirement.moduleId,
    moduleName: requirement.module?.name ?? null,
  };
}

function mapBusinessRequirementRecord(requirement: {
  id: string;
  code: string | null;
  title: string | null;
  description: string;
  version: number;
  priority: RequirementPriority | null;
  risk: RequirementRisk | null;
  state: string;
  categoryId: string | null;
  sourceTypeId: string | null;
  createdAt: Date;
  updatedAt: Date;
  category: { name: string } | null;
  sourceType: { name: string } | null;
  scopes: Array<{
    scopeArea: {
      id: string;
      description: string;
    };
  }>;
  derivedRequirements: Array<{
    id: string;
    code: string | null;
    title: string | null;
    description: string;
    moduleId: string | null;
    module: {
      id: string;
      name: string;
    } | null;
  }>;
  qualityAnalysis: {
    status: QualityAnalysisStatus;
    overallScore: number | null;
    isPassing: boolean | null;
    summary: string | null;
    updatedAt: Date;
    attributes: Array<{
      attribute: BusinessRequirementQualityAttributeName;
      score: number;
      passed: boolean;
      message: string;
      sortOrder: number;
    }>;
  } | null;
}): BusinessRequirementRecord {
  const scopeEntries = requirement.scopes.map((scope) => ({
    id: scope.scopeArea.id,
    label: scope.scopeArea.description,
  }));
  const uniqueScopes = Array.from(new Map(scopeEntries.map((entry) => [entry.id, entry])).values());

  return {
    id: requirement.id,
    code: requirement.code ?? '',
    title: requirement.title,
    description: requirement.description,
    version: requirement.version,
    priority: requirement.priority,
    risk: requirement.risk,
    state: requirement.state as never,
    categoryId: requirement.categoryId,
    categoryLabel: requirement.category?.name ?? null,
    sourceTypeId: requirement.sourceTypeId,
    sourceTypeLabel: requirement.sourceType?.name ?? null,
    scopeAreaIds: uniqueScopes.map((scope) => scope.id),
    scopeLabels: uniqueScopes.map((scope) => scope.label),
    derivedRequirementSummaries: requirement.derivedRequirements.map(mapDerivedRequirementSummary),
    qualityAnalysis: mapBusinessRequirementQualityAnalysis(requirement.qualityAnalysis),
    createdAt: requirement.createdAt,
    updatedAt: requirement.updatedAt,
  };
}

function mapOutgoingRequirementRelation(relation: {
  id: string;
  type: RequirementRelationType;
  sourceRequirementId: string;
  targetRequirementId: string;
  targetRequirement: {
    id: string;
    code: string | null;
    title: string | null;
    description: string;
  };
}): WorkspaceRequirementRelationRecord {
  return {
    id: relation.id,
    type: relation.type,
    direction: 'outgoing',
    sourceRequirementId: relation.sourceRequirementId,
    targetRequirementId: relation.targetRequirementId,
    relatedRequirementId: relation.targetRequirement.id,
    relatedRequirementCode: relation.targetRequirement.code,
    relatedRequirementTitle: relation.targetRequirement.title,
    relatedRequirementDescription: relation.targetRequirement.description,
  };
}

function mapIncomingRequirementRelation(relation: {
  id: string;
  type: RequirementRelationType;
  sourceRequirementId: string;
  targetRequirementId: string;
  sourceRequirement: {
    id: string;
    code: string | null;
    title: string | null;
    description: string;
  };
}): WorkspaceRequirementRelationRecord {
  return {
    id: relation.id,
    type: relation.type,
    direction: 'incoming',
    sourceRequirementId: relation.sourceRequirementId,
    targetRequirementId: relation.targetRequirementId,
    relatedRequirementId: relation.sourceRequirement.id,
    relatedRequirementCode: relation.sourceRequirement.code,
    relatedRequirementTitle: relation.sourceRequirement.title,
    relatedRequirementDescription: relation.sourceRequirement.description,
  };
}

export async function findModulesWorkspaceByProjectId(projectId: string): Promise<ProjectModulesWorkspaceRecord> {
  const [modules, requirements, setQualityAnalyses] = await Promise.all([
    prisma.projectModule.findMany({
      where: { projectId },
      orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        parentId: true,
        name: true,
        description: true,
        sortOrder: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            requirements: true,
          },
        },
      },
    }),
    prisma.requirement.findMany({
      where: { projectId },
      orderBy: [{ code: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        code: true,
        title: true,
        description: true,
        moduleId: true,
        version: true,
        type: true,
        level: true,
        priority: true,
        risk: true,
        difficulty: true,
        state: true,
        derivedFromBusinessRequirementId: true,
        derivedFromRequirementId: true,
        createdAt: true,
        updatedAt: true,
        module: {
          select: {
            id: true,
            parentId: true,
          },
        },
        childRequirements: {
          select: {
            id: true,
          },
        },
        acceptanceCriteria: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: {
            id: true,
            code: true,
            text: true,
          },
        },
        justification: {
          select: {
            text: true,
          },
        },
        qualityAnalysis: {
          select: {
            status: true,
            overallScore: true,
            isPassing: true,
            summary: true,
            updatedAt: true,
            attributes: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
              select: {
                attribute: true,
                score: true,
                passed: true,
                message: true,
                reason: true,
                recommendation: true,
                sortOrder: true,
              },
            },
          },
        },
        outgoingRelations: {
          select: {
            id: true,
            type: true,
            sourceRequirementId: true,
            targetRequirementId: true,
            targetRequirement: {
              select: {
                id: true,
                code: true,
                title: true,
                description: true,
              },
            },
          },
        },
        incomingRelations: {
          select: {
            id: true,
            type: true,
            sourceRequirementId: true,
            targetRequirementId: true,
            sourceRequirement: {
              select: {
                id: true,
                code: true,
                title: true,
                description: true,
              },
            },
          },
        },
        aiSuggestions: {
          where: {
            status: 'PENDING',
          },
          orderBy: [{ createdAt: 'desc' }],
          select: {
            id: true,
            kind: true,
            status: true,
            title: true,
            message: true,
            fingerprint: true,
            details: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    }),
    prisma.projectRequirementSetQualityAnalysis.findMany({
      where: { projectId },
      orderBy: [{ scopeType: 'asc' }, { scopeKey: 'asc' }],
      select: {
        id: true,
        scopeType: true,
        scopeKey: true,
        moduleId: true,
        status: true,
        overallScore: true,
        isPassing: true,
        summary: true,
        updatedAt: true,
        attributes: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: {
            attribute: true,
            score: true,
            passed: true,
            message: true,
            sortOrder: true,
          },
        },
      },
    }),
  ]);

  const childIdsByParent = new Map<string, string[]>();
  modules.forEach((module) => {
    if (!module.parentId) {
      return;
    }

    const next = childIdsByParent.get(module.parentId) ?? [];
    next.push(module.id);
    childIdsByParent.set(module.parentId, next);
  });

  return {
    modules: modules.map((module) => ({
      id: module.id,
      parentId: module.parentId,
      name: module.name,
      description: module.description,
      sortOrder: module.sortOrder,
      childIds: childIdsByParent.get(module.id) ?? [],
      requirementCount: module._count.requirements,
      createdAt: module.createdAt,
      updatedAt: module.updatedAt,
    })),
    requirements: requirements
      .filter((requirement) => requirement.moduleId)
      .map((requirement) => {
        const qualityAnalysis = mapRequirementQualityAnalysis(requirement.qualityAnalysis, requirement.updatedAt);
        const qualityStatus = buildRequirementQualityStatus({
          description: requirement.description,
          acceptanceCriteria: requirement.acceptanceCriteria,
          justification: requirement.justification?.text ?? '',
          qualityAnalysis,
        });
        const relatedRequirementIds = Array.from(
          new Set([
            ...requirement.outgoingRelations.map((relation) => relation.targetRequirementId),
            ...requirement.incomingRelations.map((relation) => relation.sourceRequirementId),
          ]),
        );
        const relations = [
          ...requirement.outgoingRelations.map(mapOutgoingRequirementRelation),
          ...requirement.incomingRelations.map(mapIncomingRequirementRelation),
        ];

        return {
          id: requirement.id,
          code: requirement.code ?? 'RQ-SIN-CODIGO',
          title: requirement.title ?? 'Sin título',
          description: requirement.description,
          moduleId: requirement.moduleId!,
          parentModuleId: requirement.module?.parentId ?? null,
          type: requirement.type ? requirementTypeLabelMap[requirement.type] : 'Funcional',
          level: requirement.level ? requirementLevelLabelMap[requirement.level] : 'Software',
          priority: requirementPriorityLabelMap[requirement.priority!],
          risk: requirementRiskLabelMap[requirement.risk!],
          difficulty: requirement.difficulty ? requirementDifficultyLabelMap[requirement.difficulty] : 'Media',
          state: requirementStateLabelMap[requirement.state],
          version: requirement.version,
          derivedFromBusinessRequirementId: requirement.derivedFromBusinessRequirementId,
          parentRequirementId: requirement.derivedFromRequirementId,
          childRequirementIds: requirement.childRequirements.map((child) => child.id),
          relatedRequirementIds,
          relations,
          acceptanceCriteria: requirement.acceptanceCriteria.map((criterion, index) => ({
            id: criterion.id,
            code: criterion.code ?? `CA-${String(index + 1).padStart(2, '0')}`,
            text: criterion.text,
          })),
          justification: requirement.justification?.text ?? '',
          qualityStatus,
          qualityAnalysis,
          aiSuggestions: requirement.aiSuggestions,
          historySummary: `Última actualización registrada el ${requirement.createdAt.toLocaleDateString('es-MX')}.`,
        };
      }),
    requirementSetQualityAnalyses: setQualityAnalyses.map(mapProjectRequirementSetQualityAnalysis).filter(Boolean),
  };
}

export async function findWorkspaceRequirementById(projectId: string, requirementId: string) {
  const workspace = await findModulesWorkspaceByProjectId(projectId);
  return workspace.requirements.find((requirement) => requirement.id === requirementId) ?? null;
}

export async function createRequirementHistoryEvent(input: PersistRequirementHistoryEventInput) {
  return prisma.requirementHistoryEvent.create({
    data: {
      projectId: input.projectId,
      requirementId: input.requirementId,
      userId: input.userId,
      source: input.source,
      operationType: input.operationType,
      title: input.title,
      summary: input.summary,
      beforeJson: input.beforeJson == null ? Prisma.JsonNull : asJson(input.beforeJson),
      afterJson: input.afterJson == null ? Prisma.JsonNull : asJson(input.afterJson),
      changedFields: input.changedFields,
    },
    select: {
      id: true,
    },
  });
}

export async function createAuditEvent(input: PersistAuditEventInput) {
  return prisma.auditEvent.create({
    data: {
      projectId: input.projectId,
      userId: input.userId,
      entityType: input.entityType,
      entityId: input.entityId,
      operationType: input.operationType,
      source: input.source,
      beforeJson: input.beforeJson == null ? Prisma.JsonNull : asJson(input.beforeJson),
      afterJson: input.afterJson == null ? Prisma.JsonNull : asJson(input.afterJson),
      metadata: input.metadata == null ? Prisma.JsonNull : asJson(input.metadata),
    },
  });
}

export async function findRequirementManualHistoryEvents(projectId: string, requirementId: string) {
  return prisma.requirementHistoryEvent.findMany({
    where: {
      projectId,
      requirementId,
    },
    orderBy: [{ createdAt: 'desc' }],
    take: 100,
    select: {
      id: true,
      source: true,
      operationType: true,
      title: true,
      summary: true,
      beforeJson: true,
      afterJson: true,
      changedFields: true,
      createdAt: true,
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
  });
}

export async function findRequirementAssistantHistoryEvents(projectId: string, requirementId: string) {
  const changes = await prisma.assistantProposalChange.findMany({
    where: {
      status: 'APPLIED',
      proposal: {
        thread: {
          projectId,
        },
      },
      OR: [
        {
          entityType: 'requirement',
          entityId: requirementId,
        },
        {
          entityType: 'acceptanceCriterion',
        },
      ],
    },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
    take: 150,
    select: {
      id: true,
      operationType: true,
      entityType: true,
      entityId: true,
      title: true,
      summary: true,
      operation: true,
      beforeJson: true,
      afterJson: true,
      createdAt: true,
      updatedAt: true,
      actionLogs: {
        where: {
          action: 'CHANGE_APPLIED',
        },
        orderBy: [{ createdAt: 'desc' }],
        take: 1,
        select: {
          createdAt: true,
          user: {
            select: {
              name: true,
              email: true,
            },
          },
        },
      },
    },
  });

  return changes.filter((change) => {
    if (change.entityType === 'requirement') {
      return change.entityId === requirementId;
    }

    const operation = change.operation;
    return (
      operation != null &&
      typeof operation === 'object' &&
      !Array.isArray(operation) &&
      'requirementId' in operation &&
      operation.requirementId === requirementId
    );
  });
}

export async function findRequirementQualityContextById(projectId: string, requirementId: string) {
  const requirement = await prisma.requirement.findFirst({
    where: {
      id: requirementId,
      projectId,
    },
    select: {
      id: true,
      projectId: true,
      code: true,
      title: true,
      description: true,
      type: true,
      level: true,
      priority: true,
      risk: true,
      difficulty: true,
      state: true,
      version: true,
      module: {
        select: {
          id: true,
          name: true,
          description: true,
          parent: {
            select: {
              id: true,
              name: true,
              description: true,
            },
          },
        },
      },
      derivedFromBusinessRequirement: {
        select: {
          id: true,
          code: true,
          title: true,
          description: true,
        },
      },
      parentRequirement: {
        select: {
          id: true,
          code: true,
          title: true,
          description: true,
          type: true,
          level: true,
          state: true,
        },
      },
      acceptanceCriteria: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          code: true,
          text: true,
        },
      },
      justification: {
        select: {
          text: true,
        },
      },
      qualityAnalysis: {
        select: {
          status: true,
          overallScore: true,
          isPassing: true,
          summary: true,
          attributes: {
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            select: {
              attribute: true,
              score: true,
              passed: true,
              message: true,
              reason: true,
              recommendation: true,
              sortOrder: true,
            },
          },
        },
      },
      outgoingRelations: {
        orderBy: [{ createdAt: 'asc' }],
        select: {
          id: true,
          type: true,
          sourceRequirementId: true,
          targetRequirementId: true,
          targetRequirement: {
            select: {
              id: true,
              code: true,
              title: true,
              description: true,
              type: true,
              level: true,
              state: true,
            },
          },
        },
      },
      incomingRelations: {
        orderBy: [{ createdAt: 'asc' }],
        select: {
          id: true,
          type: true,
          sourceRequirementId: true,
          targetRequirementId: true,
          sourceRequirement: {
            select: {
              id: true,
              code: true,
              title: true,
              description: true,
              type: true,
              level: true,
              state: true,
            },
          },
        },
      },
    },
  });

  if (!requirement) {
    return null;
  }

  const sameModuleRequirements = requirement.module?.id
    ? await prisma.requirement.findMany({
        where: {
          projectId,
          moduleId: requirement.module.id,
          id: {
            not: requirement.id,
          },
        },
        orderBy: [{ code: 'asc' }, { createdAt: 'asc' }],
        take: qualityContextListLimit,
        select: {
          id: true,
          code: true,
          title: true,
          description: true,
          type: true,
          level: true,
          state: true,
        },
      })
    : [];

  return {
    ...requirement,
    sameModuleRequirements,
  };
}

export async function findRequirementStructureSuggestionContextById(projectId: string, requirementId: string) {
  const [project, requirement, modules, candidateRequirements, directRelations] = await Promise.all([
    prisma.project.findFirst({
      where: {
        id: projectId,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        description: true,
        problemStatement: true,
        language: {
          select: {
            name: true,
            nativeName: true,
          },
        },
      },
    }),
    prisma.requirement.findFirst({
      where: {
        id: requirementId,
        projectId,
      },
      select: {
        id: true,
        code: true,
        title: true,
        description: true,
        type: true,
        level: true,
        state: true,
        moduleId: true,
        module: {
          select: {
            id: true,
            name: true,
            description: true,
            parent: {
              select: {
                id: true,
                name: true,
                description: true,
              },
            },
          },
        },
        derivedFromBusinessRequirement: {
          select: {
            id: true,
            code: true,
            title: true,
            description: true,
          },
        },
        parentRequirement: {
          select: {
            id: true,
            code: true,
            title: true,
            description: true,
          },
        },
        acceptanceCriteria: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: {
            id: true,
            code: true,
            text: true,
          },
        },
        justification: {
          select: {
            text: true,
          },
        },
      },
    }),
    prisma.projectModule.findMany({
      where: { projectId },
      orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        parentId: true,
        name: true,
        description: true,
        _count: {
          select: {
            requirements: true,
          },
        },
      },
    }),
    prisma.requirement.findMany({
      where: {
        projectId,
        id: {
          not: requirementId,
        },
      },
      orderBy: [{ code: 'asc' }, { createdAt: 'asc' }],
      take: structureSuggestionContextRequirementLimit,
      select: {
        id: true,
        code: true,
        title: true,
        description: true,
        type: true,
        level: true,
        state: true,
        module: {
          select: {
            id: true,
            name: true,
            parent: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    }),
    prisma.requirementRelation.findMany({
      where: {
        sourceRequirement: {
          projectId,
        },
        targetRequirement: {
          projectId,
        },
        OR: [{ sourceRequirementId: requirementId }, { targetRequirementId: requirementId }],
      },
      orderBy: [{ createdAt: 'asc' }],
      select: {
        id: true,
        type: true,
        sourceRequirementId: true,
        targetRequirementId: true,
        sourceRequirement: {
          select: {
            id: true,
            code: true,
            title: true,
            description: true,
          },
        },
        targetRequirement: {
          select: {
            id: true,
            code: true,
            title: true,
            description: true,
          },
        },
      },
    }),
  ]);

  if (!project || !requirement) {
    return null;
  }

  return {
    project,
    requirement,
    modules,
    candidateRequirements,
    directRelations,
  };
}

export async function findRequirementById(projectId: string, requirementId: string) {
  return prisma.requirement.findFirst({
    where: {
      id: requirementId,
      projectId,
    },
    select: {
      id: true,
      projectId: true,
      moduleId: true,
      derivedFromRequirementId: true,
    },
  });
}

export async function findRequirementCodeTitleById(projectId: string, requirementId: string) {
  return prisma.requirement.findFirst({
    where: {
      id: requirementId,
      projectId,
    },
    select: {
      code: true,
      title: true,
    },
  });
}

export async function findAcceptanceCriterionById(projectId: string, criterionId: string) {
  return prisma.acceptanceCriterion.findFirst({
    where: {
      id: criterionId,
      requirement: {
        projectId,
      },
    },
    select: {
      id: true,
      requirementId: true,
    },
  });
}

export async function findRequirementCodes(projectId: string) {
  return prisma.requirement.findMany({
    where: { projectId },
    select: { code: true },
  });
}

export async function createProjectRequirement(
  projectId: string,
  code: string,
  input: {
    moduleId: string;
    title: string | null;
    description: string;
    type: string;
    level: string;
    priority: string;
    risk: string;
    difficulty: string;
    state: string;
    derivedFromBusinessRequirementId: string | null;
    derivedFromRequirementId: string | null;
    justification: string;
  },
) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.requirement.create({
      data: {
        projectId,
        moduleId: input.moduleId,
        code,
        title: input.title,
        description: input.description,
        type: input.type as never,
        level: input.level as never,
        priority: input.priority as never,
        risk: input.risk as never,
        difficulty: input.difficulty as never,
        state: input.state as never,
        derivedFromBusinessRequirementId: input.derivedFromBusinessRequirementId,
        derivedFromRequirementId: input.derivedFromRequirementId,
      },
      select: {
        id: true,
      },
    });

    if (input.justification.trim().length > 0) {
      await tx.requirementJustification.create({
        data: {
          requirementId: created.id,
          text: input.justification.trim(),
        },
      });
    }

    return created;
  });
}

export async function updateProjectRequirement(
  projectId: string,
  requirementId: string,
  input: RequirementUpdateInput,
  baseVersion?: number,
) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.requirement.updateMany({
      where: {
        id: requirementId,
        projectId,
        ...(baseVersion ? { version: baseVersion } : {}),
      },
      data: {
        title: input.title,
        description: input.description,
        type: input.type as never,
        level: input.level as never,
        priority: input.priority as never,
        risk: input.risk as never,
        difficulty: input.difficulty as never,
        state: input.state as never,
        ...(input.moduleId ? { moduleId: input.moduleId } : {}),
        derivedFromBusinessRequirementId: input.derivedFromBusinessRequirementId,
        derivedFromRequirementId: input.derivedFromRequirementId,
        version: {
          increment: 1,
        },
      },
    });

    if (updated.count === 0) {
      const current = await tx.requirement.findFirst({
        where: {
          id: requirementId,
          projectId,
        },
        select: {
          moduleId: true,
          title: true,
          description: true,
          type: true,
          level: true,
          priority: true,
          risk: true,
          difficulty: true,
          state: true,
          derivedFromBusinessRequirementId: true,
          derivedFromRequirementId: true,
          justification: {
            select: {
              text: true,
            },
          },
        },
      });
      const desiredJustification = input.justification.trim();
      const alreadyApplied =
        current &&
        (input.moduleId === undefined || current.moduleId === input.moduleId) &&
        current.title === input.title &&
        current.description === input.description &&
        current.type === (input.type as never) &&
        current.level === (input.level as never) &&
        current.priority === (input.priority as never) &&
        current.risk === (input.risk as never) &&
        current.difficulty === (input.difficulty as never) &&
        current.state === (input.state as never) &&
        current.derivedFromBusinessRequirementId === input.derivedFromBusinessRequirementId &&
        current.derivedFromRequirementId === input.derivedFromRequirementId &&
        (current.justification?.text ?? '') === desiredJustification;

      if (alreadyApplied) {
        return;
      }

      throw new Error('CONFLICT: El requerimiento fue modificado en otra sesión.');
    }

    if (input.justification.trim().length > 0) {
      await tx.requirementJustification.upsert({
        where: {
          requirementId,
        },
        update: {
          text: input.justification.trim(),
        },
        create: {
          requirementId,
          text: input.justification.trim(),
        },
      });
      return;
    }

    await tx.requirementJustification.deleteMany({
      where: {
        requirementId,
      },
    });
  });
}

export async function updateProjectRequirementTitle(projectId: string, requirementId: string, title: string | null) {
  return prisma.requirement.updateMany({
    where: {
      id: requirementId,
      projectId,
    },
    data: {
      title,
    },
  });
}

export async function deleteProjectRequirement(projectId: string, requirementId: string) {
  return prisma.requirement.deleteMany({
    where: {
      id: requirementId,
      projectId,
    },
  });
}

export async function findRequirementRelationById(projectId: string, relationId: string) {
  return prisma.requirementRelation.findFirst({
    where: {
      id: relationId,
      sourceRequirement: {
        projectId,
      },
      targetRequirement: {
        projectId,
      },
    },
    select: {
      id: true,
      sourceRequirementId: true,
      targetRequirementId: true,
      type: true,
    },
  });
}

export async function findRequirementRelationDuplicate(
  projectId: string,
  input: {
    sourceRequirementId: string;
    targetRequirementId: string;
    type: RequirementRelationType;
    includeReverse: boolean;
  },
) {
  return prisma.requirementRelation.findFirst({
    where: {
      sourceRequirement: {
        projectId,
      },
      targetRequirement: {
        projectId,
      },
      OR: [
        {
          sourceRequirementId: input.sourceRequirementId,
          targetRequirementId: input.targetRequirementId,
          type: input.type,
        },
        ...(input.includeReverse
          ? [
              {
                sourceRequirementId: input.targetRequirementId,
                targetRequirementId: input.sourceRequirementId,
                type: input.type,
              },
            ]
          : []),
      ],
    },
    select: {
      id: true,
    },
  });
}

export async function createRequirementRelation(
  _projectId: string,
  input: {
    sourceRequirementId: string;
    targetRequirementId: string;
    type: RequirementRelationType;
  },
) {
  return prisma.requirementRelation.create({
    data: {
      sourceRequirementId: input.sourceRequirementId,
      targetRequirementId: input.targetRequirementId,
      type: input.type,
    },
    select: {
      id: true,
    },
  });
}

export async function deleteRequirementRelation(projectId: string, relationId: string) {
  return prisma.requirementRelation.deleteMany({
    where: {
      id: relationId,
      sourceRequirement: {
        projectId,
      },
      targetRequirement: {
        projectId,
      },
    },
  });
}

export type PersistRequirementAiSuggestionInput = {
  kind: 'RELATION' | 'GROUPING';
  title: string | null;
  message: string;
  fingerprint: string;
  details: Prisma.InputJsonValue | null;
};

export async function findPendingRequirementAiSuggestions(projectId: string, requirementId: string) {
  return prisma.requirementAiSuggestion.findMany({
    where: {
      projectId,
      requirementId,
      status: 'PENDING',
    },
    orderBy: [{ createdAt: 'desc' }],
    select: {
      id: true,
      kind: true,
      status: true,
      title: true,
      message: true,
      fingerprint: true,
      details: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function createRequirementAiSuggestions(
  projectId: string,
  requirementId: string,
  suggestions: PersistRequirementAiSuggestionInput[],
) {
  if (suggestions.length > 0) {
    await prisma.requirementAiSuggestion.createMany({
      data: suggestions.map((suggestion) => ({
        projectId,
        requirementId,
        kind: suggestion.kind,
        status: 'PENDING',
        title: suggestion.title,
        message: suggestion.message,
        fingerprint: suggestion.fingerprint,
        details: suggestion.details == null ? Prisma.JsonNull : suggestion.details,
      })),
      skipDuplicates: true,
    });
  }

  return findPendingRequirementAiSuggestions(projectId, requirementId);
}

export async function dismissRequirementAiSuggestion(projectId: string, requirementId: string, suggestionId: string) {
  return prisma.requirementAiSuggestion.updateMany({
    where: {
      id: suggestionId,
      projectId,
      requirementId,
      status: 'PENDING',
    },
    data: {
      status: 'DISMISSED',
    },
  });
}

async function getNextAcceptanceCriterionSortOrder(requirementId: string) {
  const result = await prisma.acceptanceCriterion.aggregate({
    where: { requirementId },
    _max: {
      sortOrder: true,
    },
  });

  return (result._max.sortOrder ?? 0) + 1;
}

async function getNextAcceptanceCriterionCode(requirementId: string) {
  const existingCodes = await prisma.acceptanceCriterion.findMany({
    where: { requirementId },
    select: {
      code: true,
    },
  });

  const maxValue = existingCodes.reduce((currentMax, criterion) => {
    if (!criterion.code) {
      return currentMax;
    }

    const match = criterion.code.match(/^CA-(\d{2,})$/);
    if (!match) {
      return currentMax;
    }

    return Math.max(currentMax, Number.parseInt(match[1], 10));
  }, 0);

  return `CA-${String(maxValue + 1).padStart(2, '0')}`;
}

export async function createRequirementAcceptanceCriterion(requirementId: string) {
  const [sortOrder, code] = await Promise.all([
    getNextAcceptanceCriterionSortOrder(requirementId),
    getNextAcceptanceCriterionCode(requirementId),
  ]);

  return prisma.$transaction(async (tx) => {
    const created = await tx.acceptanceCriterion.create({
      data: {
        requirementId,
        code,
        text: '',
        sortOrder,
      },
      select: {
        id: true,
        requirementId: true,
        code: true,
      },
    });
    await tx.requirement.update({
      where: { id: requirementId },
      data: { updatedAt: new Date() },
      select: { id: true },
    });
    return created;
  });
}

export async function updateRequirementAcceptanceCriterion(criterionId: string, text: string) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.acceptanceCriterion.update({
      where: {
        id: criterionId,
      },
      data: {
        text,
      },
      select: {
        id: true,
        requirementId: true,
        code: true,
        text: true,
      },
    });
    await tx.requirement.update({
      where: { id: updated.requirementId },
      data: { updatedAt: new Date() },
      select: { id: true },
    });
    return updated;
  });
}

export async function deleteRequirementAcceptanceCriterion(
  projectId: string,
  requirementId: string,
  criterionId: string,
) {
  return prisma.$transaction(async (tx) => {
    const deleted = await tx.acceptanceCriterion.deleteMany({
      where: {
        id: criterionId,
        requirementId,
        requirement: {
          projectId,
        },
      },
    });

    if (deleted.count > 0) {
      await tx.requirement.update({
        where: { id: requirementId },
        data: { updatedAt: new Date() },
        select: { id: true },
      });
    }

    return deleted;
  });
}

export async function createRequirementAcceptanceCriterionWithText(requirementId: string, text: string) {
  return prisma.$transaction(async (tx) => {
    const sortOrderResult = await tx.acceptanceCriterion.aggregate({
      where: { requirementId },
      _max: { sortOrder: true },
    });
    const sortOrder = (sortOrderResult._max.sortOrder ?? 0) + 1;

    const existingCodes = await tx.acceptanceCriterion.findMany({
      where: { requirementId },
      select: { code: true },
    });

    const maxValue = existingCodes.reduce((currentMax, criterion) => {
      if (!criterion.code) {
        return currentMax;
      }

      const match = criterion.code.match(/^CA-(\d{2,})$/);
      if (!match) {
        return currentMax;
      }

      return Math.max(currentMax, Number.parseInt(match[1], 10));
    }, 0);

    const code = `CA-${String(maxValue + 1).padStart(2, '0')}`;

    const created = await tx.acceptanceCriterion.create({
      data: {
        requirementId,
        code,
        text,
        sortOrder,
      },
      select: {
        id: true,
        requirementId: true,
        code: true,
        text: true,
      },
    });
    await tx.requirement.update({
      where: { id: requirementId },
      data: { updatedAt: new Date() },
      select: { id: true },
    });
    return created;
  });
}

export async function findProjectModuleById(projectId: string, moduleId: string) {
  return prisma.projectModule.findFirst({
    where: {
      id: moduleId,
      projectId,
    },
    select: {
      id: true,
      projectId: true,
      parentId: true,
      name: true,
      description: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function getNextProjectModuleSortOrder(projectId: string, parentId: string | null) {
  const result = await prisma.projectModule.aggregate({
    where: {
      projectId,
      parentId,
    },
    _max: {
      sortOrder: true,
    },
  });

  return (result._max.sortOrder ?? 0) + 1;
}

export async function createProjectModule(
  projectId: string,
  name: string,
  description: string | null,
  parentId: string | null,
) {
  const sortOrder = await getNextProjectModuleSortOrder(projectId, parentId);

  return prisma.projectModule.create({
    data: {
      projectId,
      parentId,
      name,
      description,
      sortOrder,
    },
    select: {
      id: true,
      parentId: true,
      name: true,
      description: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updateProjectModule(
  projectId: string,
  moduleId: string,
  name: string,
  description: string | null,
  parentId?: string | null,
) {
  const shouldMove = parentId !== undefined;
  const sortOrder = shouldMove ? await getNextProjectModuleSortOrder(projectId, parentId) : undefined;

  return prisma.projectModule.update({
    where: { id: moduleId },
    data: {
      name,
      description,
      ...(shouldMove ? { parentId, sortOrder } : {}),
    },
    select: {
      id: true,
      parentId: true,
      name: true,
      description: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function deleteProjectModuleBranch(projectId: string, moduleId: string) {
  return prisma.$transaction(async (tx) => {
    const modules = await tx.projectModule.findMany({
      where: { projectId },
      select: {
        id: true,
        parentId: true,
      },
    });

    const childIdsByParent = new Map<string, string[]>();
    modules.forEach((module) => {
      if (!module.parentId) {
        return;
      }

      const next = childIdsByParent.get(module.parentId) ?? [];
      next.push(module.id);
      childIdsByParent.set(module.parentId, next);
    });

    const branchIds: string[] = [];
    const stack = [moduleId];
    while (stack.length > 0) {
      const currentId = stack.pop()!;
      branchIds.push(currentId);
      const childIds = childIdsByParent.get(currentId) ?? [];
      stack.push(...childIds);
    }

    const deletedRequirements = await tx.requirement.deleteMany({
      where: {
        projectId,
        moduleId: {
          in: branchIds,
        },
      },
    });

    const deletedModules = await tx.projectModule.deleteMany({
      where: {
        projectId,
        id: {
          in: branchIds,
        },
      },
    });

    return {
      deletedRequirementCount: deletedRequirements.count,
      deletedModuleCount: deletedModules.count,
      deletedModuleIds: branchIds,
    };
  });
}

export async function findBusinessRequirementById(projectId: string, businessRequirementId: string) {
  return prisma.businessRequirement.findFirst({
    where: {
      id: businessRequirementId,
      projectId,
    },
    select: {
      id: true,
      projectId: true,
      priority: true,
      risk: true,
      categoryId: true,
      sourceTypeId: true,
      code: true,
      title: true,
      description: true,
      version: true,
      state: true,
      createdAt: true,
      updatedAt: true,
      category: {
        select: {
          name: true,
        },
      },
      sourceType: {
        select: {
          name: true,
        },
      },
      scopes: {
        orderBy: {
          scopeArea: {
            sortOrder: 'asc',
          },
        },
        select: {
          scopeArea: {
            select: {
              id: true,
              description: true,
            },
          },
        },
      },
      derivedRequirements: {
        orderBy: [{ code: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          code: true,
          title: true,
          description: true,
          moduleId: true,
          module: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
      qualityAnalysis: {
        select: {
          status: true,
          overallScore: true,
          isPassing: true,
          summary: true,
          updatedAt: true,
          attributes: {
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            select: {
              attribute: true,
              score: true,
              passed: true,
              message: true,
              sortOrder: true,
            },
          },
        },
      },
    },
  });
}

export async function findBusinessRequirementQualityContextById(projectId: string, businessRequirementId: string) {
  const [requirement, peerRequirements] = await Promise.all([
    prisma.businessRequirement.findFirst({
      where: {
        id: businessRequirementId,
        projectId,
      },
      select: {
        id: true,
        projectId: true,
        priority: true,
        risk: true,
        categoryId: true,
        sourceTypeId: true,
        code: true,
        title: true,
        description: true,
        version: true,
        state: true,
        createdAt: true,
        updatedAt: true,
        category: {
          select: {
            name: true,
          },
        },
        sourceType: {
          select: {
            name: true,
          },
        },
        scopes: {
          orderBy: {
            scopeArea: {
              sortOrder: 'asc',
            },
          },
          select: {
            scopeArea: {
              select: {
                id: true,
                description: true,
              },
            },
          },
        },
        derivedRequirements: {
          orderBy: [{ code: 'asc' }, { createdAt: 'asc' }],
          select: {
            id: true,
            code: true,
            title: true,
            description: true,
            moduleId: true,
            module: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        qualityAnalysis: {
          select: {
            status: true,
            overallScore: true,
            isPassing: true,
            summary: true,
            updatedAt: true,
            attributes: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
              select: {
                attribute: true,
                score: true,
                passed: true,
                message: true,
                sortOrder: true,
              },
            },
          },
        },
      },
    }),
    prisma.businessRequirement.findMany({
      where: {
        projectId,
        id: {
          not: businessRequirementId,
        },
      },
      orderBy: [{ code: 'asc' }, { createdAt: 'asc' }],
      take: qualityContextListLimit,
      select: {
        id: true,
        code: true,
        title: true,
        description: true,
        state: true,
        category: {
          select: {
            name: true,
          },
        },
        sourceType: {
          select: {
            name: true,
          },
        },
      },
    }),
  ]);

  if (!requirement) {
    return null;
  }

  return {
    requirement,
    peerRequirements,
  };
}

export async function findBusinessRequirementCodes(projectId: string) {
  return prisma.businessRequirement.findMany({
    where: { projectId },
    select: { code: true },
  });
}

export async function findBusinessRequirementsWorkspaceByProjectId(
  projectId: string,
): Promise<ProjectBusinessRequirementsWorkspaceRecord> {
  const [requirements, setQualityAnalysis] = await Promise.all([
    prisma.businessRequirement.findMany({
      where: { projectId },
      orderBy: [{ createdAt: 'asc' }],
      select: {
        id: true,
        code: true,
        title: true,
        description: true,
        version: true,
        priority: true,
        risk: true,
        state: true,
        categoryId: true,
        sourceTypeId: true,
        createdAt: true,
        updatedAt: true,
        category: {
          select: {
            name: true,
          },
        },
        sourceType: {
          select: {
            name: true,
          },
        },
        scopes: {
          orderBy: {
            scopeArea: {
              sortOrder: 'asc',
            },
          },
          select: {
            scopeArea: {
              select: {
                id: true,
                description: true,
              },
            },
          },
        },
        derivedRequirements: {
          orderBy: [{ code: 'asc' }, { createdAt: 'asc' }],
          select: {
            id: true,
            code: true,
            title: true,
            description: true,
            moduleId: true,
            module: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        qualityAnalysis: {
          select: {
            status: true,
            overallScore: true,
            isPassing: true,
            summary: true,
            updatedAt: true,
            attributes: {
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
              select: {
                attribute: true,
                score: true,
                passed: true,
                message: true,
                sortOrder: true,
              },
            },
          },
        },
      },
    }),
    prisma.projectRequirementSetQualityAnalysis.findMany({
      where: { projectId },
      orderBy: [{ scopeType: 'asc' }, { scopeKey: 'asc' }],
      select: {
        id: true,
        scopeType: true,
        scopeKey: true,
        moduleId: true,
        status: true,
        overallScore: true,
        isPassing: true,
        summary: true,
        updatedAt: true,
        attributes: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: {
            attribute: true,
            score: true,
            passed: true,
            message: true,
            sortOrder: true,
          },
        },
      },
    }),
  ]);
  const mappedSetQualityAnalyses = setQualityAnalysis.map(mapProjectRequirementSetQualityAnalysis).filter(Boolean);

  return {
    businessRequirements: requirements.map(mapBusinessRequirementRecord),
    requirementSetQualityAnalysis:
      mappedSetQualityAnalyses.find((analysis) => analysis.scopeType === RequirementSetQualityScopeType.PROJECT) ??
      null,
    requirementSetQualityAnalyses: mappedSetQualityAnalyses,
  };
}

export async function findBusinessRequirementCatalogs(projectId: string): Promise<BusinessRequirementCatalogs> {
  const [categories, sourceTypes, scopeAreas] = await Promise.all([
    prisma.businessRequirementCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        sortOrder: true,
      },
    }),
    prisma.requirementSourceType.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        sortOrder: true,
      },
    }),
    prisma.projectScopeArea.findMany({
      where: { projectId },
      orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        description: true,
        kind: true,
        sortOrder: true,
      },
    }),
  ]);

  return {
    categories,
    sourceTypes,
    scopeAreas,
    states: [
      { value: RequirementState.PROPOSED, label: 'Propuesto' },
      { value: RequirementState.IN_REVIEW, label: 'En revisión' },
      { value: RequirementState.APPROVED, label: 'Validado' },
      { value: RequirementState.REJECTED, label: 'Rechazado' },
    ],
  };
}

export async function findBusinessRequirementCategoryById(categoryId: string) {
  return prisma.businessRequirementCategory.findFirst({
    where: {
      id: categoryId,
      isActive: true,
    },
    select: {
      id: true,
      code: true,
      name: true,
    },
  });
}

export async function findBusinessRequirementCategoryByCode(code: string) {
  return prisma.businessRequirementCategory.findFirst({
    where: {
      code,
      isActive: true,
    },
    select: {
      id: true,
      code: true,
      name: true,
    },
  });
}

export async function findRequirementSourceTypeById(sourceTypeId: string) {
  return prisma.requirementSourceType.findFirst({
    where: {
      id: sourceTypeId,
      isActive: true,
    },
    select: {
      id: true,
      code: true,
      name: true,
    },
  });
}

export async function findScopeAreasByIds(projectId: string, scopeAreaIds: string[]) {
  return prisma.projectScopeArea.findMany({
    where: {
      projectId,
      id: {
        in: scopeAreaIds,
      },
    },
    select: {
      id: true,
      description: true,
      kind: true,
      sortOrder: true,
    },
  });
}

export async function createBusinessRequirement(
  projectId: string,
  code: string,
  input: BusinessRequirementEditorInput,
  categoryId: string | null,
) {
  const data = businessRequirementUpdateData(input, categoryId);
  const created = await prisma.$transaction(async (tx) => {
    const requirement = await tx.businessRequirement.create({
      data: {
        projectId,
        code,
        ...data,
      },
      select: {
        id: true,
      },
    });

    if (input.scopeAreaIds.length > 0) {
      await tx.businessRequirementScope.createMany({
        data: businessRequirementScopeCreateManyData(requirement.id, input.scopeAreaIds),
        skipDuplicates: true,
      });
    }

    return requirement;
  });

  const record = await findBusinessRequirementById(projectId, created.id);
  if (!record) {
    throw new Error('No se pudo cargar el requerimiento de negocio recién creado.');
  }

  return mapBusinessRequirementRecord(record);
}

export async function updateBusinessRequirement(
  projectId: string,
  businessRequirementId: string,
  input: BusinessRequirementEditorInput,
  categoryId: string | null,
  baseVersion?: number,
) {
  const data = businessRequirementUpdateData(input, categoryId);
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.businessRequirement.updateMany({
      where: {
        id: businessRequirementId,
        projectId,
        ...(baseVersion ? { version: baseVersion } : {}),
      },
      data: {
        ...data,
        version: {
          increment: 1,
        },
      },
    });

    if (result.count > 0) {
      await tx.businessRequirementScope.deleteMany({
        where: {
          businessRequirementId,
        },
      });

      if (input.scopeAreaIds.length > 0) {
        await tx.businessRequirementScope.createMany({
          data: businessRequirementScopeCreateManyData(businessRequirementId, input.scopeAreaIds),
          skipDuplicates: true,
        });
      }
    }

    return result;
  });

  if (updated.count === 0) {
    const current = await prisma.businessRequirement.findFirst({
      where: {
        id: businessRequirementId,
        projectId,
      },
      select: {
        title: true,
        description: true,
        priority: true,
        risk: true,
        state: true,
        categoryId: true,
        sourceTypeId: true,
        scopes: {
          select: {
            scopeAreaId: true,
          },
        },
      },
    });
    const currentScopeAreaIds = current?.scopes.map((scope) => scope.scopeAreaId).sort() ?? [];
    const nextScopeAreaIds = [...new Set(input.scopeAreaIds)].sort();
    const alreadyApplied =
      current &&
      current.title === data.title &&
      current.description === data.description &&
      current.priority === data.priority &&
      current.risk === data.risk &&
      current.state === data.state &&
      current.categoryId === data.categoryId &&
      current.sourceTypeId === data.sourceTypeId &&
      currentScopeAreaIds.length === nextScopeAreaIds.length &&
      currentScopeAreaIds.every((scopeAreaId, index) => scopeAreaId === nextScopeAreaIds[index]);

    if (!alreadyApplied) {
      throw new Error('CONFLICT: El requerimiento de negocio fue modificado en otra sesión.');
    }
  }

  const record = await findBusinessRequirementById(projectId, businessRequirementId);
  if (!record) {
    throw new Error('No se pudo cargar el requerimiento de negocio actualizado.');
  }

  return mapBusinessRequirementRecord(record);
}

export async function updateBusinessRequirementTitle(
  projectId: string,
  businessRequirementId: string,
  title: string | null,
) {
  return prisma.businessRequirement.updateMany({
    where: {
      id: businessRequirementId,
      projectId,
    },
    data: {
      title,
    },
  });
}

export async function updateBusinessRequirementCategory(
  projectId: string,
  businessRequirementId: string,
  categoryId: string | null,
) {
  return prisma.businessRequirement.updateMany({
    where: {
      id: businessRequirementId,
      projectId,
    },
    data: {
      categoryId,
    },
  });
}

export async function deleteBusinessRequirement(projectId: string, businessRequirementId: string) {
  return prisma.$transaction(async (tx) => {
    const derivedRequirementCount = await tx.requirement.count({
      where: {
        projectId,
        derivedFromBusinessRequirementId: businessRequirementId,
      },
    });

    await tx.requirement.updateMany({
      where: {
        projectId,
        derivedFromBusinessRequirementId: businessRequirementId,
      },
      data: {
        derivedFromBusinessRequirementId: null,
      },
    });

    await tx.businessRequirement.delete({
      where: {
        id: businessRequirementId,
      },
    });

    return {
      id: businessRequirementId,
      derivedRequirementCount,
    };
  });
}

export async function upsertBusinessRequirementQualityAnalysis(
  businessRequirementId: string,
  analysis: {
    status: QualityAnalysisStatus;
    overallScore: number | null;
    isPassing: boolean | null;
    summary: string | null;
    attributes: Array<{
      attribute: BusinessRequirementQualityAttributeName;
      score: number;
      passed: boolean;
      message: string;
      sortOrder: number;
    }>;
  },
) {
  return prisma.$transaction(async (tx) => {
    const upserted = await tx.businessRequirementQualityAnalysis.upsert({
      where: {
        businessRequirementId,
      },
      update: {
        status: analysis.status,
        overallScore: analysis.overallScore,
        isPassing: analysis.isPassing,
        summary: analysis.summary,
      },
      create: {
        businessRequirementId,
        status: analysis.status,
        overallScore: analysis.overallScore,
        isPassing: analysis.isPassing,
        summary: analysis.summary,
      },
      select: {
        id: true,
      },
    });

    await tx.businessRequirementQualityAttribute.deleteMany({
      where: {
        analysisId: upserted.id,
      },
    });

    if (analysis.attributes.length > 0) {
      await tx.businessRequirementQualityAttribute.createMany({
        data: analysis.attributes.map((attribute) => ({
          analysisId: upserted.id,
          attribute: attribute.attribute,
          score: attribute.score,
          passed: attribute.passed,
          message: attribute.message,
          sortOrder: attribute.sortOrder,
        })),
      });
    }
  });
}

export async function upsertRequirementQualityAnalysis(
  requirementId: string,
  analysis: {
    status: QualityAnalysisStatus;
    overallScore: number | null;
    isPassing: boolean | null;
    summary: string | null;
    attributes: Array<{
      attribute: RequirementQualityAttributeName;
      score: number;
      passed: boolean;
      message: string;
      reason: string | null;
      recommendation: string | null;
      sortOrder: number;
    }>;
  },
) {
  return prisma.$transaction(async (tx) => {
    const upserted = await tx.requirementQualityAnalysis.upsert({
      where: {
        requirementId,
      },
      update: {
        status: analysis.status,
        overallScore: analysis.overallScore,
        isPassing: analysis.isPassing,
        summary: analysis.summary,
      },
      create: {
        requirementId,
        status: analysis.status,
        overallScore: analysis.overallScore,
        isPassing: analysis.isPassing,
        summary: analysis.summary,
      },
      select: {
        id: true,
      },
    });

    await tx.requirementQualityAttribute.deleteMany({
      where: {
        analysisId: upserted.id,
      },
    });

    if (analysis.attributes.length > 0) {
      await tx.requirementQualityAttribute.createMany({
        data: analysis.attributes.map((attribute) => ({
          analysisId: upserted.id,
          attribute: attribute.attribute,
          score: attribute.score,
          passed: attribute.passed,
          message: attribute.message,
          reason: attribute.reason,
          recommendation: attribute.recommendation,
          sortOrder: attribute.sortOrder,
        })),
      });
    }
  });
}

export async function upsertProjectRequirementSetQualityAnalysis(
  projectId: string,
  scope: RequirementSetQualityScopeRecord,
  analysis: {
    status: QualityAnalysisStatus;
    overallScore: number | null;
    isPassing: boolean | null;
    summary: string | null;
    attributes: Array<{
      attribute: RequirementSetQualityAttributeName;
      score: number;
      passed: boolean;
      message: string;
      sortOrder: number;
    }>;
  },
) {
  const scopeKey = getRequirementSetQualityScopeKey(scope);

  return prisma.$transaction(async (tx) => {
    const upserted = await tx.projectRequirementSetQualityAnalysis.upsert({
      where: {
        projectId_scopeKey: {
          projectId,
          scopeKey,
        },
      },
      update: {
        scopeType: scope.scopeType,
        scopeKey,
        moduleId: scope.scopeType === RequirementSetQualityScopeType.MODULE ? scope.moduleId : null,
        status: analysis.status,
        overallScore: analysis.overallScore,
        isPassing: analysis.isPassing,
        summary: analysis.summary,
      },
      create: {
        projectId,
        scopeType: scope.scopeType,
        scopeKey,
        moduleId: scope.scopeType === RequirementSetQualityScopeType.MODULE ? scope.moduleId : null,
        status: analysis.status,
        overallScore: analysis.overallScore,
        isPassing: analysis.isPassing,
        summary: analysis.summary,
      },
      select: {
        id: true,
      },
    });

    await tx.projectRequirementSetQualityAttribute.deleteMany({
      where: {
        analysisId: upserted.id,
      },
    });

    if (analysis.attributes.length > 0) {
      await tx.projectRequirementSetQualityAttribute.createMany({
        data: analysis.attributes.map((attribute) => ({
          analysisId: upserted.id,
          attribute: attribute.attribute,
          score: attribute.score,
          passed: attribute.passed,
          message: attribute.message,
          sortOrder: attribute.sortOrder,
        })),
      });
    }
  });
}

export async function findProjectRequirementSetQualityAnalysisByScope(
  projectId: string,
  scope: RequirementSetQualityScopeRecord,
) {
  return mapProjectRequirementSetQualityAnalysis(
    await prisma.projectRequirementSetQualityAnalysis.findUnique({
      where: {
        projectId_scopeKey: {
          projectId,
          scopeKey: getRequirementSetQualityScopeKey(scope),
        },
      },
      select: {
        id: true,
        scopeType: true,
        scopeKey: true,
        moduleId: true,
        status: true,
        overallScore: true,
        isPassing: true,
        summary: true,
        updatedAt: true,
        attributes: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: {
            attribute: true,
            score: true,
            passed: true,
            message: true,
            sortOrder: true,
          },
        },
      },
    }),
  );
}

export async function findManyByOwner(userId: string, limit: number) {
  return prisma.project.findMany({
    where: {
      ownerId: userId,
      deletedAt: null,
    },
    take: limit,
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      name: true,
      updatedAt: true,
    },
  });
}

export async function findActiveCreationCatalogs() {
  const [languages, projectTypes] = await Promise.all([
    prisma.language.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        nativeName: true,
      },
    }),
    prisma.projectType.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
      },
    }),
  ]);

  return { languages, projectTypes };
}

export async function findActiveLanguageById(languageId: string) {
  return prisma.language.findFirst({
    where: {
      id: languageId,
      isActive: true,
    },
    select: {
      id: true,
      code: true,
      name: true,
      nativeName: true,
    },
  });
}

export async function findActiveProjectTypeById(projectTypeId: string) {
  return prisma.projectType.findFirst({
    where: {
      id: projectTypeId,
      isActive: true,
    },
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
    },
  });
}

export async function findProjectInitialDataAccess(projectId: string) {
  return prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      ownerId: true,
      deletedAt: true,
      initialDataStatus: true,
      initialDataStage: true,
      initialDataStageMessage: true,
      initialDataProgress: true,
      initialDataStageUpdatedAt: true,
      initialDataError: true,
      initialDataStartedAt: true,
      initialDataGeneratedAt: true,
      initialDataClarificationsCompletedAt: true,
    },
  });
}

export async function findProjectInitialDataStatus(projectId: string) {
  return prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      initialDataStatus: true,
      initialDataStage: true,
      initialDataStageMessage: true,
      initialDataProgress: true,
      initialDataStageUpdatedAt: true,
      initialDataError: true,
      initialDataStartedAt: true,
      initialDataGeneratedAt: true,
      initialDataClarificationsCompletedAt: true,
    },
  });
}

export async function findProjectClarifyingQuestions(projectId: string): Promise<ProjectClarifyingQuestionRecord[]> {
  return prisma.projectClarifyingQuestion.findMany({
    where: { projectId },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      externalQuestionId: true,
      question: true,
      kind: true,
      selectedOptionExternalId: true,
      selectedOptionExternalIds: true,
      freeTextAnswer: true,
      sortOrder: true,
      options: {
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          externalOptionId: true,
          label: true,
          sortOrder: true,
        },
      },
    },
  });
}

export async function claimProjectInitialDataClarificationGeneration(
  projectId: string,
  staleBefore: Date,
  startedAt: Date,
) {
  const result = await prisma.project.updateMany({
    where: {
      id: projectId,
      deletedAt: null,
      initialDataClarificationsCompletedAt: null,
      OR: [
        {
          initialDataStatus: {
            in: [ProjectInitialDataStatus.PENDING, ProjectInitialDataStatus.FAILED],
          },
        },
        {
          initialDataStatus: ProjectInitialDataStatus.CLARIFYING,
          initialDataStage: ProjectInitialDataStage.GENERATING_CLARIFYING_QUESTIONS,
          OR: [
            {
              initialDataStartedAt: null,
            },
            {
              initialDataStartedAt: {
                lt: staleBefore,
              },
            },
          ],
        },
      ],
    },
    data: {
      initialDataStatus: ProjectInitialDataStatus.CLARIFYING,
      initialDataStage: ProjectInitialDataStage.GENERATING_CLARIFYING_QUESTIONS,
      initialDataStageMessage: 'Preparando preguntas aclaratorias...',
      initialDataProgress: 12,
      initialDataStageUpdatedAt: startedAt,
      initialDataStartedAt: startedAt,
      initialDataGeneratedAt: null,
      initialDataError: null,
    },
  });

  return result.count === 1;
}

export async function persistProjectInitialClarifyingQuestions(
  projectId: string,
  questions: ClarifyingQuestionInput[],
  startedAt: Date,
) {
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const activeClarificationGeneration = await tx.project.findFirst({
      where: {
        id: projectId,
        initialDataStatus: ProjectInitialDataStatus.CLARIFYING,
        initialDataStage: ProjectInitialDataStage.GENERATING_CLARIFYING_QUESTIONS,
        initialDataStartedAt: startedAt,
      },
      select: { id: true },
    });

    if (!activeClarificationGeneration) {
      throw new Error('La preparacion de preguntas aclaratorias fue reemplazada por otra ejecucion.');
    }

    await tx.projectClarifyingQuestion.deleteMany({
      where: { projectId },
    });

    for (const [questionIndex, question] of questions.entries()) {
      const createdQuestion = await tx.projectClarifyingQuestion.create({
        data: {
          projectId,
          externalQuestionId: question.id,
          question: question.question,
          kind: question.kind,
          selectedOptionExternalId: null,
          selectedOptionExternalIds: asJson([]),
          freeTextAnswer: null,
          sortOrder: questionIndex + 1,
        },
        select: { id: true },
      });

      await tx.projectClarifyingQuestionOption.createMany({
        data: question.options.map((option, optionIndex) => ({
          questionId: createdQuestion.id,
          externalOptionId: option.id,
          label: option.label,
          sortOrder: optionIndex + 1,
        })),
      });
    }

    await tx.project.update({
      where: { id: projectId },
      data: {
        initialDataStatus: ProjectInitialDataStatus.CLARIFYING,
        initialDataStage: ProjectInitialDataStage.AWAITING_CLARIFICATION,
        initialDataStageMessage: 'Responde las preguntas aclaratorias para mejorar la base inicial.',
        initialDataProgress: 18,
        initialDataStageUpdatedAt: now,
        initialDataStartedAt: null,
        initialDataError: null,
      },
      select: { id: true },
    });
  });

  return findProjectInitialDataStatus(projectId);
}

export async function markProjectInitialDataClarificationsCompleted(projectId: string) {
  const now = new Date();

  await prisma.project.update({
    where: { id: projectId },
    data: {
      initialDataStatus: ProjectInitialDataStatus.PENDING,
      initialDataStage: ProjectInitialDataStage.CLARIFICATION_COMPLETE,
      initialDataStageMessage: 'Aclaraciones completadas.',
      initialDataProgress: 18,
      initialDataStageUpdatedAt: now,
      initialDataStartedAt: null,
      initialDataError: null,
      initialDataClarificationsCompletedAt: now,
    },
    select: { id: true },
  });

  return findProjectInitialDataStatus(projectId);
}

export async function completeProjectInitialClarifications(projectId: string, answers: ClarifyingAnswerInput[]) {
  const now = new Date();
  const answersByQuestionId = new Map(
    answers.map((answer) => [
      answer.questionId,
      {
        selectedOptionIds: answer.selectedOptionIds,
        freeText: answer.freeText.trim(),
      },
    ]),
  );

  await prisma.$transaction(async (tx) => {
    const questions = await tx.projectClarifyingQuestion.findMany({
      where: { projectId },
      select: {
        id: true,
        externalQuestionId: true,
      },
    });

    for (const question of questions) {
      const answer = answersByQuestionId.get(question.externalQuestionId);
      const selectedOptionIds = answer?.selectedOptionIds ?? [];
      const freeText = answer?.freeText ? answer.freeText : null;

      await tx.projectClarifyingQuestion.update({
        where: { id: question.id },
        data: {
          selectedOptionExternalId: selectedOptionIds[0] ?? null,
          selectedOptionExternalIds: asJson(selectedOptionIds),
          freeTextAnswer: freeText,
        },
        select: { id: true },
      });
    }

    await tx.project.update({
      where: { id: projectId },
      data: {
        initialDataStatus: ProjectInitialDataStatus.PENDING,
        initialDataStage: ProjectInitialDataStage.CLARIFICATION_COMPLETE,
        initialDataStageMessage: 'Aclaraciones completadas.',
        initialDataProgress: 18,
        initialDataStageUpdatedAt: now,
        initialDataStartedAt: null,
        initialDataError: null,
        initialDataClarificationsCompletedAt: now,
      },
      select: { id: true },
    });
  });

  return findProjectInitialDataStatus(projectId);
}

export async function claimProjectInitialDataGeneration(projectId: string, staleBefore: Date, startedAt: Date) {
  const result = await prisma.project.updateMany({
    where: {
      id: projectId,
      deletedAt: null,
      OR: [
        {
          initialDataStatus: {
            in: [ProjectInitialDataStatus.PENDING, ProjectInitialDataStatus.FAILED],
          },
        },
        {
          initialDataStatus: ProjectInitialDataStatus.GENERATING,
          OR: [
            {
              initialDataStartedAt: null,
            },
            {
              initialDataStartedAt: {
                lt: staleBefore,
              },
            },
          ],
        },
      ],
    },
    data: {
      initialDataStatus: ProjectInitialDataStatus.GENERATING,
      initialDataStage: ProjectInitialDataStage.CHECKING_EXISTING_CONTENT,
      initialDataStageMessage: 'Revisando datos existentes...',
      initialDataProgress: 10,
      initialDataStageUpdatedAt: startedAt,
      initialDataStartedAt: startedAt,
      initialDataGeneratedAt: null,
      initialDataError: null,
    },
  });

  return result.count === 1;
}

export async function markProjectInitialDataGenerated(
  projectId: string,
  warningMessage: string | null,
  startedAt?: Date,
) {
  await prisma.project.updateMany({
    where: {
      id: projectId,
      ...(startedAt
        ? {
            initialDataStatus: ProjectInitialDataStatus.GENERATING,
            initialDataStartedAt: startedAt,
          }
        : {}),
    },
    data: {
      initialDataStatus: ProjectInitialDataStatus.GENERATED,
      initialDataStage: ProjectInitialDataStage.DONE,
      initialDataStageMessage: 'Base inicial lista.',
      initialDataProgress: 100,
      initialDataStageUpdatedAt: new Date(),
      initialDataGeneratedAt: new Date(),
      initialDataStartedAt: null,
      initialDataError: warningMessage,
    },
  });

  return findProjectInitialDataStatus(projectId);
}

export async function markProjectInitialDataFailed(projectId: string, errorMessage: string, startedAt?: Date) {
  await prisma.project.updateMany({
    where: {
      id: projectId,
      ...(startedAt
        ? {
            initialDataStatus: ProjectInitialDataStatus.GENERATING,
            initialDataStartedAt: startedAt,
          }
        : {}),
    },
    data: {
      initialDataStatus: ProjectInitialDataStatus.FAILED,
      initialDataStage: ProjectInitialDataStage.FAILED,
      initialDataStageMessage: 'No se pudo preparar la base inicial.',
      initialDataProgress: 100,
      initialDataStageUpdatedAt: new Date(),
      initialDataStartedAt: null,
      initialDataError: errorMessage,
    },
  });

  return findProjectInitialDataStatus(projectId);
}

export async function markProjectInitialDataSkipped(projectId: string) {
  return prisma.project.update({
    where: { id: projectId },
    data: {
      initialDataStatus: ProjectInitialDataStatus.SKIPPED,
      initialDataStage: ProjectInitialDataStage.SKIPPED,
      initialDataStageMessage: 'Generacion inicial omitida.',
      initialDataProgress: 100,
      initialDataStageUpdatedAt: new Date(),
      initialDataStartedAt: null,
      initialDataError: null,
    },
    select: {
      id: true,
      initialDataStatus: true,
      initialDataStage: true,
      initialDataStageMessage: true,
      initialDataProgress: true,
      initialDataStageUpdatedAt: true,
      initialDataError: true,
    },
  });
}

export async function resetProjectGeneratedWorkspaceData(
  projectId: string,
  input: {
    status: ProjectInitialDataStatus;
    stage: ProjectInitialDataStage;
    message: string;
    progress: number;
    generatedAt: Date | null;
  },
) {
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.requirement.deleteMany({
      where: {
        projectId,
      },
    });

    await tx.projectModule.deleteMany({
      where: {
        projectId,
      },
    });

    await tx.businessRequirement.deleteMany({
      where: {
        projectId,
      },
    });

    await tx.glossaryTerm.deleteMany({
      where: {
        projectId,
      },
    });

    await tx.projectRequirementSetQualityAnalysis.deleteMany({
      where: {
        projectId,
      },
    });

    await tx.project.update({
      where: {
        id: projectId,
      },
      data: {
        initialDataStatus: input.status,
        initialDataStage: input.stage,
        initialDataStageMessage: input.message,
        initialDataProgress: input.progress,
        initialDataStageUpdatedAt: now,
        initialDataStartedAt: null,
        initialDataGeneratedAt: input.generatedAt,
        initialDataError: null,
        updatedAt: now,
      },
      select: {
        id: true,
      },
    });
  });

  return findProjectInitialDataStatus(projectId);
}

export async function updateProjectInitialDataStage(
  projectId: string,
  input: {
    stage: ProjectInitialDataStage;
    message: string;
    progress: number;
  },
  startedAt?: Date,
) {
  const now = new Date();
  const result = await prisma.project.updateMany({
    where: {
      id: projectId,
      ...(startedAt
        ? {
            initialDataStatus: ProjectInitialDataStatus.GENERATING,
            initialDataStartedAt: startedAt,
          }
        : {}),
    },
    data: {
      initialDataStage: input.stage,
      initialDataStageMessage: input.message,
      initialDataProgress: Math.max(0, Math.min(100, input.progress)),
      initialDataStageUpdatedAt: now,
    },
  });

  return result.count === 1;
}

export async function hasProjectInitialDataContent(projectId: string) {
  const [glossaryTerms, modules, businessRequirements, requirements] = await Promise.all([
    prisma.glossaryTerm.count({ where: { projectId } }),
    prisma.projectModule.count({ where: { projectId } }),
    prisma.businessRequirement.count({ where: { projectId } }),
    prisma.requirement.count({ where: { projectId } }),
  ]);

  return glossaryTerms + modules + businessRequirements + requirements > 0;
}

export async function findLatestProjectImportFile(projectId: string) {
  return prisma.fileAsset.findFirst({
    where: {
      projectId,
      purpose: FilePurpose.PROJECT_IMPORT,
    },
    orderBy: {
      createdAt: 'desc',
    },
    select: {
      id: true,
      bucket: true,
      objectKey: true,
      fileName: true,
      mimeType: true,
      sizeBytes: true,
    },
  });
}

export type ProjectInitialDataContextRecord = NonNullable<Awaited<ReturnType<typeof findProjectInitialDataContext>>>;

export async function findProjectInitialDataContext(projectId: string) {
  const [project, businessRequirementCategories, requirementSourceTypes] = await Promise.all([
    prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        problemStatement: true,
        language: {
          select: {
            id: true,
            code: true,
            name: true,
            nativeName: true,
          },
        },
        projectType: {
          select: {
            id: true,
            code: true,
            name: true,
            description: true,
          },
        },
        objectives: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: { id: true, text: true, sortOrder: true },
        },
        assumptions: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: { id: true, text: true, sortOrder: true },
        },
        dependencies: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: { id: true, text: true, sortOrder: true },
        },
        restrictions: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: { id: true, text: true, sortOrder: true },
        },
        scopeAreas: {
          orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            description: true,
            kind: true,
            sortOrder: true,
          },
        },
        stakeholders: {
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            name: true,
            description: true,
          },
        },
        roles: {
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            objective: true,
            sortOrder: true,
          },
        },
        clarifyingQuestions: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            externalQuestionId: true,
            question: true,
            kind: true,
            selectedOptionExternalId: true,
            selectedOptionExternalIds: true,
            freeTextAnswer: true,
            sortOrder: true,
            options: {
              orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
              select: {
                id: true,
                externalOptionId: true,
                label: true,
                sortOrder: true,
              },
            },
          },
        },
      },
    }),
    prisma.businessRequirementCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        sortOrder: true,
      },
    }),
    prisma.requirementSourceType.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        sortOrder: true,
      },
    }),
  ]);

  if (!project) {
    return null;
  }

  return {
    ...project,
    scopeIncluded: project.scopeAreas.filter((area) => area.kind === ProjectScopeKind.INCLUDED),
    scopeExcluded: project.scopeAreas.filter((area) => area.kind === ProjectScopeKind.EXCLUDED),
    businessRequirementCategories,
    requirementSourceTypes,
  };
}

export async function markAsDeleted(projectId: string) {
  return prisma.project.update({
    where: { id: projectId },
    data: { deletedAt: new Date() },
  });
}

export async function updateName(projectId: string, name: string) {
  return prisma.project.update({
    where: { id: projectId },
    data: { name },
  });
}

function normalizeInitialDataCode(value: string | null | undefined) {
  const code = value?.trim();
  return code ? code.toUpperCase() : null;
}

function buildCodeSequenceState(existingCodes: Array<string | null>) {
  const state = new Map<string, number>();

  for (const code of existingCodes) {
    if (!code) {
      continue;
    }

    const match = code.match(/^([A-Z]+)-(\d{2,})$/);
    if (!match) {
      continue;
    }

    const [, prefix, sequence] = match;
    state.set(prefix, Math.max(state.get(prefix) ?? 0, Number.parseInt(sequence, 10)));
  }

  return state;
}

function nextInitialDataCode(prefix: string, state: Map<string, number>) {
  const next = (state.get(prefix) ?? 0) + 1;
  state.set(prefix, next);
  return `${prefix}-${String(next).padStart(2, '0')}`;
}

function normalizeGeneratedGlossaryTerms(input: InitialProjectDataGeneration['glossaryTerms']) {
  const terms = new Map<string, { term: string; definition: string }>();

  for (const item of input) {
    const term = item.term.trim();
    const definition = item.definition.trim();
    const key = term.toLocaleLowerCase();

    if (!terms.has(key)) {
      terms.set(key, { term, definition });
    }
  }

  return Array.from(terms.values());
}

function requirementCodePrefixForInitialData(type: RequirementType) {
  return requirementCodePrefixesByType[type];
}

const projectInitialDataLogScope = 'project-initial-data';
const initialDataPersistTransactionMaxWaitMs = 15_000;
const initialDataPersistTransactionTimeoutMs = 120_000;

function elapsedMs(startedAtMs: number) {
  return Date.now() - startedAtMs;
}

function logInitialDataRepo(event: string, dims: Record<string, unknown>) {
  logServerInfo(projectInitialDataLogScope, event, dims);
}

function logInitialDataRepoError(event: string, error: unknown, dims: Record<string, unknown>) {
  logServerError(projectInitialDataLogScope, event, error, dims);
}

export async function persistProjectInitialData(
  projectId: string,
  input: InitialProjectDataGeneration,
  startedAt?: Date,
  traceId?: string,
) {
  const persistStartedAtMs = Date.now();
  const logDims = { traceId: traceId ?? null, projectId };
  const expectedSubmodules = input.modules.reduce((total, module) => total + module.submodules.length, 0);
  const expectedAcceptanceCriteria = input.requirements.reduce(
    (total, requirement) => total + requirement.acceptanceCriteria.length,
    0,
  );

  logInitialDataRepo('repo.persist.start', {
    ...logDims,
    glossaryTerms: input.glossaryTerms.length,
    businessRequirements: input.businessRequirements.length,
    modules: input.modules.length,
    submodules: expectedSubmodules,
    requirements: input.requirements.length,
    acceptanceCriteria: expectedAcceptanceCriteria,
    hasGenerationToken: Boolean(startedAt),
    transactionMaxWaitMs: initialDataPersistTransactionMaxWaitMs,
    transactionTimeoutMs: initialDataPersistTransactionTimeoutMs,
  });

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        if (startedAt) {
          const activeGeneration = await tx.project.findFirst({
            where: {
              id: projectId,
              initialDataStatus: ProjectInitialDataStatus.GENERATING,
              initialDataStartedAt: startedAt,
            },
            select: {
              id: true,
            },
          });

          if (!activeGeneration) {
            throw new Error('La generacion inicial ya no esta activa para este proyecto.');
          }

          logInitialDataRepo('repo.persist.generation_token_ok', {
            ...logDims,
            startedAt: startedAt.toISOString(),
          });
        }

        const [categories, sourceTypes, existingBusinessRequirementCodes, existingRequirementCodes] = await Promise.all(
          [
            tx.businessRequirementCategory.findMany({
              where: { isActive: true },
              select: { id: true, code: true },
            }),
            tx.requirementSourceType.findMany({
              where: { isActive: true },
              select: { id: true, code: true },
            }),
            tx.businessRequirement.findMany({
              where: { projectId },
              select: { code: true },
            }),
            tx.requirement.findMany({
              where: { projectId },
              select: { code: true },
            }),
          ],
        );

        const categoriesByCode = new Map(categories.map((category) => [category.code.toUpperCase(), category.id]));
        const sourceTypesByCode = new Map(
          sourceTypes.map((sourceType) => [sourceType.code.toUpperCase(), sourceType.id]),
        );
        const businessCodeState = buildCodeSequenceState(existingBusinessRequirementCodes.map(({ code }) => code));
        const requirementCodeState = buildCodeSequenceState(existingRequirementCodes.map(({ code }) => code));
        const businessRequirementIdsByTempId = new Map<string, string>();
        const moduleIdsByTempId = new Map<string, string>();

        logInitialDataRepo('repo.persist.catalogs_loaded', {
          ...logDims,
          categories: categories.length,
          sourceTypes: sourceTypes.length,
          existingBusinessRequirementCodes: existingBusinessRequirementCodes.length,
          existingRequirementCodes: existingRequirementCodes.length,
        });

        const glossaryTerms = normalizeGeneratedGlossaryTerms(input.glossaryTerms);
        if (glossaryTerms.length > 0) {
          const glossaryCreateResult = await tx.glossaryTerm.createMany({
            data: glossaryTerms.map((term) => ({
              projectId,
              term: term.term,
              definition: term.definition,
            })),
            skipDuplicates: true,
          });
          logInitialDataRepo('repo.persist.glossary_done', {
            ...logDims,
            normalizedTerms: glossaryTerms.length,
            createdTerms: glossaryCreateResult.count,
          });
        } else {
          logInitialDataRepo('repo.persist.glossary_skipped_empty', logDims);
        }

        for (const businessRequirement of input.businessRequirements) {
          const categoryCode = normalizeInitialDataCode(businessRequirement.categoryCode);
          const sourceTypeCode = normalizeInitialDataCode(businessRequirement.sourceTypeCode);
          const created = await tx.businessRequirement.create({
            data: {
              projectId,
              code: nextInitialDataCode('RB', businessCodeState),
              title: businessRequirement.title.trim(),
              description: businessRequirement.description.trim(),
              priority: businessRequirement.priority,
              risk: businessRequirement.risk,
              state: RequirementState.PROPOSED,
              categoryId: categoryCode ? (categoriesByCode.get(categoryCode) ?? null) : null,
              sourceTypeId: sourceTypeCode ? (sourceTypesByCode.get(sourceTypeCode) ?? null) : null,
            },
            select: {
              id: true,
            },
          });

          businessRequirementIdsByTempId.set(businessRequirement.tempId, created.id);
        }
        logInitialDataRepo('repo.persist.business_requirements_done', {
          ...logDims,
          createdBusinessRequirements: businessRequirementIdsByTempId.size,
        });

        for (const [moduleIndex, module] of input.modules.entries()) {
          const createdModule = await tx.projectModule.create({
            data: {
              projectId,
              name: module.name.trim(),
              description: module.description.trim(),
              sortOrder: moduleIndex + 1,
            },
            select: {
              id: true,
            },
          });

          moduleIdsByTempId.set(module.tempId, createdModule.id);

          for (const [submoduleIndex, submodule] of module.submodules.entries()) {
            const createdSubmodule = await tx.projectModule.create({
              data: {
                projectId,
                parentId: createdModule.id,
                name: submodule.name.trim(),
                description: submodule.description.trim(),
                sortOrder: submoduleIndex + 1,
              },
              select: {
                id: true,
              },
            });

            moduleIdsByTempId.set(submodule.tempId, createdSubmodule.id);
          }
        }
        logInitialDataRepo('repo.persist.modules_done', {
          ...logDims,
          createdModulesAndSubmodules: moduleIdsByTempId.size,
          expectedRootModules: input.modules.length,
          expectedSubmodules,
        });

        for (const requirement of input.requirements) {
          const moduleId = moduleIdsByTempId.get(requirement.moduleTempId);
          if (!moduleId) {
            throw new Error(`Submodulo no encontrado para ${requirement.moduleTempId}.`);
          }

          const derivedFromBusinessRequirementId = requirement.derivedFromBusinessRequirementTempId
            ? (businessRequirementIdsByTempId.get(requirement.derivedFromBusinessRequirementTempId) ?? null)
            : null;

          if (requirement.derivedFromBusinessRequirementTempId && !derivedFromBusinessRequirementId) {
            throw new Error(
              `Requerimiento de negocio no encontrado para ${requirement.derivedFromBusinessRequirementTempId}.`,
            );
          }

          const createdRequirement = await tx.requirement.create({
            data: {
              projectId,
              moduleId,
              derivedFromBusinessRequirementId,
              code: nextInitialDataCode(requirementCodePrefixForInitialData(requirement.type), requirementCodeState),
              title: requirement.title.trim(),
              description: requirement.description.trim(),
              type: requirement.type,
              level: requirement.level,
              priority: requirement.priority,
              risk: requirement.risk,
              difficulty: requirement.difficulty,
              state: RequirementState.PROPOSED,
            },
            select: {
              id: true,
            },
          });

          const justification = requirement.justification.trim();
          if (justification) {
            await tx.requirementJustification.create({
              data: {
                requirementId: createdRequirement.id,
                text: justification,
              },
            });
          }

          await tx.acceptanceCriterion.createMany({
            data: requirement.acceptanceCriteria.map((text, index) => ({
              requirementId: createdRequirement.id,
              code: `CA-${String(index + 1).padStart(2, '0')}`,
              text: text.trim(),
              sortOrder: index + 1,
            })),
          });
        }
        logInitialDataRepo('repo.persist.requirements_done', {
          ...logDims,
          createdRequirements: input.requirements.length,
          createdAcceptanceCriteria: expectedAcceptanceCriteria,
        });

        await tx.project.update({
          where: { id: projectId },
          data: {
            updatedAt: new Date(),
          },
          select: {
            id: true,
          },
        });
        logInitialDataRepo('repo.persist.project_touched', logDims);
      },
      {
        maxWait: initialDataPersistTransactionMaxWaitMs,
        timeout: initialDataPersistTransactionTimeoutMs,
      },
    );

    logInitialDataRepo('repo.persist.done', {
      ...logDims,
      elapsedMs: elapsedMs(persistStartedAtMs),
    });

    return result;
  } catch (error) {
    logInitialDataRepoError('repo.persist.failed', error, {
      ...logDims,
      elapsedMs: elapsedMs(persistStartedAtMs),
    });
    throw error;
  }
}

export async function createProjectGraph(input: CreateProjectGraphInput) {
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        ownerId: input.ownerId,
        languageId: input.languageId,
        projectTypeId: input.projectTypeId,
        name: input.name,
        description: input.description,
        problemStatement: input.problemStatement,
        status: ProjectStatus.DRAFT,
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (input.objectives.length > 0) {
      await tx.projectObjective.createMany({
        data: input.objectives.map((text, index) => ({
          projectId: project.id,
          text,
          sortOrder: index + 1,
        })),
      });
    }

    if (input.scopeIncluded.length > 0) {
      await tx.projectScopeArea.createMany({
        data: input.scopeIncluded.map((description, index) => ({
          projectId: project.id,
          description,
          kind: ProjectScopeKind.INCLUDED,
          sortOrder: index + 1,
        })),
      });
    }

    if (input.scopeExcluded.length > 0) {
      await tx.projectScopeArea.createMany({
        data: input.scopeExcluded.map((description, index) => ({
          projectId: project.id,
          description,
          kind: ProjectScopeKind.EXCLUDED,
          sortOrder: index + 1,
        })),
      });
    }

    if (input.assumptions.length > 0) {
      await tx.projectAssumption.createMany({
        data: input.assumptions.map((text, index) => ({
          projectId: project.id,
          text,
          sortOrder: index + 1,
        })),
      });
    }

    if (input.dependencies.length > 0) {
      await tx.projectDependency.createMany({
        data: input.dependencies.map((text, index) => ({
          projectId: project.id,
          text,
          sortOrder: index + 1,
        })),
      });
    }

    if (input.restrictions.length > 0) {
      await tx.projectRestriction.createMany({
        data: input.restrictions.map((text, index) => ({
          projectId: project.id,
          text,
          sortOrder: index + 1,
        })),
      });
    }

    if (input.roles.length > 0) {
      await tx.projectRole.createMany({
        data: input.roles.map((role, index) => ({
          projectId: project.id,
          name: role.name,
          objective: role.objective,
          sortOrder: index + 1,
        })),
      });
    }

    if (input.stakeholders.length > 0) {
      await tx.stakeholder.createMany({
        data: input.stakeholders.map((stakeholder) => ({
          projectId: project.id,
          name: stakeholder.name,
          description: stakeholder.description || null,
        })),
      });
    }

    for (const [questionIndex, clarifyingQuestion] of input.clarifyingQuestions.entries()) {
      const createdQuestion = await tx.projectClarifyingQuestion.create({
        data: {
          projectId: project.id,
          externalQuestionId: clarifyingQuestion.externalQuestionId,
          question: clarifyingQuestion.question,
          kind: clarifyingQuestion.kind,
          selectedOptionExternalId: clarifyingQuestion.selectedOptionExternalId,
          selectedOptionExternalIds: asJson(clarifyingQuestion.selectedOptionExternalIds),
          freeTextAnswer: clarifyingQuestion.freeTextAnswer,
          sortOrder: questionIndex + 1,
        },
        select: { id: true },
      });

      if (clarifyingQuestion.options.length > 0) {
        await tx.projectClarifyingQuestionOption.createMany({
          data: clarifyingQuestion.options.map((option, optionIndex) => ({
            questionId: createdQuestion.id,
            externalOptionId: option.id,
            label: option.label,
            sortOrder: optionIndex + 1,
          })),
        });
      }
    }

    if (input.uploadedFile) {
      await tx.fileAsset.create({
        data: {
          projectId: project.id,
          uploadedById: input.uploadedFile.uploadedById,
          provider: StorageProvider.GCS,
          bucket: input.uploadedFile.bucket,
          objectKey: input.uploadedFile.objectKey,
          fileName: input.uploadedFile.fileName,
          mimeType: input.uploadedFile.mimeType,
          sizeBytes: BigInt(input.uploadedFile.sizeBytes),
          purpose: FilePurpose.PROJECT_IMPORT,
        },
      });
    }

    return project;
  });
}

export type ProjectOverviewRepoRecord = {
  id: string;
  description: string;
  problemStatement: string;
  status: ProjectStatus;
  languageId: string;
  projectTypeId: string;
  language: {
    id: string;
    name: string;
    nativeName: string;
  };
  projectType: {
    id: string;
    name: string;
  };
  objectives: Array<{ id: string; text: string; sortOrder: number }>;
  assumptions: Array<{ id: string; text: string; sortOrder: number }>;
  dependencies: Array<{ id: string; text: string; sortOrder: number }>;
  restrictions: Array<{ id: string; text: string; sortOrder: number }>;
  scopeIncluded: Array<{
    id: string;
    description: string;
    sortOrder: number;
  }>;
  scopeExcluded: Array<{
    id: string;
    description: string;
    sortOrder: number;
  }>;
  stakeholders: Array<{
    id: string;
    name: string;
    description: string | null;
  }>;
};

export async function findProjectOverview(projectId: string): Promise<ProjectOverviewRepoRecord | null> {
  const row = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
    select: {
      id: true,
      description: true,
      problemStatement: true,
      status: true,
      languageId: true,
      projectTypeId: true,
      language: {
        select: { id: true, name: true, nativeName: true },
      },
      projectType: {
        select: { id: true, name: true },
      },
      objectives: {
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: { id: true, text: true, sortOrder: true },
      },
      assumptions: {
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: { id: true, text: true, sortOrder: true },
      },
      dependencies: {
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: { id: true, text: true, sortOrder: true },
      },
      restrictions: {
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: { id: true, text: true, sortOrder: true },
      },
      scopeAreas: {
        orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          kind: true,
          description: true,
          sortOrder: true,
        },
      },
      stakeholders: {
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, description: true },
      },
    },
  });

  if (!row) {
    return null;
  }

  const scopeIncluded = row.scopeAreas
    .filter((a) => a.kind === ProjectScopeKind.INCLUDED)
    .map(({ id, description, sortOrder }) => ({
      id,
      description,
      sortOrder,
    }));
  const scopeExcluded = row.scopeAreas
    .filter((a) => a.kind === ProjectScopeKind.EXCLUDED)
    .map(({ id, description, sortOrder }) => ({
      id,
      description,
      sortOrder,
    }));

  return {
    id: row.id,
    description: row.description,
    problemStatement: row.problemStatement,
    status: row.status,
    languageId: row.languageId,
    projectTypeId: row.projectTypeId,
    language: row.language,
    projectType: row.projectType,
    objectives: row.objectives,
    assumptions: row.assumptions,
    dependencies: row.dependencies,
    restrictions: row.restrictions,
    scopeIncluded,
    scopeExcluded,
    stakeholders: row.stakeholders,
  };
}

export async function updateProjectOverviewBasics(
  projectId: string,
  input: {
    description: string;
    problemStatement: string;
    projectTypeId: string;
  },
) {
  return prisma.project.update({
    where: { id: projectId },
    data: {
      description: input.description,
      problemStatement: input.problemStatement,
      projectTypeId: input.projectTypeId,
    },
    select: {
      id: true,
      description: true,
      problemStatement: true,
      projectTypeId: true,
    },
  });
}

async function nextObjectiveSortOrder(projectId: string) {
  const agg = await prisma.projectObjective.aggregate({
    where: { projectId },
    _max: { sortOrder: true },
  });
  return (agg._max.sortOrder ?? 0) + 1;
}

async function nextAssumptionSortOrder(projectId: string) {
  const agg = await prisma.projectAssumption.aggregate({
    where: { projectId },
    _max: { sortOrder: true },
  });
  return (agg._max.sortOrder ?? 0) + 1;
}

async function nextDependencySortOrder(projectId: string) {
  const agg = await prisma.projectDependency.aggregate({
    where: { projectId },
    _max: { sortOrder: true },
  });
  return (agg._max.sortOrder ?? 0) + 1;
}

async function nextRestrictionSortOrder(projectId: string) {
  const agg = await prisma.projectRestriction.aggregate({
    where: { projectId },
    _max: { sortOrder: true },
  });
  return (agg._max.sortOrder ?? 0) + 1;
}

export async function createProjectObjectiveItem(projectId: string, text: string) {
  const sortOrder = await nextObjectiveSortOrder(projectId);
  return prisma.projectObjective.create({
    data: { projectId, text, sortOrder },
    select: { id: true, text: true, sortOrder: true },
  });
}

export async function updateProjectObjectiveItem(projectId: string, id: string, text: string) {
  return prisma.projectObjective.updateMany({
    where: { id, projectId },
    data: { text },
  });
}

export async function deleteProjectObjectiveItem(projectId: string, id: string) {
  return prisma.projectObjective.deleteMany({
    where: { id, projectId },
  });
}

export async function createProjectAssumptionItem(projectId: string, text: string) {
  const sortOrder = await nextAssumptionSortOrder(projectId);
  return prisma.projectAssumption.create({
    data: { projectId, text, sortOrder },
    select: { id: true, text: true, sortOrder: true },
  });
}

export async function updateProjectAssumptionItem(projectId: string, id: string, text: string) {
  return prisma.projectAssumption.updateMany({
    where: { id, projectId },
    data: { text },
  });
}

export async function deleteProjectAssumptionItem(projectId: string, id: string) {
  return prisma.projectAssumption.deleteMany({
    where: { id, projectId },
  });
}

export async function createProjectDependencyItem(projectId: string, text: string) {
  const sortOrder = await nextDependencySortOrder(projectId);
  return prisma.projectDependency.create({
    data: { projectId, text, sortOrder },
    select: { id: true, text: true, sortOrder: true },
  });
}

export async function updateProjectDependencyItem(projectId: string, id: string, text: string) {
  return prisma.projectDependency.updateMany({
    where: { id, projectId },
    data: { text },
  });
}

export async function deleteProjectDependencyItem(projectId: string, id: string) {
  return prisma.projectDependency.deleteMany({
    where: { id, projectId },
  });
}

export async function createProjectRestrictionItem(projectId: string, text: string) {
  const sortOrder = await nextRestrictionSortOrder(projectId);
  return prisma.projectRestriction.create({
    data: { projectId, text, sortOrder },
    select: { id: true, text: true, sortOrder: true },
  });
}

export async function updateProjectRestrictionItem(projectId: string, id: string, text: string) {
  return prisma.projectRestriction.updateMany({
    where: { id, projectId },
    data: { text },
  });
}

export async function deleteProjectRestrictionItem(projectId: string, id: string) {
  return prisma.projectRestriction.deleteMany({
    where: { id, projectId },
  });
}

async function nextScopeAreaSortOrder(projectId: string, kind: ProjectScopeKind) {
  const agg = await prisma.projectScopeArea.aggregate({
    where: { projectId, kind },
    _max: { sortOrder: true },
  });
  return (agg._max.sortOrder ?? 0) + 1;
}

export async function createProjectScopeArea(
  projectId: string,
  input: { kind: ProjectScopeKind; description: string },
) {
  const sortOrder = await nextScopeAreaSortOrder(projectId, input.kind);
  return prisma.projectScopeArea.create({
    data: {
      projectId,
      kind: input.kind,
      description: input.description,
      sortOrder,
    },
    select: {
      id: true,
      kind: true,
      description: true,
      sortOrder: true,
    },
  });
}

export async function updateProjectScopeArea(projectId: string, id: string, input: { description: string }) {
  const existing = await prisma.projectScopeArea.findFirst({
    where: { id, projectId },
    select: { kind: true },
  });
  if (!existing) {
    return { count: 0 };
  }
  return prisma.projectScopeArea.updateMany({
    where: { id, projectId },
    data: {
      description: input.description,
    },
  });
}

export async function deleteProjectScopeArea(projectId: string, id: string) {
  const existing = await prisma.projectScopeArea.findFirst({
    where: { id, projectId },
    select: { id: true },
  });
  if (!existing) {
    return { count: 0 };
  }

  const usage = await prisma.businessRequirementScope.count({
    where: { scopeAreaId: id },
  });
  if (usage > 0) {
    throw new Error('No se puede eliminar este elemento de alcance porque está vinculado a requerimientos de negocio.');
  }

  return prisma.projectScopeArea.deleteMany({
    where: { id, projectId },
  });
}

export async function createStakeholderRecord(projectId: string, input: { name: string; description: string | null }) {
  return prisma.stakeholder.create({
    data: {
      projectId,
      name: input.name,
      description: input.description,
    },
    select: { id: true, name: true, description: true },
  });
}

export async function updateStakeholderRecord(
  projectId: string,
  id: string,
  input: { name: string; description: string | null },
) {
  return prisma.stakeholder.updateMany({
    where: { id, projectId },
    data: {
      name: input.name,
      description: input.description,
    },
  });
}

export async function deleteStakeholderRecord(projectId: string, id: string) {
  return prisma.stakeholder.deleteMany({
    where: { id, projectId },
  });
}

function getSnapshotString(snapshot: Record<string, unknown>, key: string) {
  const value = snapshot[key];
  return typeof value === 'string' ? value : null;
}

function getSnapshotStringArray(snapshot: Record<string, unknown>, key: string) {
  const value = snapshot[key];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function getSnapshotRecordArray(snapshot: Record<string, unknown>, key: string) {
  const value = snapshot[key];
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item),
      )
    : [];
}

export async function restoreProjectModuleFromSnapshot(projectId: string, snapshot: Record<string, unknown>) {
  const id = getSnapshotString(snapshot, 'id');
  const name = getSnapshotString(snapshot, 'name');
  if (!id || !name) {
    throw new Error('El snapshot del modulo no contiene los datos minimos para restaurar.');
  }

  const sortOrder = await getNextProjectModuleSortOrder(projectId, getSnapshotString(snapshot, 'parentId'));
  return prisma.projectModule.create({
    data: {
      id,
      projectId,
      parentId: getSnapshotString(snapshot, 'parentId'),
      name,
      description: getSnapshotString(snapshot, 'description'),
      sortOrder,
    },
  });
}

export async function restoreGlossaryTermFromSnapshot(projectId: string, snapshot: Record<string, unknown>) {
  const id = getSnapshotString(snapshot, 'id');
  const term = getSnapshotString(snapshot, 'term');
  const definition = getSnapshotString(snapshot, 'definition');
  if (!id || !term || !definition) {
    throw new Error('El snapshot del glosario no contiene los datos minimos para restaurar.');
  }

  return prisma.glossaryTerm.create({
    data: { id, projectId, term, definition },
  });
}

export async function restoreProjectRoleFromSnapshot(projectId: string, snapshot: Record<string, unknown>) {
  const id = getSnapshotString(snapshot, 'id');
  const name = getSnapshotString(snapshot, 'name');
  const objective = getSnapshotString(snapshot, 'objective');
  if (!id || !name || !objective) {
    throw new Error('El snapshot del rol no contiene los datos minimos para restaurar.');
  }

  const sortOrder = await getNextProjectRoleSortOrder(projectId);
  return prisma.projectRole.create({
    data: { id, projectId, name, objective, sortOrder },
  });
}

export async function restoreRequirementRelationFromSnapshot(projectId: string, snapshot: Record<string, unknown>) {
  const id = getSnapshotString(snapshot, 'id');
  const sourceRequirementId = getSnapshotString(snapshot, 'sourceRequirementId');
  const targetRequirementId = getSnapshotString(snapshot, 'targetRequirementId');
  const type = getSnapshotString(snapshot, 'type');
  if (!id || !sourceRequirementId || !targetRequirementId || !type) {
    throw new Error('El snapshot de la relacion no contiene los datos minimos para restaurar.');
  }

  return prisma.requirementRelation.create({
    data: {
      id,
      sourceRequirementId,
      targetRequirementId,
      type: type as RequirementRelationType,
    },
  });
}

export async function restoreBusinessRequirementFromSnapshot(projectId: string, snapshot: Record<string, unknown>) {
  const id = getSnapshotString(snapshot, 'id');
  const code = getSnapshotString(snapshot, 'code');
  const description = getSnapshotString(snapshot, 'description');
  const state = getSnapshotString(snapshot, 'state');
  if (!id || !code || !description || !state) {
    throw new Error('El snapshot del requerimiento de negocio no contiene los datos minimos para restaurar.');
  }

  return prisma.$transaction(async (tx) => {
    const restored = await tx.businessRequirement.create({
      data: {
        id,
        projectId,
        code,
        title: getSnapshotString(snapshot, 'title'),
        description,
        priority: getSnapshotString(snapshot, 'priority') as never,
        risk: getSnapshotString(snapshot, 'risk') as never,
        state: state as RequirementState,
        categoryId: getSnapshotString(snapshot, 'categoryId'),
        sourceTypeId: getSnapshotString(snapshot, 'sourceTypeId'),
        version: typeof snapshot.version === 'number' ? snapshot.version : 1,
      },
      select: { id: true },
    });

    const scopeAreaIds = getSnapshotStringArray(snapshot, 'scopeAreaIds');
    if (scopeAreaIds.length > 0) {
      await tx.businessRequirementScope.createMany({
        data: businessRequirementScopeCreateManyData(restored.id, scopeAreaIds),
        skipDuplicates: true,
      });
    }

    return restored;
  });
}

export async function restoreProjectRequirementFromSnapshot(projectId: string, snapshot: Record<string, unknown>) {
  const id = getSnapshotString(snapshot, 'id');
  const code = getSnapshotString(snapshot, 'code');
  const description = getSnapshotString(snapshot, 'description');
  const moduleId = getSnapshotString(snapshot, 'moduleId');
  const type = getSnapshotString(snapshot, 'type');
  const level = getSnapshotString(snapshot, 'level');
  const priority = getSnapshotString(snapshot, 'priority');
  const risk = getSnapshotString(snapshot, 'risk');
  const difficulty = getSnapshotString(snapshot, 'difficulty');
  const state = getSnapshotString(snapshot, 'state');
  if (!id || !code || !description || !moduleId || !type || !level || !priority || !risk || !difficulty || !state) {
    throw new Error('El snapshot del requerimiento no contiene los datos minimos para restaurar.');
  }

  return prisma.$transaction(async (tx) => {
    const restored = await tx.requirement.create({
      data: {
        id,
        projectId,
        moduleId,
        code,
        title: getSnapshotString(snapshot, 'title'),
        description,
        type: type as never,
        level: level as never,
        priority: priority as never,
        risk: risk as never,
        difficulty: difficulty as never,
        state: state as never,
        derivedFromBusinessRequirementId: getSnapshotString(snapshot, 'derivedFromBusinessRequirementId'),
        derivedFromRequirementId: getSnapshotString(snapshot, 'parentRequirementId'),
        version: typeof snapshot.version === 'number' ? snapshot.version : 1,
      },
      select: { id: true },
    });

    const justification = getSnapshotString(snapshot, 'justification');
    if (justification) {
      await tx.requirementJustification.create({
        data: { requirementId: restored.id, text: justification },
      });
    }

    const criteria = getSnapshotRecordArray(snapshot, 'acceptanceCriteria');
    if (criteria.length > 0) {
      await tx.acceptanceCriterion.createMany({
        data: criteria.flatMap((criterion, index) => {
          const text = getSnapshotString(criterion, 'text');
          if (!text) return [];
          return [
            {
              id: getSnapshotString(criterion, 'id') ?? undefined,
              requirementId: restored.id,
              code: getSnapshotString(criterion, 'code'),
              text,
              sortOrder: index + 1,
            },
          ];
        }),
      });
    }

    return restored;
  });
}
