import * as projectRepo from '#/server/repositories/projects.repository';
import type {
  ApplyRequirementCorrectionInput,
  BusinessRequirementEditorInput,
  CreateBusinessRequirementInput,
  CreateGlossaryTermInput,
  CreateProjectRequirementInput,
  ClarifyingQuestionInput,
  CreateProjectInput,
  CreateProjectModuleInput,
  CreateProjectObjectiveItemInput,
  CreateProjectAssumptionItemInput,
  CreateProjectDependencyItemInput,
  CreateProjectRestrictionItemInput,
  CreateProjectScopeAreaItemInput,
  CreateProjectOverviewStakeholderInput,
  CreateProjectRoleInput,
  CreateRequirementAcceptanceCriterionInput,
  CreateRequirementRelationInput,
  DeleteBusinessRequirementInput,
  DeleteGlossaryTermInput,
  DeleteProjectRequirementInput,
  DeleteRequirementAcceptanceCriterionInput,
  DeleteRequirementRelationInput,
  DismissRequirementAiSuggestionInput,
  DeleteProjectObjectiveItemInput,
  DeleteProjectAssumptionItemInput,
  DeleteProjectDependencyItemInput,
  DeleteProjectRestrictionItemInput,
  DeleteProjectScopeAreaItemInput,
  DeleteProjectOverviewStakeholderInput,
  DeleteProjectModuleInput,
  DeleteProjectRoleInput,
  GetProjectOverviewInput,
  GetProjectBusinessRequirementsWorkspaceInput,
  GetProjectGlossaryInput,
  GetRequirementHistoryInput,
  GetProjectModulesWorkspaceInput,
  GetProjectRolesInput,
  GlossaryTermRecord,
  ImportFileInput,
  ProjectOverviewApiRecord,
  RequirementHistoryRecord,
  ProjectRoleRecord,
  ReevaluateBusinessRequirementQualityInput,
  ReevaluateRequirementQualityInput,
  ReevaluateProjectRequirementSetQualityInput,
  UpdateGlossaryTermInput,
  UpdateBusinessRequirementInput,
  UpdateProjectRequirementInput,
  UpdateProjectOverviewBasicsInput,
  UpdateProjectObjectiveItemInput,
  UpdateProjectAssumptionItemInput,
  UpdateProjectDependencyItemInput,
  UpdateProjectRestrictionItemInput,
  UpdateProjectScopeAreaItemInput,
  UpdateProjectOverviewStakeholderInput,
  UpdateProjectModuleInput,
  UpdateProjectRoleInput,
  UpdateRequirementAcceptanceCriterionInput,
} from '#/server/schemas/project.schema';
import {
  Prisma,
  QualityAnalysisStatus,
  RequirementHistorySource,
  RequirementSetQualityScopeType,
  RequirementState,
} from '#/generated/prisma/client';
import type { AskBusinessRequirementsAssistantInput } from '#/server/schemas/ai.schema';
import {
  getNextRequirementCodeForType,
  isSymmetricRequirementRelationType,
  requirementTypeCodeToLabel,
  requirementDifficultyLabelToCode,
  requirementLevelLabelToCode,
  requirementPriorityLabelToCode,
  requirementRiskLabelToCode,
  requirementStatusLabelToCode,
  requirementTypeLabelToCode,
  defaultRequirementDraft,
} from '#/lib/requirements';
import { uploadBytesToGcs } from '#/server/services/storage.service';
import {
  analyzeBusinessRequirementQuality,
  analyzeRequirementQuality,
  analyzeProjectRequirementSetQuality,
  askBusinessRequirementsAssistant,
  classifyRequirementType,
  generateRequirementShortTitle,
  streamRequirementShortTitle,
  suggestRequirementCorrection as suggestRequirementCorrectionWithAi,
  suggestBusinessRequirementCategory,
  suggestRequirementStructure,
} from '#/server/services/ai.service';
import {
  acceptanceCriterionHistoryComparableFields,
  asHistoryRecord,
  buildRequirementHistoryFieldDiffs,
  getRequirementHistorySnapshot,
  requirementHistoryComparableFields,
  summarizeRequirementHistoryDiffs,
} from '#/lib/requirement-history';

function assertUniqueValues(values: string[], label: string) {
  const seen = new Set<string>();

  for (const value of values) {
    const key = value.trim().toLocaleLowerCase();

    if (seen.has(key)) {
      throw new Error(`${label} contains duplicate elements.`);
    }

    seen.add(key);
  }
}

function ensureScoreMessageExplainsGap(input: { score: number; message: string; reason?: string | null }) {
  const message = input.message.trim();
  const reason = input.reason?.trim();

  if (input.score >= 5 || !reason) {
    return message;
  }

  const normalizedMessage = message.toLocaleLowerCase();
  const normalizedReason = reason.toLocaleLowerCase();

  if (normalizedMessage.includes(normalizedReason)) {
    return message;
  }

  return `${message} Motivo: ${reason}`;
}

function trimList(values: string[]) {
  return values.map((value) => value.trim()).filter(Boolean);
}

function normalizeClarifyingQuestions(
  questions: ClarifyingQuestionInput[],
  answers: CreateProjectInput['clarifyingAnswers'],
) {
  const answersByQuestionId = new Map(
    answers.map((answer) => [
      answer.questionId.trim(),
      {
        selectedOptionIds: answer.selectedOptionIds.map((optionId) => optionId.trim()).filter(Boolean),
        freeText: answer.freeText.trim(),
      },
    ]),
  );

  return questions.map((question) => {
    const answer = answersByQuestionId.get(question.id);

    return {
      externalQuestionId: question.id,
      question: question.question.trim(),
      kind: question.kind,
      selectedOptionExternalId: answer?.selectedOptionIds[0] ?? null,
      selectedOptionExternalIds: answer?.selectedOptionIds ?? [],
      freeTextAnswer: answer?.freeText ? answer.freeText : null,
      options: question.options.map((option) => ({
        id: option.id.trim(),
        label: option.label.trim(),
      })),
    };
  });
}

function normalizeCreateProjectInput(input: CreateProjectInput) {
  const objectives = trimList(input.objectives);
  const scopeIncluded = trimList(input.scopeIncluded);
  const scopeExcluded = trimList(input.scopeExcluded);
  const assumptions = trimList(input.assumptions);
  const dependencies = trimList(input.dependencies);
  const restrictions = trimList(input.restrictions);
  const roles = input.roles.map((role) => ({
    name: role.name.trim(),
    objective: role.objective.trim(),
  }));
  const stakeholders = input.stakeholders
    .map((stakeholder) => ({
      name: stakeholder.name.trim(),
      description: stakeholder.description.trim(),
    }))
    .filter((stakeholder) => stakeholder.name);
  const clarifyingQuestions = normalizeClarifyingQuestions(input.clarifyingQuestions, input.clarifyingAnswers);

  assertUniqueValues(
    roles.map((role) => role.name),
    'The roles',
  );
  assertUniqueValues(
    stakeholders.map((stakeholder) => stakeholder.name),
    'The stakeholders',
  );

  return {
    name: input.name.trim(),
    languageId: input.languageId.trim(),
    projectTypeId: input.projectTypeId.trim(),
    description: input.description.trim(),
    problemStatement: input.problemStatement.trim(),
    objectives,
    scopeIncluded,
    scopeExcluded,
    assumptions,
    dependencies,
    restrictions,
    roles,
    stakeholders,
    clarifyingQuestions,
    importFile: input.importFile,
  };
}

async function uploadProjectImportFile(userId: string, importFile: ImportFileInput) {
  const buffer = Buffer.from(importFile.base64Content, 'base64');
  const upload = await uploadBytesToGcs({
    fileName: importFile.fileName,
    contentType: importFile.contentType,
    prefix: 'project-imports',
    body: buffer,
  });

  return {
    uploadedById: userId,
    bucket: upload.bucket,
    objectKey: upload.objectName,
    fileName: importFile.fileName,
    mimeType: importFile.contentType,
    sizeBytes: upload.size,
  };
}

export async function getProjects(userId: string, limit: number = 10) {
  return projectRepo.findManyByOwner(userId, limit);
}

export async function getProject(userId: string, projectId: string) {
  const project = await projectRepo.findByIdWithOwner(projectId);

  if (!project) {
    throw new Error('Project not found');
  }

  if (project.ownerId !== userId) {
    throw new Error('Forbidden');
  }

  if (project.deletedAt !== null) {
    throw new Error('Project is deleted');
  }

  return {
    id: project.id,
    name: project.name,
    owner: {
      id: project.owner.id,
      name: project.owner.name,
      imageUrl: project.owner.imageUrl,
      email: project.owner.email,
    },
  };
}

export async function getProjectCreationCatalogs() {
  return projectRepo.findActiveCreationCatalogs();
}

async function findOwnedProject(userId: string, projectId: string) {
  const project = await projectRepo.findById(projectId);

  if (!project) {
    throw new Error('Project not found');
  }

  if (project.ownerId !== userId) {
    throw new Error('Forbidden');
  }

  if (project.deletedAt !== null) {
    throw new Error('Project is deleted');
  }

  return project;
}

async function touchProjectUpdatedAt(projectId: string) {
  await projectRepo.touchProject(projectId);
}

async function assertOwnedGlossaryTerm(userId: string, projectId: string, glossaryTermId: string) {
  await findOwnedProject(userId, projectId);

  const term = await projectRepo.findGlossaryTermById(projectId, glossaryTermId);
  if (!term) {
    throw new Error('El término del glosario no existe en este proyecto.');
  }

  return term;
}

async function assertOwnedRole(userId: string, projectId: string, roleId: string) {
  await findOwnedProject(userId, projectId);

  const role = await projectRepo.findRoleById(projectId, roleId);
  if (!role) {
    throw new Error('El rol no existe en este proyecto.');
  }

  return role;
}

async function assertUniqueGlossaryTerm(projectId: string, term: string, currentGlossaryTermId?: string) {
  const existing = await projectRepo.findGlossaryTermByTerm(projectId, term);
  if (existing && existing.id !== currentGlossaryTermId) {
    throw new Error('Ya existe un término con ese nombre dentro del proyecto.');
  }
}

async function assertUniqueRoleName(projectId: string, name: string, currentRoleId?: string) {
  const existing = await projectRepo.findRoleByName(projectId, name);
  if (existing && existing.id !== currentRoleId) {
    throw new Error('Ya existe un rol con ese nombre dentro del proyecto.');
  }
}

export async function deleteProject(userId: string, projectId: string) {
  const before = await findOwnedProject(userId, projectId);
  const deleted = await projectRepo.markAsDeleted(projectId);
  await recordProjectAuditEvent({
    projectId,
    userId,
    entityType: 'project',
    entityId: projectId,
    operationType: 'project.delete',
    before,
    after: { id: deleted.id, deletedAt: deleted.deletedAt },
  });
  return deleted;
}

export async function renameProject(userId: string, projectId: string, name: string) {
  const before = await findOwnedProject(userId, projectId);
  const updated = await projectRepo.updateName(projectId, name);
  await recordProjectAuditEvent({
    projectId,
    userId,
    entityType: 'project',
    entityId: projectId,
    operationType: 'project.rename',
    before,
    after: { id: updated.id, name: updated.name },
  });
  return updated;
}

export async function getProjectGlossary(userId: string, input: GetProjectGlossaryInput) {
  await findOwnedProject(userId, input.projectId);
  return projectRepo.findGlossaryTermsByProjectId(input.projectId);
}

export async function createGlossaryTerm(userId: string, input: CreateGlossaryTermInput): Promise<GlossaryTermRecord> {
  await findOwnedProject(userId, input.projectId);
  await assertUniqueGlossaryTerm(input.projectId, input.term);
  const record = await projectRepo.createGlossaryTerm(input.projectId, input.term.trim(), input.definition.trim());
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'glossaryTerm',
    entityId: record.id,
    operationType: 'glossary.create',
    before: null,
    after: record,
  });
  return record;
}

export async function updateGlossaryTerm(userId: string, input: UpdateGlossaryTermInput): Promise<GlossaryTermRecord> {
  const before = await assertOwnedGlossaryTerm(userId, input.projectId, input.glossaryTermId);
  await assertUniqueGlossaryTerm(input.projectId, input.term, input.glossaryTermId);

  const record = await projectRepo.updateGlossaryTerm(
    input.projectId,
    input.glossaryTermId,
    input.term.trim(),
    input.definition.trim(),
  );
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'glossaryTerm',
    entityId: input.glossaryTermId,
    operationType: 'glossary.update',
    before,
    after: record,
  });
  return record;
}

export async function deleteGlossaryTerm(userId: string, input: DeleteGlossaryTermInput) {
  const before = await assertOwnedGlossaryTerm(userId, input.projectId, input.glossaryTermId);
  await projectRepo.deleteGlossaryTerm(input.projectId, input.glossaryTermId);
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'glossaryTerm',
    entityId: input.glossaryTermId,
    operationType: 'glossary.delete',
    before,
    after: null,
  });
}

export async function getProjectRoles(userId: string, input: GetProjectRolesInput) {
  await findOwnedProject(userId, input.projectId);
  return projectRepo.findRolesByProjectId(input.projectId);
}

export async function createProjectRole(userId: string, input: CreateProjectRoleInput): Promise<ProjectRoleRecord> {
  await findOwnedProject(userId, input.projectId);
  await assertUniqueRoleName(input.projectId, input.name);
  const record = await projectRepo.createProjectRole(input.projectId, input.name.trim(), input.objective.trim());
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'role',
    entityId: record.id,
    operationType: 'role.create',
    before: null,
    after: record,
  });
  return record;
}

export async function updateProjectRole(userId: string, input: UpdateProjectRoleInput): Promise<ProjectRoleRecord> {
  const before = await assertOwnedRole(userId, input.projectId, input.roleId);
  await assertUniqueRoleName(input.projectId, input.name, input.roleId);
  const record = await projectRepo.updateProjectRole(
    input.projectId,
    input.roleId,
    input.name.trim(),
    input.objective.trim(),
  );
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'role',
    entityId: input.roleId,
    operationType: 'role.update',
    before,
    after: record,
  });
  return record;
}

export async function deleteProjectRole(userId: string, input: DeleteProjectRoleInput) {
  const before = await assertOwnedRole(userId, input.projectId, input.roleId);
  await projectRepo.deleteProjectRole(input.projectId, input.roleId);
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'role',
    entityId: input.roleId,
    operationType: 'role.delete',
    before,
    after: null,
  });
}

function normalizeOptionalText(value: string | null | undefined) {
  const nextValue = value?.trim() ?? '';
  return nextValue.length > 0 ? nextValue : null;
}

function normalizeBusinessRequirementInput(input: BusinessRequirementEditorInput) {
  return {
    title: normalizeOptionalText(input.title),
    description: input.description.trim(),
    priority: input.priority ?? null,
    risk: input.risk ?? null,
    categoryId: input.categoryId ?? null,
    sourceTypeId: input.sourceTypeId ?? null,
    scopeAreaIds: Array.from(new Set(input.scopeAreaIds)),
    state: input.state,
  };
}

function getNextBusinessRequirementCode(existingCodes: Array<string | null>) {
  const maxValue = existingCodes.reduce((currentMax, code) => {
    if (!code) {
      return currentMax;
    }

    const match = code.match(/^RB-(\d{2,})$/);
    if (!match) {
      return currentMax;
    }

    return Math.max(currentMax, Number.parseInt(match[1], 10));
  }, 0);

  return `RB-${String(maxValue + 1).padStart(2, '0')}`;
}

function normalizeRequirementInput(
  input: CreateProjectRequirementInput['input'],
  resolvedType = input.type ?? defaultRequirementDraft.type,
) {
  return {
    title: normalizeOptionalText(input.title),
    description: input.description.trim(),
    type: requirementTypeLabelToCode(resolvedType),
    level: requirementLevelLabelToCode(input.level),
    priority: requirementPriorityLabelToCode(input.priority),
    risk: requirementRiskLabelToCode(input.risk),
    difficulty: requirementDifficultyLabelToCode(input.difficulty),
    state: requirementStatusLabelToCode(input.status),
    derivedFromBusinessRequirementId: input.derivedFromBusinessRequirementId ?? null,
    derivedFromRequirementId: input.derivedFromRequirementId ?? null,
    justification: input.justification.trim(),
  };
}

async function ensureRequirementShortTitle(input: {
  currentTitle: string | null;
  kind: 'businessRequirement' | 'requirement';
  description: string;
  type?: string | null;
  level?: string | null;
  moduleName?: string | null;
  justification?: string | null;
}) {
  if (input.currentTitle) {
    return input.currentTitle;
  }

  return generateRequirementShortTitle({
    kind: input.kind,
    description: input.description,
    type: input.type,
    level: input.level,
    moduleName: input.moduleName,
    justification: input.justification,
  });
}

type RequirementPostCreateStreamInput = {
  projectId: string;
  target: 'requirement' | 'businessRequirement';
  requirementId?: string | null;
  businessRequirementId?: string | null;
  generateTitle?: boolean;
  analyzeQuality?: boolean;
  suggestStructure?: boolean;
};

type RequirementPostCreateStreamEmit = (event: string, data?: unknown) => void | Promise<void>;

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new Error('La generacion fue cancelada.');
  }
}

function isUntitledWorkspaceTitle(title: string) {
  const normalized = title.trim().toLocaleLowerCase();
  return normalized === 'sin titulo' || normalized === 'sin título';
}

function normalizeSuggestionText(value: string | null | undefined, fallback: string, maxLength: number) {
  const normalized = value?.trim().replace(/\s+/g, ' ') || fallback;
  return normalized.slice(0, maxLength);
}

function normalizeSuggestionFingerprintPart(value: string | null | undefined) {
  return (value ?? 'none')
    .trim()
    .toLocaleLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 120);
}

function requirementRelationAlreadyExists(
  requirement: NonNullable<Awaited<ReturnType<typeof projectRepo.findWorkspaceRequirementById>>>,
  input: {
    sourceRequirementId: string;
    targetRequirementId: string;
    type: string;
  },
) {
  return requirement.relations.some((relation) => {
    const sameDirection =
      relation.sourceRequirementId === input.sourceRequirementId &&
      relation.targetRequirementId === input.targetRequirementId &&
      relation.type === input.type;

    if (sameDirection) {
      return true;
    }

    if (!isSymmetricRequirementRelationType(input.type)) {
      return false;
    }

    return (
      relation.sourceRequirementId === input.targetRequirementId &&
      relation.targetRequirementId === input.sourceRequirementId &&
      relation.type === input.type
    );
  });
}

async function findBusinessRequirementWorkspaceRecord(projectId: string, businessRequirementId: string) {
  const workspace = await projectRepo.findBusinessRequirementsWorkspaceByProjectId(projectId);
  const businessRequirement = workspace.businessRequirements.find((item) => item.id === businessRequirementId);

  if (!businessRequirement) {
    throw new Error('No se pudo cargar el requerimiento de negocio actualizado.');
  }

  return businessRequirement;
}

type RequirementSnapshotRecord = NonNullable<Awaited<ReturnType<typeof projectRepo.findWorkspaceRequirementById>>>;

async function snapshotRequirementForHistory(projectId: string, requirement: RequirementSnapshotRecord) {
  const [businessRequirementParent, requirementParent] = await Promise.all([
    requirement.derivedFromBusinessRequirementId
      ? projectRepo.findBusinessRequirementById(projectId, requirement.derivedFromBusinessRequirementId)
      : Promise.resolve(null),
    requirement.parentRequirementId
      ? projectRepo.findRequirementCodeTitleById(projectId, requirement.parentRequirementId)
      : Promise.resolve(null),
  ]);

  return {
    code: requirement.code,
    version: requirement.version,
    title: requirement.title,
    description: requirement.description,
    moduleId: requirement.moduleId,
    type: requirement.type,
    level: requirement.level,
    priority: requirement.priority,
    risk: requirement.risk,
    difficulty: requirement.difficulty,
    state: requirement.state,
    derivedFromBusinessRequirementId: requirement.derivedFromBusinessRequirementId,
    derivedFromBusinessRequirementCode: businessRequirementParent?.code ?? null,
    derivedFromBusinessRequirementTitle: businessRequirementParent?.title ?? null,
    derivedFromRequirementId: requirement.parentRequirementId,
    derivedFromRequirementCode: requirementParent?.code ?? null,
    derivedFromRequirementTitle: requirementParent?.title ?? null,
    justification: requirement.justification,
    acceptanceCriteria: requirement.acceptanceCriteria.map((criterion) => ({
      code: criterion.code,
      text: criterion.text,
    })),
  };
}

function snapshotAcceptanceCriterionForHistory(criterion: { code: string; text: string }) {
  return {
    criterionCode: criterion.code,
    criterionText: criterion.text,
  };
}

async function recordRequirementHistoryEvent(input: {
  projectId: string;
  requirementId: string;
  userId: string;
  source?: RequirementHistorySource;
  operationType: string;
  title: string;
  summary?: string;
  before: unknown | null;
  after: unknown | null;
  diffBefore?: unknown | null;
  diffAfter?: unknown | null;
  comparableFields?: readonly string[];
}) {
  const fieldDiffs = buildRequirementHistoryFieldDiffs(
    input.diffBefore ?? input.before,
    input.diffAfter ?? input.after,
    input.comparableFields,
  );

  if (fieldDiffs.length === 0) {
    return;
  }

  const summary = input.summary ?? summarizeRequirementHistoryDiffs(fieldDiffs);

  await projectRepo.createRequirementHistoryEvent({
    projectId: input.projectId,
    requirementId: input.requirementId,
    userId: input.userId,
    source: input.source ?? RequirementHistorySource.MANUAL,
    operationType: input.operationType,
    title: input.title,
    summary,
    beforeJson: input.before,
    afterJson: input.after,
    changedFields: fieldDiffs.map((diff) => diff.key),
  });

  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId: input.userId,
    entityType: 'requirement',
    entityId: input.requirementId,
    operationType: input.operationType,
    source: input.source ?? RequirementHistorySource.MANUAL,
    before: input.before,
    after: input.after,
    metadata: {
      title: input.title,
      summary,
      changedFields: fieldDiffs.map((diff) => diff.key),
    },
  });
}

async function recordProjectAuditEvent(input: {
  projectId: string;
  userId: string | null;
  entityType: string;
  entityId: string | null;
  operationType: string;
  source?: RequirementHistorySource | 'ASSISTANT' | 'SYSTEM' | 'MANUAL';
  before: unknown | null;
  after: unknown | null;
  metadata?: unknown | null;
}) {
  await projectRepo.createAuditEvent({
    projectId: input.projectId,
    userId: input.userId,
    entityType: input.entityType,
    entityId: input.entityId,
    operationType: input.operationType,
    source: String(input.source ?? 'MANUAL'),
    beforeJson: input.before,
    afterJson: input.after,
    metadata: input.metadata ?? null,
  });
}

function getActorName(user: { name: string | null; email: string | null } | null | undefined) {
  return user?.name || user?.email || null;
}

function mapAssistantCriterionSnapshots(change: {
  operationType: string;
  operation: unknown;
  beforeJson: unknown;
  afterJson: unknown;
}) {
  if (!change.operationType.startsWith('acceptanceCriterion.')) {
    return {
      before: change.beforeJson,
      after: change.afterJson,
      comparableFields: requirementHistoryComparableFields,
    };
  }

  const beforeRecord = asHistoryRecord(change.beforeJson);
  const afterRecord = asHistoryRecord(change.afterJson);
  const operationRecord = asHistoryRecord(change.operation);
  const operationText = operationRecord && typeof operationRecord.text === 'string' ? operationRecord.text : null;

  if (change.operationType === 'acceptanceCriterion.create') {
    return {
      before: null,
      after: {
        criterionText: operationText ?? afterRecord?.text ?? null,
      },
      comparableFields: acceptanceCriterionHistoryComparableFields,
    };
  }

  return {
    before: {
      criterionCode: beforeRecord?.code ?? null,
      criterionText: beforeRecord?.text ?? null,
    },
    after: {
      criterionCode: afterRecord?.code ?? beforeRecord?.code ?? null,
      criterionText: afterRecord?.text ?? operationText ?? null,
    },
    comparableFields: acceptanceCriterionHistoryComparableFields,
  };
}

function getAssistantHistorySnapshot(change: {
  operationType: string;
  operation: unknown;
  beforeJson: unknown;
  afterJson: unknown;
}) {
  const beforeSnapshot = getRequirementHistorySnapshot(change.beforeJson);

  if (change.operationType === 'acceptanceCriterion.create' && beforeSnapshot) {
    const operationRecord = asHistoryRecord(change.operation);
    const afterRecord = asHistoryRecord(change.afterJson);
    const text =
      (operationRecord && typeof operationRecord.text === 'string' ? operationRecord.text : null) ??
      (afterRecord && typeof afterRecord.text === 'string' ? afterRecord.text : null);

    return {
      ...beforeSnapshot,
      acceptanceCriteria: text
        ? [
            ...beforeSnapshot.acceptanceCriteria,
            {
              code: null,
              text,
            },
          ]
        : beforeSnapshot.acceptanceCriteria,
    };
  }

  const afterSnapshot = getRequirementHistorySnapshot(change.afterJson, beforeSnapshot);

  if (
    change.operationType === 'requirement.update' &&
    afterSnapshot &&
    beforeSnapshot?.version != null &&
    afterSnapshot.version === beforeSnapshot.version
  ) {
    return {
      ...afterSnapshot,
      version: beforeSnapshot.version + 1,
    };
  }

  return afterSnapshot;
}

function mapManualHistoryRecord(
  event: Awaited<ReturnType<typeof projectRepo.findRequirementManualHistoryEvents>>[number],
): RequirementHistoryRecord {
  const comparableFields = event.operationType.startsWith('acceptanceCriterion.')
    ? acceptanceCriterionHistoryComparableFields
    : event.changedFields.length > 0
      ? event.changedFields
      : requirementHistoryComparableFields;
  const fieldDiffs = buildRequirementHistoryFieldDiffs(event.beforeJson, event.afterJson, comparableFields);

  return {
    id: event.id,
    source: event.source,
    operationType: event.operationType,
    title: event.title,
    summary: event.summary,
    actorName: getActorName(event.user),
    createdAt: event.createdAt.toISOString(),
    before: asHistoryRecord(event.beforeJson),
    after: asHistoryRecord(event.afterJson),
    changedFields: event.changedFields.length > 0 ? event.changedFields : fieldDiffs.map((diff) => diff.key),
    fieldDiffs,
    snapshot: getRequirementHistorySnapshot(event.afterJson),
  };
}

function mapAssistantHistoryRecord(
  change: Awaited<ReturnType<typeof projectRepo.findRequirementAssistantHistoryEvents>>[number],
): RequirementHistoryRecord {
  const diffSnapshot = mapAssistantCriterionSnapshots(change);
  let fieldDiffs = buildRequirementHistoryFieldDiffs(
    diffSnapshot.before,
    diffSnapshot.after,
    diffSnapshot.comparableFields,
  );

  if (fieldDiffs.length === 0) {
    fieldDiffs = buildRequirementHistoryFieldDiffs(diffSnapshot.before, diffSnapshot.after);
  }

  const appliedLog = change.actionLogs.at(0) ?? null;
  const versionSnapshot = getAssistantHistorySnapshot(change);

  return {
    id: `assistant:${change.id}`,
    source: 'ASSISTANT',
    operationType: change.operationType,
    title: change.title,
    summary: change.summary,
    actorName: getActorName(appliedLog?.user),
    createdAt: (appliedLog?.createdAt ?? change.updatedAt).toISOString(),
    before: asHistoryRecord(diffSnapshot.before),
    after: asHistoryRecord(diffSnapshot.after),
    changedFields: fieldDiffs.map((diff) => diff.key),
    fieldDiffs,
    snapshot: versionSnapshot,
  };
}

async function assertOwnedModule(userId: string, projectId: string, moduleId: string) {
  await findOwnedProject(userId, projectId);
  const module = await projectRepo.findProjectModuleById(projectId, moduleId);

  if (!module) {
    throw new Error('El módulo no existe en este proyecto.');
  }

  return module;
}

async function assertOwnedBusinessRequirement(userId: string, projectId: string, businessRequirementId: string) {
  await findOwnedProject(userId, projectId);
  const requirement = await projectRepo.findBusinessRequirementById(projectId, businessRequirementId);

  if (!requirement) {
    throw new Error('El requerimiento de negocio no existe en este proyecto.');
  }

  return requirement;
}

async function assertOwnedRequirement(userId: string, projectId: string, requirementId: string) {
  await findOwnedProject(userId, projectId);
  const requirement = await projectRepo.findRequirementById(projectId, requirementId);

  if (!requirement) {
    throw new Error('El requerimiento no existe en este proyecto.');
  }

  return requirement;
}

async function assertValidRequirementDerivation(input: {
  userId: string;
  projectId: string;
  requirementId: string | null;
  derivedFromBusinessRequirementId: string | null;
  derivedFromRequirementId: string | null;
}) {
  if (input.derivedFromBusinessRequirementId && input.derivedFromRequirementId) {
    throw new Error('Un requerimiento solo puede derivar de un requerimiento de negocio o de otro requerimiento.');
  }

  if (input.derivedFromBusinessRequirementId) {
    await assertOwnedBusinessRequirement(input.userId, input.projectId, input.derivedFromBusinessRequirementId);
  }

  if (!input.derivedFromRequirementId) {
    return;
  }

  if (input.requirementId && input.derivedFromRequirementId === input.requirementId) {
    throw new Error('Un requerimiento no puede derivar de si mismo.');
  }

  let currentParentId: string | null = input.derivedFromRequirementId;
  const visited = new Set<string>();

  for (let depth = 0; currentParentId && depth < 100; depth += 1) {
    if (input.requirementId && currentParentId === input.requirementId) {
      throw new Error('La derivacion propuesta crea un ciclo entre requerimientos.');
    }

    if (visited.has(currentParentId)) {
      throw new Error('La derivacion propuesta crea un ciclo entre requerimientos.');
    }

    visited.add(currentParentId);
    const parent = await assertOwnedRequirement(input.userId, input.projectId, currentParentId);
    currentParentId = parent.derivedFromRequirementId;
  }

  if (currentParentId) {
    throw new Error('La cadena de derivacion es demasiado profunda.');
  }
}

async function assertOwnedAcceptanceCriterion(userId: string, projectId: string, criterionId: string) {
  await findOwnedProject(userId, projectId);
  const criterion = await projectRepo.findAcceptanceCriterionById(projectId, criterionId);

  if (!criterion) {
    throw new Error('El criterio de aceptación no existe en este proyecto.');
  }

  return criterion;
}

export async function assertValidScopeAreas(projectId: string, scopeAreaIds: string[]) {
  if (scopeAreaIds.length === 0) {
    return [];
  }

  const scopeAreas = await projectRepo.findScopeAreasByIds(projectId, scopeAreaIds);
  if (scopeAreas.length !== scopeAreaIds.length) {
    throw new Error('Uno o más alcances seleccionados no existen en este proyecto.');
  }

  return scopeAreas;
}

async function assertValidIncludedScopeAreas(projectId: string, scopeAreaIds: string[]) {
  const scopeAreas = await assertValidScopeAreas(projectId, scopeAreaIds);
  if (scopeAreas.some((scopeArea) => scopeArea.kind !== 'INCLUDED')) {
    throw new Error('Los requerimientos de negocio solo pueden vincularse a alcances incluidos.');
  }

  return scopeAreas;
}

async function resolveBusinessRequirementCategory(
  projectId: string,
  input: ReturnType<typeof normalizeBusinessRequirementInput>,
  warnings: string[],
) {
  if (input.categoryId) {
    const category = await projectRepo.findBusinessRequirementCategoryById(input.categoryId);
    if (!category) {
      throw new Error('La categoría seleccionada no existe o está inactiva.');
    }

    return category.id;
  }

  try {
    const suggested = await suggestBusinessRequirementCategory({
      projectId,
      title: input.title,
      description: input.description,
    });

    if (!suggested.categoryCode) {
      return null;
    }

    const category = await projectRepo.findBusinessRequirementCategoryByCode(suggested.categoryCode);
    return category?.id ?? null;
  } catch (error) {
    console.error('No se pudo sugerir la categoría del requerimiento de negocio.', error);
    warnings.push('No se pudo asignar una categoría automáticamente. El requerimiento se guardó sin categoría.');
    return null;
  }
}

async function assertValidSourceType(sourceTypeId: string | null) {
  if (!sourceTypeId) {
    return null;
  }

  const sourceType = await projectRepo.findRequirementSourceTypeById(sourceTypeId);
  if (!sourceType) {
    throw new Error('La fuente seleccionada no existe o está inactiva.');
  }

  return sourceType.id;
}

function normalizeRequirementSetQualityScope(input: {
  scopeType?: RequirementSetQualityScopeType;
  moduleId?: string | null;
}): projectRepo.RequirementSetQualityScopeRecord {
  const scopeType = input.scopeType ?? RequirementSetQualityScopeType.PROJECT;

  if (scopeType === RequirementSetQualityScopeType.MODULE) {
    if (!input.moduleId) {
      throw new Error('El modulo es obligatorio para evaluar este subconjunto.');
    }

    return {
      scopeType,
      moduleId: input.moduleId,
    };
  }

  return {
    scopeType,
    moduleId: null,
  };
}

async function resolveRequirementTypeLabel(input: {
  explicitType?: CreateProjectRequirementInput['input']['type'];
  description: string;
  level?: string | null;
  moduleName?: string | null;
  moduleDescription?: string | null;
  justification?: string | null;
}) {
  if (input.explicitType) {
    return input.explicitType;
  }

  try {
    const classified = await classifyRequirementType({
      description: input.description,
      level: input.level,
      moduleName: input.moduleName,
      moduleDescription: input.moduleDescription,
      justification: input.justification,
    });

    if (classified.confidence < 0.45) {
      return defaultRequirementDraft.type;
    }

    return requirementTypeCodeToLabel(classified.type);
  } catch (error) {
    console.error('No se pudo clasificar automaticamente el tipo del requerimiento.', error);
    return defaultRequirementDraft.type;
  }
}

async function reevaluateProjectQuality(
  projectId: string,
  scope: projectRepo.RequirementSetQualityScopeRecord,
  warnings: string[],
) {
  try {
    const analysis = await analyzeProjectRequirementSetQuality({ projectId, ...scope });
    await projectRepo.upsertProjectRequirementSetQualityAnalysis(projectId, scope, {
      status: QualityAnalysisStatus.READY,
      overallScore: analysis.overallScore,
      isPassing: analysis.isPassing,
      summary: analysis.summary,
      attributes: analysis.attributes.map((attribute, index) => ({
        attribute: attribute.attribute,
        score: attribute.score,
        passed: attribute.passed,
        message: ensureScoreMessageExplainsGap(attribute),
        sortOrder: index + 1,
      })),
    });
  } catch (error) {
    console.error('No se pudo reevaluar la calidad del conjunto.', error);
    warnings.push('No se pudo completar el análisis global del conjunto de requerimientos en este momento.');
    await projectRepo.upsertProjectRequirementSetQualityAnalysis(projectId, scope, {
      status: QualityAnalysisStatus.FAILED,
      overallScore: null,
      isPassing: null,
      summary: 'No fue posible evaluar el conjunto de requerimientos.',
      attributes: [],
    });
  }
}

function assessRequirementEvaluability(input: { description: string; title?: string | null }) {
  const rawText = [input.title ?? '', input.description].join(' ').trim();
  const normalized = rawText
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const description = input.description.trim();
  const words = normalized.match(/[a-z0-9áéíóúñ]+/gi) ?? [];
  const alphaChars = normalized.replace(/[^a-z]/g, '');
  const uniqueLetters = new Set(alphaChars.split('')).size;
  const alphaRatio = normalized.length > 0 ? alphaChars.length / normalized.length : 0;
  const repeatedSingleChar = /(.)\1{7,}/.test(normalized.replace(/\s+/g, ''));
  const repeatedWordCount = words.reduce<Record<string, number>>((counts, word) => {
    counts[word] = (counts[word] ?? 0) + 1;
    return counts;
  }, {});
  const maxWordRepetition = words.length > 0 ? Math.max(...Object.values(repeatedWordCount)) / words.length : 0;
  const placeholderPatterns = [
    /\b(asdf|qwerty|lorem ipsum|test|testing|prueba|demo|dummy|placeholder)\b/,
    /\b(hola|nada|cualquier cosa|sin sentido|basura|xxxx|aaaa)\b/,
  ];

  if (description.length < 12 || words.length < 3) {
    return {
      evaluable: false,
      summary: 'No se evaluo la calidad porque la descripcion no expresa una necesidad verificable.',
    };
  }

  if (
    repeatedSingleChar ||
    uniqueLetters < 5 ||
    alphaRatio < 0.45 ||
    maxWordRepetition >= 0.7 ||
    placeholderPatterns.some((pattern) => pattern.test(normalized))
  ) {
    return {
      evaluable: false,
      summary:
        'No se evaluo la calidad porque el texto parece ser una prueba, marcador de posicion o contenido sin sentido.',
    };
  }

  return { evaluable: true, summary: null };
}

async function reevaluateSingleBusinessRequirementQuality(
  projectId: string,
  businessRequirementId: string,
  warnings: string[],
) {
  try {
    const context = await projectRepo.findBusinessRequirementQualityContextById(projectId, businessRequirementId);
    const evaluability = assessRequirementEvaluability({
      title: context?.requirement.title,
      description: context?.requirement.description ?? '',
    });

    if (!evaluability.evaluable) {
      await projectRepo.upsertBusinessRequirementQualityAnalysis(businessRequirementId, {
        status: QualityAnalysisStatus.NOT_EVALUABLE,
        overallScore: null,
        isPassing: null,
        summary: evaluability.summary,
        attributes: [],
      });
      return;
    }

    const analysis = await analyzeBusinessRequirementQuality({
      projectId,
      businessRequirementId,
    });

    await projectRepo.upsertBusinessRequirementQualityAnalysis(businessRequirementId, {
      status: QualityAnalysisStatus.READY,
      overallScore: analysis.overallScore,
      isPassing: analysis.isPassing,
      summary: analysis.summary,
      attributes: analysis.attributes.map((attribute, index) => ({
        attribute: attribute.attribute,
        score: attribute.score,
        passed: attribute.passed,
        message: attribute.message,
        sortOrder: index + 1,
      })),
    });
  } catch (error) {
    console.error('No se pudo evaluar la calidad del requerimiento de negocio.', error);
    warnings.push('No se pudo completar el análisis de calidad del requerimiento de negocio.');
    await projectRepo.upsertBusinessRequirementQualityAnalysis(businessRequirementId, {
      status: QualityAnalysisStatus.FAILED,
      overallScore: null,
      isPassing: null,
      summary: 'No fue posible ejecutar el análisis de calidad.',
      attributes: [],
    });
  }
}

async function reevaluateSingleRequirementQuality(projectId: string, requirementId: string, warnings: string[]) {
  try {
    const context = await projectRepo.findRequirementQualityContextById(projectId, requirementId);
    const evaluability = assessRequirementEvaluability({
      title: context?.title,
      description: context?.description ?? '',
    });

    if (!evaluability.evaluable) {
      await projectRepo.upsertRequirementQualityAnalysis(requirementId, {
        status: QualityAnalysisStatus.NOT_EVALUABLE,
        overallScore: null,
        isPassing: null,
        summary: evaluability.summary,
        attributes: [],
      });
      return;
    }

    const analysis = await analyzeRequirementQuality({
      projectId,
      requirementId,
    });

    await projectRepo.upsertRequirementQualityAnalysis(requirementId, {
      status: QualityAnalysisStatus.READY,
      overallScore: analysis.overallScore,
      isPassing: analysis.isPassing,
      summary: analysis.summary,
      attributes: analysis.attributes.map((attribute, index) => ({
        attribute: attribute.attribute,
        score: attribute.score,
        passed: attribute.passed,
        message: ensureScoreMessageExplainsGap(attribute),
        reason: attribute.reason,
        recommendation: attribute.recommendation,
        sortOrder: index + 1,
      })),
    });
  } catch (error) {
    console.error('No se pudo evaluar la calidad del requerimiento.', error);
    warnings.push('No se pudo completar el análisis de calidad del requerimiento.');
    await projectRepo.upsertRequirementQualityAnalysis(requirementId, {
      status: QualityAnalysisStatus.FAILED,
      overallScore: null,
      isPassing: null,
      summary: 'No fue posible ejecutar el análisis de calidad.',
      attributes: [],
    });
  }
}

export async function getProjectModulesWorkspace(userId: string, input: GetProjectModulesWorkspaceInput) {
  await findOwnedProject(userId, input.projectId);
  return projectRepo.findModulesWorkspaceByProjectId(input.projectId);
}

export async function createProjectRequirement(
  userId: string,
  input: CreateProjectRequirementInput,
  options: { analyzeQuality?: boolean; recordHistory?: boolean; generateTitle?: boolean } = {},
) {
  const module = await assertOwnedModule(userId, input.projectId, input.moduleId);
  if (!module.parentId) {
    throw new Error('Los requerimientos normales deben crearse dentro de un submódulo.');
  }

  const resolvedType = await resolveRequirementTypeLabel({
    explicitType: input.input.type,
    description: input.input.description,
    level: input.input.level,
    moduleName: module.name,
    moduleDescription: module.description,
    justification: input.input.justification,
  });
  const normalized = normalizeRequirementInput(input.input, resolvedType);
  const title =
    options.generateTitle === true
      ? await ensureRequirementShortTitle({
          currentTitle: normalized.title,
          kind: 'requirement',
          description: normalized.description,
          type: normalized.type,
          level: normalized.level,
          moduleName: module.name,
          justification: normalized.justification,
        })
      : normalized.title;

  await assertValidRequirementDerivation({
    userId,
    projectId: input.projectId,
    requirementId: null,
    derivedFromBusinessRequirementId: normalized.derivedFromBusinessRequirementId,
    derivedFromRequirementId: normalized.derivedFromRequirementId,
  });

  const existingCodes = await projectRepo.findRequirementCodes(input.projectId);
  const code = getNextRequirementCodeForType(
    resolvedType,
    existingCodes.flatMap(({ code: existingCode }) => (existingCode ? [existingCode] : [])),
  );

  const created = await projectRepo.createProjectRequirement(input.projectId, code, {
    moduleId: input.moduleId,
    ...normalized,
    title,
  });
  if (options.analyzeQuality === true) {
    const warnings: string[] = [];
    await reevaluateSingleRequirementQuality(input.projectId, created.id, warnings);
  }

  const requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, created.id);

  if (!requirement) {
    throw new Error('No se pudo cargar el requerimiento creado.');
  }

  if (options.recordHistory !== false) {
    await recordRequirementHistoryEvent({
      projectId: input.projectId,
      requirementId: requirement.id,
      userId,
      operationType: 'requirement.create',
      title: 'Requerimiento creado',
      summary: `Se creo el requerimiento ${requirement.code}.`,
      before: null,
      after: await snapshotRequirementForHistory(input.projectId, requirement),
    });
  }

  await touchProjectUpdatedAt(input.projectId);

  return requirement;
}

export async function updateProjectRequirement(
  userId: string,
  input: UpdateProjectRequirementInput,
  options: { recordHistory?: boolean } = {},
) {
  await assertOwnedRequirement(userId, input.projectId, input.requirementId);
  if (input.moduleId) {
    const module = await assertOwnedModule(userId, input.projectId, input.moduleId);
    if (!module.parentId) {
      throw new Error('Los requerimientos normales deben moverse dentro de un submódulo.');
    }
  }

  const targetModule = input.moduleId
    ? await projectRepo.findProjectModuleById(input.projectId, input.moduleId)
    : await projectRepo
        .findRequirementById(input.projectId, input.requirementId)
        .then((requirement) =>
          requirement?.moduleId ? projectRepo.findProjectModuleById(input.projectId, requirement.moduleId) : null,
        );
  const resolvedType = await resolveRequirementTypeLabel({
    explicitType: input.input.type,
    description: input.input.description,
    level: input.input.level,
    moduleName: targetModule?.name ?? null,
    moduleDescription: targetModule?.description ?? null,
    justification: input.input.justification,
  });
  const normalized = normalizeRequirementInput(input.input, resolvedType);

  await assertValidRequirementDerivation({
    userId,
    projectId: input.projectId,
    requirementId: input.requirementId,
    derivedFromBusinessRequirementId: normalized.derivedFromBusinessRequirementId,
    derivedFromRequirementId: normalized.derivedFromRequirementId,
  });

  const beforeRequirement =
    options.recordHistory === false
      ? null
      : await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);

  await projectRepo.updateProjectRequirement(
    input.projectId,
    input.requirementId,
    {
      ...normalized,
      ...(input.moduleId ? { moduleId: input.moduleId } : {}),
    },
    input.baseVersion,
  );

  const requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);

  if (!requirement) {
    throw new Error('No se pudo cargar el requerimiento actualizado.');
  }

  if (beforeRequirement && options.recordHistory !== false) {
    await recordRequirementHistoryEvent({
      projectId: input.projectId,
      requirementId: input.requirementId,
      userId,
      operationType: 'requirement.update',
      title: 'Requerimiento actualizado',
      before: await snapshotRequirementForHistory(input.projectId, beforeRequirement),
      after: await snapshotRequirementForHistory(input.projectId, requirement),
      comparableFields: requirementHistoryComparableFields,
    });
  }

  await touchProjectUpdatedAt(input.projectId);

  return requirement;
}

export async function getRequirementHistory(userId: string, input: GetRequirementHistoryInput) {
  await assertOwnedRequirement(userId, input.projectId, input.requirementId);

  const [manualEvents, assistantEvents] = await Promise.all([
    projectRepo.findRequirementManualHistoryEvents(input.projectId, input.requirementId),
    projectRepo.findRequirementAssistantHistoryEvents(input.projectId, input.requirementId),
  ]);

  return [...manualEvents.map(mapManualHistoryRecord), ...assistantEvents.map(mapAssistantHistoryRecord)].sort(
    (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );
}

export async function deleteProjectRequirement(userId: string, input: DeleteProjectRequirementInput) {
  const requirement = await assertOwnedRequirement(userId, input.projectId, input.requirementId);
  const before = await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);
  await projectRepo.deleteProjectRequirement(input.projectId, input.requirementId);
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'requirement',
    entityId: input.requirementId,
    operationType: 'requirement.delete',
    before: before ? await snapshotRequirementForHistory(input.projectId, before) : requirement,
    after: null,
  });

  return {
    deletedRequirementId: input.requirementId,
    moduleId: requirement.moduleId,
    parentRequirementId: requirement.derivedFromRequirementId,
  };
}

async function loadRequirementRelationMutationResult(
  projectId: string,
  sourceRequirementId: string,
  targetRequirementId: string,
) {
  const [sourceRequirement, targetRequirement] = await Promise.all([
    projectRepo.findWorkspaceRequirementById(projectId, sourceRequirementId),
    projectRepo.findWorkspaceRequirementById(projectId, targetRequirementId),
  ]);

  if (!sourceRequirement || !targetRequirement) {
    throw new Error('No se pudieron cargar los requerimientos relacionados.');
  }

  return {
    sourceRequirement,
    targetRequirement,
  };
}

export async function createRequirementRelation(userId: string, input: CreateRequirementRelationInput) {
  if (input.sourceRequirementId === input.targetRequirementId) {
    throw new Error('Un requerimiento no puede relacionarse consigo mismo.');
  }

  await Promise.all([
    assertOwnedRequirement(userId, input.projectId, input.sourceRequirementId),
    assertOwnedRequirement(userId, input.projectId, input.targetRequirementId),
  ]);

  const duplicate = await projectRepo.findRequirementRelationDuplicate(input.projectId, {
    sourceRequirementId: input.sourceRequirementId,
    targetRequirementId: input.targetRequirementId,
    type: input.type,
    includeReverse: isSymmetricRequirementRelationType(input.type),
  });

  if (duplicate) {
    throw new Error('La relacion indicada ya existe entre estos requerimientos.');
  }

  const created = await projectRepo.createRequirementRelation(input.projectId, {
    sourceRequirementId: input.sourceRequirementId,
    targetRequirementId: input.targetRequirementId,
    type: input.type,
  });
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'requirementRelation',
    entityId: created.id,
    operationType: 'requirementRelation.create',
    before: null,
    after: {
      id: created.id,
      sourceRequirementId: input.sourceRequirementId,
      targetRequirementId: input.targetRequirementId,
      type: input.type,
    },
  });

  return loadRequirementRelationMutationResult(input.projectId, input.sourceRequirementId, input.targetRequirementId);
}

export async function deleteRequirementRelation(userId: string, input: DeleteRequirementRelationInput) {
  await findOwnedProject(userId, input.projectId);
  const relation = await projectRepo.findRequirementRelationById(input.projectId, input.relationId);

  if (!relation) {
    throw new Error('La relacion no existe en este proyecto.');
  }

  await projectRepo.deleteRequirementRelation(input.projectId, input.relationId);
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'requirementRelation',
    entityId: input.relationId,
    operationType: 'requirementRelation.delete',
    before: relation,
    after: null,
  });

  return loadRequirementRelationMutationResult(
    input.projectId,
    relation.sourceRequirementId,
    relation.targetRequirementId,
  );
}

export async function dismissRequirementAiSuggestion(userId: string, input: DismissRequirementAiSuggestionInput) {
  await assertOwnedRequirement(userId, input.projectId, input.requirementId);
  const result = await projectRepo.dismissRequirementAiSuggestion(
    input.projectId,
    input.requirementId,
    input.suggestionId,
  );

  if (result.count === 0) {
    throw new Error('La sugerencia no existe o ya fue descartada.');
  }

  const requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);

  if (!requirement) {
    throw new Error('No se pudo cargar el requerimiento actualizado.');
  }

  await touchProjectUpdatedAt(input.projectId);
  return requirement;
}

export async function createRequirementAcceptanceCriterion(
  userId: string,
  input: CreateRequirementAcceptanceCriterionInput,
  options: { recordHistory?: boolean } = {},
) {
  await assertOwnedRequirement(userId, input.projectId, input.requirementId);
  const beforeRequirement =
    options.recordHistory === false
      ? null
      : await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);
  const created = await projectRepo.createRequirementAcceptanceCriterion(input.requirementId);

  const requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);

  if (!requirement) {
    throw new Error('No se pudo cargar el criterio agregado.');
  }

  if (options.recordHistory !== false) {
    const criterion = requirement.acceptanceCriteria.find((item) => item.id === created.id);
    if (criterion) {
      await recordRequirementHistoryEvent({
        projectId: input.projectId,
        requirementId: input.requirementId,
        userId,
        operationType: 'acceptanceCriterion.create',
        title: 'Criterio de aceptacion creado',
        summary: `Se agrego el criterio ${criterion.code}.`,
        before: beforeRequirement ? await snapshotRequirementForHistory(input.projectId, beforeRequirement) : null,
        after: await snapshotRequirementForHistory(input.projectId, requirement),
        diffBefore: null,
        diffAfter: snapshotAcceptanceCriterionForHistory(criterion),
        comparableFields: acceptanceCriterionHistoryComparableFields,
      });
    }
  }

  await touchProjectUpdatedAt(input.projectId);

  return requirement;
}

export async function updateRequirementAcceptanceCriterion(
  userId: string,
  input: UpdateRequirementAcceptanceCriterionInput,
  options: { recordHistory?: boolean } = {},
) {
  const criterion = await assertOwnedAcceptanceCriterion(userId, input.projectId, input.criterionId);

  if (criterion.requirementId !== input.requirementId) {
    throw new Error('El criterio no pertenece al requerimiento indicado.');
  }

  const beforeRequirement =
    options.recordHistory === false
      ? null
      : await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);
  const beforeCriterion = beforeRequirement?.acceptanceCriteria.find((item) => item.id === input.criterionId) ?? null;

  await projectRepo.updateRequirementAcceptanceCriterion(input.criterionId, input.text.trim());

  const requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);

  if (!requirement) {
    throw new Error('No se pudo cargar el criterio actualizado.');
  }

  if (beforeCriterion && options.recordHistory !== false) {
    const afterCriterion = requirement.acceptanceCriteria.find((item) => item.id === input.criterionId);
    if (afterCriterion) {
      await recordRequirementHistoryEvent({
        projectId: input.projectId,
        requirementId: input.requirementId,
        userId,
        operationType: 'acceptanceCriterion.update',
        title: 'Criterio de aceptacion actualizado',
        before: beforeRequirement ? await snapshotRequirementForHistory(input.projectId, beforeRequirement) : null,
        after: await snapshotRequirementForHistory(input.projectId, requirement),
        diffBefore: snapshotAcceptanceCriterionForHistory(beforeCriterion),
        diffAfter: snapshotAcceptanceCriterionForHistory(afterCriterion),
        comparableFields: acceptanceCriterionHistoryComparableFields,
      });
    }
  }

  await touchProjectUpdatedAt(input.projectId);

  return requirement;
}

export async function deleteRequirementAcceptanceCriterion(
  userId: string,
  input: DeleteRequirementAcceptanceCriterionInput,
  options: { recordHistory?: boolean } = {},
) {
  const criterion = await assertOwnedAcceptanceCriterion(userId, input.projectId, input.criterionId);

  if (criterion.requirementId !== input.requirementId) {
    throw new Error('El criterio no pertenece al requerimiento indicado.');
  }

  const beforeRequirement =
    options.recordHistory === false
      ? null
      : await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);
  const beforeCriterion = beforeRequirement?.acceptanceCriteria.find((item) => item.id === input.criterionId) ?? null;
  const result = await projectRepo.deleteRequirementAcceptanceCriterion(
    input.projectId,
    input.requirementId,
    input.criterionId,
  );

  if (result.count === 0) {
    throw new Error('No se pudo eliminar el criterio de aceptaciÃ³n.');
  }

  const requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);

  if (!requirement) {
    throw new Error('No se pudo cargar el requerimiento actualizado.');
  }

  if (beforeCriterion && options.recordHistory !== false) {
    await recordRequirementHistoryEvent({
      projectId: input.projectId,
      requirementId: input.requirementId,
      userId,
      operationType: 'acceptanceCriterion.delete',
      title: 'Criterio de aceptacion eliminado',
      summary: `Se elimino el criterio ${beforeCriterion.code}.`,
      before: beforeRequirement ? await snapshotRequirementForHistory(input.projectId, beforeRequirement) : null,
      after: await snapshotRequirementForHistory(input.projectId, requirement),
      diffBefore: snapshotAcceptanceCriterionForHistory(beforeCriterion),
      diffAfter: null,
      comparableFields: acceptanceCriterionHistoryComparableFields,
    });
  }

  await touchProjectUpdatedAt(input.projectId);

  return requirement;
}

export async function reevaluateRequirementQuality(userId: string, input: ReevaluateRequirementQualityInput) {
  await assertOwnedRequirement(userId, input.projectId, input.requirementId);
  const warnings: string[] = [];
  await reevaluateSingleRequirementQuality(input.projectId, input.requirementId, warnings);

  const requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);

  if (!requirement) {
    throw new Error('No se pudo cargar el requerimiento reanalizado.');
  }

  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'businessRequirement',
    entityId: businessRequirement.id,
    operationType: 'businessRequirement.create',
    before: null,
    after: businessRequirement,
  });

  return {
    requirement,
    warnings,
  };
}

export async function suggestRequirementCorrection(userId: string, input: ReevaluateRequirementQualityInput) {
  await assertOwnedRequirement(userId, input.projectId, input.requirementId);
  return suggestRequirementCorrectionWithAi(input);
}

async function createRequirementStructureAiSuggestions(input: { projectId: string; requirementId: string }) {
  const result = await suggestRequirementStructure(input);
  const workspace = await projectRepo.findModulesWorkspaceByProjectId(input.projectId);
  const requirement = workspace.requirements.find((item) => item.id === input.requirementId);

  if (!requirement) {
    throw new Error('No se pudo cargar el requerimiento para sugerir relaciones o agrupaciones.');
  }

  const requirementsById = new Map(workspace.requirements.map((item) => [item.id, item]));
  const suggestions: projectRepo.PersistRequirementAiSuggestionInput[] = [];

  for (const relationSuggestion of result.relationSuggestions.slice(0, 3)) {
    const relatedRequirement = requirementsById.get(relationSuggestion.targetRequirementId);

    if (!relatedRequirement || relatedRequirement.id === input.requirementId) {
      continue;
    }

    const sourceRequirementId =
      relationSuggestion.direction === 'outgoing' ? input.requirementId : relatedRequirement.id;
    const targetRequirementId =
      relationSuggestion.direction === 'outgoing' ? relatedRequirement.id : input.requirementId;

    if (
      requirementRelationAlreadyExists(requirement, {
        sourceRequirementId,
        targetRequirementId,
        type: relationSuggestion.relationType,
      })
    ) {
      continue;
    }

    suggestions.push({
      kind: 'RELATION',
      title: normalizeSuggestionText(relationSuggestion.title, 'Relación sugerida', 160),
      message: normalizeSuggestionText(
        relationSuggestion.message,
        `Revisar una posible relación con ${relatedRequirement.code}.`,
        700,
      ),
      fingerprint: `relation:${sourceRequirementId}:${targetRequirementId}:${relationSuggestion.relationType}`,
      details: {
        direction: relationSuggestion.direction,
        relationType: relationSuggestion.relationType,
        sourceRequirementId,
        targetRequirementId,
        relatedRequirementId: relatedRequirement.id,
        relatedRequirementCode: relatedRequirement.code,
        relatedRequirementTitle: relatedRequirement.title,
        rationale: relationSuggestion.rationale,
      } as Prisma.InputJsonObject,
    });
  }

  for (const groupingSuggestion of result.groupingSuggestions.slice(0, 2)) {
    suggestions.push({
      kind: 'GROUPING',
      title: normalizeSuggestionText(groupingSuggestion.title, 'Agrupación sugerida', 160),
      message: normalizeSuggestionText(groupingSuggestion.message, 'Revisar una posible agrupación temática.', 700),
      fingerprint: [
        'grouping',
        normalizeSuggestionFingerprintPart(groupingSuggestion.suggestedModuleName),
        normalizeSuggestionFingerprintPart(groupingSuggestion.suggestedSubmoduleName),
        normalizeSuggestionFingerprintPart(groupingSuggestion.message),
      ].join(':'),
      details: {
        suggestedModuleName: groupingSuggestion.suggestedModuleName,
        suggestedSubmoduleName: groupingSuggestion.suggestedSubmoduleName,
        rationale: groupingSuggestion.rationale,
      } as Prisma.InputJsonObject,
    });
  }

  if (suggestions.length === 0) {
    return projectRepo.findPendingRequirementAiSuggestions(input.projectId, input.requirementId);
  }

  const pendingSuggestions = await projectRepo.createRequirementAiSuggestions(
    input.projectId,
    input.requirementId,
    suggestions,
  );
  await touchProjectUpdatedAt(input.projectId);
  return pendingSuggestions;
}

function normalizeCorrectionAcceptanceCriteriaChanges(
  current: NonNullable<Awaited<ReturnType<typeof projectRepo.findWorkspaceRequirementById>>>,
  changes: ApplyRequirementCorrectionInput['acceptanceCriteriaChanges'],
) {
  const criterionIds = new Set(current.acceptanceCriteria.map((criterion) => criterion.id));
  const criteriaByIdentifier = new Map<string, (typeof current.acceptanceCriteria)[number]>();

  for (const criterion of current.acceptanceCriteria) {
    criteriaByIdentifier.set(criterion.id, criterion);
    criteriaByIdentifier.set(criterion.id.toLowerCase(), criterion);
    criteriaByIdentifier.set(criterion.code, criterion);
    criteriaByIdentifier.set(criterion.code.toLowerCase(), criterion);
  }

  return changes.map((change) => {
    if (change.action === 'create') {
      if (change.criterionId) {
        throw new Error('Los criterios nuevos no deben incluir un ID existente.');
      }

      if (!change.text?.trim()) {
        throw new Error('El criterio de aceptación nuevo requiere texto.');
      }

      return change;
    }

    const criterion = change.criterionId
      ? (criteriaByIdentifier.get(change.criterionId) ?? criteriaByIdentifier.get(change.criterionId.toLowerCase()))
      : null;

    if (!criterion || !criterionIds.has(criterion.id)) {
      throw new Error('Uno de los cambios de criterio apunta a un criterio inexistente.');
    }

    if (change.action === 'update' && !change.text?.trim()) {
      throw new Error('La edición de un criterio de aceptación requiere texto.');
    }
    return {
      ...change,
      criterionId: criterion.id,
    };
  });
}

export async function applyRequirementCorrection(userId: string, input: ApplyRequirementCorrectionInput) {
  await assertOwnedRequirement(userId, input.projectId, input.requirementId);
  const current = await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);

  if (!current) {
    throw new Error('No se pudo cargar el requerimiento para aplicar la corrección.');
  }

  const acceptanceCriteriaChanges = normalizeCorrectionAcceptanceCriteriaChanges(
    current,
    input.acceptanceCriteriaChanges,
  );

  await updateProjectRequirement(userId, {
    projectId: input.projectId,
    requirementId: input.requirementId,
    baseVersion: input.baseVersion,
    input: {
      title: input.title,
      description: input.description,
      type: current.type as never,
      level: current.level as never,
      priority: current.priority as never,
      risk: current.risk as never,
      difficulty: current.difficulty as never,
      status: current.state as never,
      derivedFromBusinessRequirementId: current.derivedFromBusinessRequirementId,
      derivedFromRequirementId: current.parentRequirementId,
      justification: input.justification,
    },
  });

  for (const change of acceptanceCriteriaChanges) {
    if (change.action === 'create') {
      await projectRepo.createRequirementAcceptanceCriterionWithText(input.requirementId, change.text!.trim());
    }

    if (change.action === 'update') {
      await projectRepo.updateRequirementAcceptanceCriterion(change.criterionId!, change.text!.trim());
    }

    if (change.action === 'delete') {
      const result = await projectRepo.deleteRequirementAcceptanceCriterion(
        input.projectId,
        input.requirementId,
        change.criterionId!,
      );
      if (result.count === 0) {
        throw new Error('No se pudo eliminar uno de los criterios de aceptación.');
      }
    }
  }

  const requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, input.requirementId);

  if (!requirement) {
    throw new Error('No se pudo cargar el requerimiento corregido.');
  }

  await touchProjectUpdatedAt(input.projectId);

  return {
    requirement,
    warnings: [],
  };
}

export async function createProjectModule(userId: string, input: CreateProjectModuleInput) {
  await findOwnedProject(userId, input.projectId);

  const parentId = input.parentId ?? null;
  if (parentId) {
    const parentModule = await assertOwnedModule(userId, input.projectId, parentId);
    if (parentModule.parentId) {
      throw new Error('Solo se permite un nivel de submódulo en esta fase.');
    }
  }

  const record = await projectRepo.createProjectModule(
    input.projectId,
    input.name.trim(),
    normalizeOptionalText(input.description),
    parentId,
  );
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'module',
    entityId: record.id,
    operationType: 'module.create',
    before: null,
    after: record,
  });
  return record;
}

export async function updateProjectModule(userId: string, input: UpdateProjectModuleInput) {
  const current = await assertOwnedModule(userId, input.projectId, input.moduleId);
  const movesModule = Object.prototype.hasOwnProperty.call(input, 'parentId');

  if (movesModule) {
    const parentId = input.parentId ?? null;

    if (parentId === input.moduleId) {
      throw new Error('Un módulo no puede moverse debajo de sí mismo.');
    }

    if (parentId) {
      const parent = await assertOwnedModule(userId, input.projectId, parentId);
      if (parent.parentId) {
        throw new Error('Solo se permite un nivel de submódulo en esta fase.');
      }
    }

    const workspace = await projectRepo.findModulesWorkspaceByProjectId(input.projectId);
    const module = workspace.modules.find((item) => item.id === input.moduleId);

    if (parentId && (module?.childIds.length ?? 0) > 0) {
      throw new Error('No se puede mover un módulo con submódulos debajo de otro módulo.');
    }

    if (!parentId && current.parentId && (module?.requirementCount ?? 0) > 0) {
      throw new Error('No se puede convertir en módulo raíz un submódulo que contiene requerimientos.');
    }
  }

  const record = await projectRepo.updateProjectModule(
    input.projectId,
    input.moduleId,
    input.name.trim(),
    normalizeOptionalText(input.description),
    movesModule ? (input.parentId ?? null) : undefined,
  );
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'module',
    entityId: input.moduleId,
    operationType: 'module.update',
    before: current,
    after: record,
  });
  return record;
}

export async function deleteProjectModule(userId: string, input: DeleteProjectModuleInput) {
  const before = await assertOwnedModule(userId, input.projectId, input.moduleId);
  const result = await projectRepo.deleteProjectModuleBranch(input.projectId, input.moduleId);
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'module',
    entityId: input.moduleId,
    operationType: 'module.delete',
    before,
    after: null,
    metadata: result,
  });
  return result;
}

export async function getBusinessRequirementCatalogs(userId: string, projectId: string) {
  await findOwnedProject(userId, projectId);
  return projectRepo.findBusinessRequirementCatalogs(projectId);
}

export async function getProjectBusinessRequirementsWorkspace(
  userId: string,
  input: GetProjectBusinessRequirementsWorkspaceInput,
) {
  await findOwnedProject(userId, input.projectId);
  return projectRepo.findBusinessRequirementsWorkspaceByProjectId(input.projectId);
}

export async function createBusinessRequirement(
  userId: string,
  input: CreateBusinessRequirementInput,
  options: { generateTitle?: boolean; suggestCategory?: boolean } = {},
) {
  await findOwnedProject(userId, input.projectId);
  const normalized = normalizeBusinessRequirementInput(input.input);
  const warnings: string[] = [];
  const title =
    options.generateTitle === true
      ? await ensureRequirementShortTitle({
          currentTitle: normalized.title,
          kind: 'businessRequirement',
          description: normalized.description,
        })
      : normalized.title;

  await Promise.all([
    assertValidSourceType(normalized.sourceTypeId),
    assertValidIncludedScopeAreas(input.projectId, normalized.scopeAreaIds),
  ]);

  const existingCodes = await projectRepo.findBusinessRequirementCodes(input.projectId);
  const code = getNextBusinessRequirementCode(existingCodes.map(({ code: existingCode }) => existingCode));
  const categoryId =
    normalized.categoryId || options.suggestCategory === true
      ? await resolveBusinessRequirementCategory(input.projectId, normalized, warnings)
      : null;

  const created = await projectRepo.createBusinessRequirement(
    input.projectId,
    code,
    {
      ...normalized,
      title,
      state: RequirementState.PROPOSED,
    },
    categoryId,
  );

  const workspace = await projectRepo.findBusinessRequirementsWorkspaceByProjectId(input.projectId);
  const businessRequirement = workspace.businessRequirements.find((item) => item.id === created.id);

  if (!businessRequirement) {
    throw new Error('No se pudo cargar el requerimiento de negocio creado.');
  }

  await touchProjectUpdatedAt(input.projectId);

  return {
    businessRequirement,
    requirementSetQualityAnalysis: workspace.requirementSetQualityAnalysis,
    warnings,
  };
}

export async function updateBusinessRequirement(userId: string, input: UpdateBusinessRequirementInput) {
  const before = await assertOwnedBusinessRequirement(userId, input.projectId, input.businessRequirementId);
  const normalized = normalizeBusinessRequirementInput(input.input);
  const warnings: string[] = [];

  await Promise.all([
    assertValidSourceType(normalized.sourceTypeId),
    assertValidIncludedScopeAreas(input.projectId, normalized.scopeAreaIds),
  ]);

  const categoryId = await resolveBusinessRequirementCategory(input.projectId, normalized, warnings);

  await projectRepo.updateBusinessRequirement(
    input.projectId,
    input.businessRequirementId,
    normalized,
    categoryId,
    input.baseVersion,
  );

  const workspace = await projectRepo.findBusinessRequirementsWorkspaceByProjectId(input.projectId);
  const businessRequirement = workspace.businessRequirements.find((item) => item.id === input.businessRequirementId);

  if (!businessRequirement) {
    throw new Error('No se pudo cargar el requerimiento de negocio actualizado.');
  }

  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'businessRequirement',
    entityId: businessRequirement.id,
    operationType: 'businessRequirement.update',
    before,
    after: businessRequirement,
  });

  return {
    businessRequirement,
    requirementSetQualityAnalysis: workspace.requirementSetQualityAnalysis,
    warnings,
  };
}

export async function deleteBusinessRequirement(userId: string, input: DeleteBusinessRequirementInput) {
  const before = await assertOwnedBusinessRequirement(userId, input.projectId, input.businessRequirementId);
  const warnings: string[] = [];
  const deleted = await projectRepo.deleteBusinessRequirement(input.projectId, input.businessRequirementId);
  const workspace = await projectRepo.findBusinessRequirementsWorkspaceByProjectId(input.projectId);
  await touchProjectUpdatedAt(input.projectId);
  await recordProjectAuditEvent({
    projectId: input.projectId,
    userId,
    entityType: 'businessRequirement',
    entityId: input.businessRequirementId,
    operationType: 'businessRequirement.delete',
    before,
    after: null,
    metadata: deleted,
  });

  return {
    deleted,
    requirementSetQualityAnalysis: workspace.requirementSetQualityAnalysis,
    warnings,
  };
}

export async function reevaluateBusinessRequirementQuality(
  userId: string,
  input: ReevaluateBusinessRequirementQualityInput,
) {
  await assertOwnedBusinessRequirement(userId, input.projectId, input.businessRequirementId);
  const warnings: string[] = [];
  await reevaluateSingleBusinessRequirementQuality(input.projectId, input.businessRequirementId, warnings);

  const workspace = await projectRepo.findBusinessRequirementsWorkspaceByProjectId(input.projectId);
  const businessRequirement = workspace.businessRequirements.find((item) => item.id === input.businessRequirementId);
  if (!businessRequirement) {
    throw new Error('No se pudo cargar el requerimiento de negocio reanalizado.');
  }

  await touchProjectUpdatedAt(input.projectId);

  return {
    businessRequirement,
    warnings,
  };
}

export async function streamRequirementPostCreate(
  userId: string,
  input: RequirementPostCreateStreamInput,
  emit: RequirementPostCreateStreamEmit,
  options: { signal?: AbortSignal } = {},
) {
  if (input.target === 'requirement') {
    const requirementId = input.requirementId;
    if (!requirementId) {
      throw new Error('ID de requerimiento requerido.');
    }

    const ownedRequirement = await assertOwnedRequirement(userId, input.projectId, requirementId);
    let requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, requirementId);

    if (!requirement) {
      throw new Error('No se pudo cargar el requerimiento.');
    }

    if (input.generateTitle && isUntitledWorkspaceTitle(requirement.title)) {
      throwIfAborted(options.signal);
      await emit('title-start', { target: input.target, id: requirementId });
      const module = ownedRequirement.moduleId
        ? await projectRepo.findProjectModuleById(input.projectId, ownedRequirement.moduleId)
        : null;
      const title = await streamRequirementShortTitle(
        {
          kind: 'requirement',
          description: requirement.description,
          type: requirement.type,
          level: requirement.level,
          moduleName: module?.name ?? null,
          justification: requirement.justification,
        },
        (chunk) =>
          emit('title-delta', {
            target: input.target,
            id: requirementId,
            delta: chunk.delta,
            title: chunk.title,
          }),
        { signal: options.signal },
      );

      if (title) {
        await projectRepo.updateProjectRequirementTitle(input.projectId, requirementId, title);
        await touchProjectUpdatedAt(input.projectId);
        requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, requirementId);

        if (!requirement) {
          throw new Error('No se pudo cargar el requerimiento actualizado.');
        }
      }

      await emit('title-done', {
        target: input.target,
        id: requirementId,
        title,
        requirement,
      });
    }

    if (input.analyzeQuality !== false) {
      throwIfAborted(options.signal);
      await emit('quality-start', { target: input.target, id: requirementId });
      const warnings: string[] = [];
      await reevaluateSingleRequirementQuality(input.projectId, requirementId, warnings);
      requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, requirementId);

      if (!requirement) {
        throw new Error('No se pudo cargar el requerimiento reanalizado.');
      }

      await touchProjectUpdatedAt(input.projectId);
      await emit('quality-done', {
        target: input.target,
        id: requirementId,
        requirement,
        warnings,
      });
    }

    if (input.suggestStructure === true) {
      throwIfAborted(options.signal);
      await emit('suggestions-start', { target: input.target, id: requirementId });

      try {
        await createRequirementStructureAiSuggestions({
          projectId: input.projectId,
          requirementId,
        });
        requirement = await projectRepo.findWorkspaceRequirementById(input.projectId, requirementId);

        if (!requirement) {
          throw new Error('No se pudo cargar el requerimiento con sugerencias.');
        }

        await emit('suggestions-done', {
          target: input.target,
          id: requirementId,
          requirement,
        });
      } catch (error) {
        console.error('No se pudieron sugerir relaciones o agrupaciones del requerimiento.', error);
        await emit('suggestions-failed', {
          target: input.target,
          id: requirementId,
          message: 'No se pudieron generar sugerencias de relaciones o agrupaciones.',
        });
      }
    }

    await emit('done', { target: input.target, id: requirementId });
    return;
  }

  const businessRequirementId = input.businessRequirementId;
  if (!businessRequirementId) {
    throw new Error('ID de requerimiento de negocio requerido.');
  }

  const ownedBusinessRequirement = await assertOwnedBusinessRequirement(userId, input.projectId, businessRequirementId);
  let businessRequirement = await findBusinessRequirementWorkspaceRecord(input.projectId, businessRequirementId);

  if (input.generateTitle && !ownedBusinessRequirement.title?.trim()) {
    throwIfAborted(options.signal);
    await emit('title-start', { target: input.target, id: businessRequirementId });
    const title = await streamRequirementShortTitle(
      {
        kind: 'businessRequirement',
        description: ownedBusinessRequirement.description,
      },
      (chunk) =>
        emit('title-delta', {
          target: input.target,
          id: businessRequirementId,
          delta: chunk.delta,
          title: chunk.title,
        }),
      { signal: options.signal },
    );

    if (title) {
      await projectRepo.updateBusinessRequirementTitle(input.projectId, businessRequirementId, title);
      await touchProjectUpdatedAt(input.projectId);
      businessRequirement = await findBusinessRequirementWorkspaceRecord(input.projectId, businessRequirementId);
    }

    await emit('title-done', {
      target: input.target,
      id: businessRequirementId,
      title,
      businessRequirement,
    });
  }

  if (input.analyzeQuality !== false) {
    throwIfAborted(options.signal);
    await emit('quality-start', { target: input.target, id: businessRequirementId });
    const warnings: string[] = [];
    if (!ownedBusinessRequirement.categoryId) {
      const categoryId = await resolveBusinessRequirementCategory(
        input.projectId,
        {
          title: businessRequirement.title,
          description: ownedBusinessRequirement.description,
          priority: ownedBusinessRequirement.priority,
          risk: ownedBusinessRequirement.risk,
          categoryId: null,
          sourceTypeId: ownedBusinessRequirement.sourceTypeId,
          scopeAreaIds: Array.isArray(ownedBusinessRequirement.scopes)
            ? ownedBusinessRequirement.scopes.map((scope) => scope.scopeArea.id)
            : [],
          state: ownedBusinessRequirement.state,
        },
        warnings,
      );

      if (categoryId) {
        await projectRepo.updateBusinessRequirementCategory(input.projectId, businessRequirementId, categoryId);
        await touchProjectUpdatedAt(input.projectId);
      }
    }

    await reevaluateSingleBusinessRequirementQuality(input.projectId, businessRequirementId, warnings);
    businessRequirement = await findBusinessRequirementWorkspaceRecord(input.projectId, businessRequirementId);
    await touchProjectUpdatedAt(input.projectId);
    await emit('quality-done', {
      target: input.target,
      id: businessRequirementId,
      businessRequirement,
      warnings,
    });
  }

  await emit('done', { target: input.target, id: businessRequirementId });
}

export function scheduleProjectInitialDataQualityEvaluations(projectId: string) {
  void (async () => {
    const warnings: string[] = [];

    try {
      let findBusinessWorkspace: typeof projectRepo.findBusinessRequirementsWorkspaceByProjectId;
      let findModulesWorkspace: typeof projectRepo.findModulesWorkspaceByProjectId;

      try {
        findBusinessWorkspace = projectRepo.findBusinessRequirementsWorkspaceByProjectId;
        findModulesWorkspace = projectRepo.findModulesWorkspaceByProjectId;
      } catch {
        return;
      }

      const [businessWorkspace, modulesWorkspace] = await Promise.all([
        findBusinessWorkspace(projectId),
        findModulesWorkspace(projectId),
      ]);

      for (const businessRequirement of businessWorkspace.businessRequirements) {
        await reevaluateSingleBusinessRequirementQuality(projectId, businessRequirement.id, warnings);
      }

      for (const requirement of modulesWorkspace.requirements) {
        await reevaluateSingleRequirementQuality(projectId, requirement.id, warnings);
      }

      if (warnings.length > 0) {
        console.warn('Algunas evaluaciones iniciales no se completaron.', warnings);
      }
    } catch (error) {
      console.error('No se pudieron programar las evaluaciones iniciales de calidad.', error);
    }
  })();
}

export async function reevaluateProjectRequirementSetQuality(
  userId: string,
  input: ReevaluateProjectRequirementSetQualityInput,
) {
  await findOwnedProject(userId, input.projectId);
  const scope = normalizeRequirementSetQualityScope(input);

  if (scope.scopeType === RequirementSetQualityScopeType.MODULE) {
    await assertOwnedModule(userId, input.projectId, scope.moduleId);
  }

  const warnings: string[] = [];
  await reevaluateProjectQuality(input.projectId, scope, warnings);
  const requirementSetQualityAnalysis = await projectRepo.findProjectRequirementSetQualityAnalysisByScope(
    input.projectId,
    scope,
  );
  await touchProjectUpdatedAt(input.projectId);

  return {
    requirementSetQualityAnalysis,
    warnings,
  };
}

export async function askBusinessRequirementsAssistantForProject(
  userId: string,
  input: AskBusinessRequirementsAssistantInput,
) {
  await findOwnedProject(userId, input.projectId);
  return askBusinessRequirementsAssistant(input);
}

function assertUpdatedOne(result: { count: number }, notFoundMessage: string) {
  if (result.count === 0) {
    throw new Error(notFoundMessage);
  }
}

export async function getProjectOverview(
  userId: string,
  input: GetProjectOverviewInput,
): Promise<ProjectOverviewApiRecord> {
  await findOwnedProject(userId, input.projectId);
  const [overview, catalogs] = await Promise.all([
    projectRepo.findProjectOverview(input.projectId),
    projectRepo.findActiveCreationCatalogs(),
  ]);
  if (!overview) {
    throw new Error('Proyecto no encontrado.');
  }

  return {
    description: overview.description,
    problemStatement: overview.problemStatement,
    status: overview.status,
    language: overview.language,
    projectTypeId: overview.projectTypeId,
    objectives: overview.objectives,
    assumptions: overview.assumptions,
    dependencies: overview.dependencies,
    restrictions: overview.restrictions,
    scopeIncluded: overview.scopeIncluded,
    scopeExcluded: overview.scopeExcluded,
    stakeholders: overview.stakeholders,
    projectTypes: catalogs.projectTypes.map((p) => ({
      id: p.id,
      name: p.name,
    })),
  };
}

export async function updateProjectOverviewBasics(userId: string, input: UpdateProjectOverviewBasicsInput) {
  await findOwnedProject(userId, input.projectId);
  const projectType = await projectRepo.findActiveProjectTypeById(input.projectTypeId);
  if (!projectType) {
    throw new Error('El tipo de proyecto no existe o no está disponible.');
  }
  const record = await projectRepo.updateProjectOverviewBasics(input.projectId, {
    description: input.description,
    problemStatement: input.problemStatement,
    projectTypeId: projectType.id,
  });
  await touchProjectUpdatedAt(input.projectId);
  return record;
}

export async function createProjectObjectiveItem(userId: string, input: CreateProjectObjectiveItemInput) {
  await findOwnedProject(userId, input.projectId);
  const record = await projectRepo.createProjectObjectiveItem(input.projectId, input.text);
  await touchProjectUpdatedAt(input.projectId);
  return record;
}

export async function updateProjectObjectiveItem(userId: string, input: UpdateProjectObjectiveItemInput) {
  await findOwnedProject(userId, input.projectId);
  const res = await projectRepo.updateProjectObjectiveItem(input.projectId, input.itemId, input.text);
  assertUpdatedOne(res, 'El objetivo no existe en este proyecto.');
  await touchProjectUpdatedAt(input.projectId);
}

export async function deleteProjectObjectiveItem(userId: string, input: DeleteProjectObjectiveItemInput) {
  await findOwnedProject(userId, input.projectId);
  const res = await projectRepo.deleteProjectObjectiveItem(input.projectId, input.itemId);
  assertUpdatedOne(res, 'El objetivo no existe en este proyecto.');
  await touchProjectUpdatedAt(input.projectId);
}

export async function createProjectAssumptionItem(userId: string, input: CreateProjectAssumptionItemInput) {
  await findOwnedProject(userId, input.projectId);
  const record = await projectRepo.createProjectAssumptionItem(input.projectId, input.text);
  await touchProjectUpdatedAt(input.projectId);
  return record;
}

export async function updateProjectAssumptionItem(userId: string, input: UpdateProjectAssumptionItemInput) {
  await findOwnedProject(userId, input.projectId);
  const res = await projectRepo.updateProjectAssumptionItem(input.projectId, input.itemId, input.text);
  assertUpdatedOne(res, 'El supuesto no existe en este proyecto.');
  await touchProjectUpdatedAt(input.projectId);
}

export async function deleteProjectAssumptionItem(userId: string, input: DeleteProjectAssumptionItemInput) {
  await findOwnedProject(userId, input.projectId);
  const res = await projectRepo.deleteProjectAssumptionItem(input.projectId, input.itemId);
  assertUpdatedOne(res, 'El supuesto no existe en este proyecto.');
  await touchProjectUpdatedAt(input.projectId);
}

export async function createProjectDependencyItem(userId: string, input: CreateProjectDependencyItemInput) {
  await findOwnedProject(userId, input.projectId);
  const record = await projectRepo.createProjectDependencyItem(input.projectId, input.text);
  await touchProjectUpdatedAt(input.projectId);
  return record;
}

export async function updateProjectDependencyItem(userId: string, input: UpdateProjectDependencyItemInput) {
  await findOwnedProject(userId, input.projectId);
  const res = await projectRepo.updateProjectDependencyItem(input.projectId, input.itemId, input.text);
  assertUpdatedOne(res, 'La dependencia no existe en este proyecto.');
  await touchProjectUpdatedAt(input.projectId);
}

export async function deleteProjectDependencyItem(userId: string, input: DeleteProjectDependencyItemInput) {
  await findOwnedProject(userId, input.projectId);
  const res = await projectRepo.deleteProjectDependencyItem(input.projectId, input.itemId);
  assertUpdatedOne(res, 'La dependencia no existe en este proyecto.');
  await touchProjectUpdatedAt(input.projectId);
}

export async function createProjectRestrictionItem(userId: string, input: CreateProjectRestrictionItemInput) {
  await findOwnedProject(userId, input.projectId);
  const record = await projectRepo.createProjectRestrictionItem(input.projectId, input.text);
  await touchProjectUpdatedAt(input.projectId);
  return record;
}

export async function updateProjectRestrictionItem(userId: string, input: UpdateProjectRestrictionItemInput) {
  await findOwnedProject(userId, input.projectId);
  const res = await projectRepo.updateProjectRestrictionItem(input.projectId, input.itemId, input.text);
  assertUpdatedOne(res, 'La restricción no existe en este proyecto.');
  await touchProjectUpdatedAt(input.projectId);
}

export async function deleteProjectRestrictionItem(userId: string, input: DeleteProjectRestrictionItemInput) {
  await findOwnedProject(userId, input.projectId);
  const res = await projectRepo.deleteProjectRestrictionItem(input.projectId, input.itemId);
  assertUpdatedOne(res, 'La restricción no existe en este proyecto.');
  await touchProjectUpdatedAt(input.projectId);
}

export async function createProjectScopeAreaItem(userId: string, input: CreateProjectScopeAreaItemInput) {
  await findOwnedProject(userId, input.projectId);
  const record = await projectRepo.createProjectScopeArea(input.projectId, {
    kind: input.kind,
    description: input.description,
  });
  await touchProjectUpdatedAt(input.projectId);
  return record;
}

export async function updateProjectScopeAreaItem(userId: string, input: UpdateProjectScopeAreaItemInput) {
  await findOwnedProject(userId, input.projectId);
  const res = await projectRepo.updateProjectScopeArea(input.projectId, input.scopeAreaId, {
    description: input.description,
  });
  assertUpdatedOne(res, 'El elemento de alcance no existe en este proyecto.');
  await touchProjectUpdatedAt(input.projectId);
}

export async function deleteProjectScopeAreaItem(userId: string, input: DeleteProjectScopeAreaItemInput) {
  await findOwnedProject(userId, input.projectId);
  try {
    const res = await projectRepo.deleteProjectScopeArea(input.projectId, input.scopeAreaId);
    assertUpdatedOne(res, 'El elemento de alcance no existe en este proyecto.');
    await touchProjectUpdatedAt(input.projectId);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('No se puede eliminar')) {
      throw error;
    }
    throw error;
  }
}

export async function createProjectOverviewStakeholder(userId: string, input: CreateProjectOverviewStakeholderInput) {
  await findOwnedProject(userId, input.projectId);
  try {
    const record = await projectRepo.createStakeholderRecord(input.projectId, {
      name: input.name,
      description: input.description.trim() ? input.description : null,
    });
    await touchProjectUpdatedAt(input.projectId);
    return record;
  } catch (error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new Error('Ya existe un stakeholder con ese nombre en el proyecto.');
    }
    throw error;
  }
}

export async function updateProjectOverviewStakeholder(userId: string, input: UpdateProjectOverviewStakeholderInput) {
  await findOwnedProject(userId, input.projectId);
  try {
    const res = await projectRepo.updateStakeholderRecord(input.projectId, input.stakeholderId, {
      name: input.name,
      description: input.description.trim() ? input.description : null,
    });
    assertUpdatedOne(res, 'El stakeholder no existe en este proyecto.');
    await touchProjectUpdatedAt(input.projectId);
  } catch (error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new Error('Ya existe un stakeholder con ese nombre en el proyecto.');
    }
    throw error;
  }
}

export async function deleteProjectOverviewStakeholder(userId: string, input: DeleteProjectOverviewStakeholderInput) {
  await findOwnedProject(userId, input.projectId);
  const res = await projectRepo.deleteStakeholderRecord(input.projectId, input.stakeholderId);
  assertUpdatedOne(res, 'El stakeholder no existe en este proyecto.');
  await touchProjectUpdatedAt(input.projectId);
}

export async function createProject(userId: string, input: CreateProjectInput) {
  const normalized = normalizeCreateProjectInput(input);
  const [language, projectType] = await Promise.all([
    projectRepo.findActiveLanguageById(normalized.languageId),
    projectRepo.findActiveProjectTypeById(normalized.projectTypeId),
  ]);

  if (!language) {
    throw new Error('Selected language does not exist or is inactive.');
  }

  if (!projectType) {
    throw new Error('Selected project type does not exist or is inactive.');
  }

  const warnings: string[] = [];
  let uploadedFile: Awaited<ReturnType<typeof uploadProjectImportFile>> | undefined;

  if (normalized.importFile) {
    try {
      uploadedFile = await uploadProjectImportFile(userId, normalized.importFile);
    } catch (error) {
      console.error('Cannot upload imported file.', error);
      warnings.push('No se pudo adjuntar el PDF importado. El proyecto se creó sin archivo asociado.');
    }
  }

  const project = await projectRepo.createProjectGraph({
    ownerId: userId,
    languageId: language.id,
    projectTypeId: projectType.id,
    name: normalized.name,
    description: normalized.description,
    problemStatement: normalized.problemStatement,
    objectives: normalized.objectives,
    scopeIncluded: normalized.scopeIncluded,
    scopeExcluded: normalized.scopeExcluded,
    assumptions: normalized.assumptions,
    dependencies: normalized.dependencies,
    restrictions: normalized.restrictions,
    roles: normalized.roles,
    stakeholders: normalized.stakeholders,
    clarifyingQuestions: normalized.clarifyingQuestions,
    uploadedFile,
  });

  return {
    projectId: project.id,
    projectName: project.name,
    warnings,
  };
}
