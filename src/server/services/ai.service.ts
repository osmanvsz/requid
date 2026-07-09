import { generateText, NoObjectGeneratedError, Output, streamText, TypeValidationError } from 'ai';
import type {
  AskBusinessRequirementsAssistantInput,
  GenerateClarifyingQuestionsInput,
  SuggestBusinessRequirementCategoryInput,
} from '#/server/schemas/ai.schema';
import { ProjectInitialDataStage, RequirementSetQualityScopeType } from '#/generated/prisma/client';
import {
  businessRequirementQualityAnalysisResultSchema,
  businessRequirementsAssistantResponseSchema,
  clarifyingQuestionSchema,
  clarifyingQuestionsSchema,
  initialProjectDataGenerationSchema,
  requirementShortTitleResultSchema,
  requirementCorrectionSuggestionSchema,
  requirementQualityAnalysisResultSchema,
  requirementSetQualityAnalysisResultSchema,
  requirementStructureSuggestionsResultSchema,
  requirementTypeClassificationResultSchema,
  suggestBusinessRequirementCategoryResultSchema,
} from '#/server/schemas/ai.schema';
import * as projectRepo from '#/server/repositories/projects.repository';
import { extractTextFromPdfBuffer } from '#/server/services/pdf.service';
import {
  BUSINESS_REQUIREMENTS_ASSISTANT_SYSTEM_PROMPT,
  BUSINESS_REQUIREMENT_CATEGORY_SYSTEM_PROMPT,
  BUSINESS_REQUIREMENT_QUALITY_SYSTEM_PROMPT,
  CLARIFYING_SYSTEM_PROMPT,
  MESSAGE_SYSTEM_PROMPT,
  PROJECT_INITIAL_DATA_SYSTEM_PROMPT,
  REQUIREMENT_CORRECTION_SYSTEM_PROMPT,
  REQUIREMENT_QUALITY_SYSTEM_PROMPT,
  REQUIREMENT_SHORT_TITLE_SYSTEM_PROMPT,
  REQUIREMENT_SHORT_TITLE_TEXT_SYSTEM_PROMPT,
  REQUIREMENT_TYPE_CLASSIFICATION_SYSTEM_PROMPT,
  REQUIREMENT_SET_QUALITY_SYSTEM_PROMPT,
  REQUIREMENT_STRUCTURE_SUGGESTIONS_SYSTEM_PROMPT,
} from '#/server/prompts/ai.prompts';
import { HIGH_TIER_AI_MODEL, LOW_TIER_AI_MODEL, MEDIUM_TIER_AI_MODEL } from '#/constants';
import { logServerError, logServerInfo } from '#/server/logging';

function buildClarifyingPrompt(
  input: GenerateClarifyingQuestionsInput,
  labels: {
    projectTypeLabel: string;
    languageLabel: string;
    pdfText?: string;
  },
) {
  const sections = [
    `Project name: ${input.name}`,
    `Project type: ${labels.projectTypeLabel}`,
    `Target language: ${labels.languageLabel}`,
    `Brief description: ${input.description}`,
    `Problem statement: ${input.problemStatement}`,
    `Objectives:\n- ${input.objectives.join('\n- ')}`,
    `Included scope:\n- ${input.scopeIncluded.join('\n- ')}`,
    `Excluded scope:\n- ${input.scopeExcluded.length > 0 ? input.scopeExcluded.join('\n- ') : 'Not specified.'}`,
    `Assumptions:\n- ${input.assumptions.length > 0 ? input.assumptions.join('\n- ') : 'Not specified.'}`,
    `Dependencies:\n- ${input.dependencies.length > 0 ? input.dependencies.join('\n- ') : 'Not specified.'}`,
    `Constraints:\n- ${input.restrictions.length > 0 ? input.restrictions.join('\n- ') : 'Not specified.'}`,
    `Roles:\n- ${input.roles.map((role) => `${role.name}: ${role.objective}`).join('\n- ')}`,
    `Stakeholders:\n- ${
      input.stakeholders.length > 0
        ? input.stakeholders
            .map((stakeholder) =>
              stakeholder.description ? `${stakeholder.name}: ${stakeholder.description}` : stakeholder.name,
            )
            .join('\n- ')
        : 'Not specified.'
    }`,
  ];

  if (labels.pdfText) {
    sections.push(`Additional context extracted from the PDF:\n${labels.pdfText}`);
  }

  sections.push('Return at most 5 questions.', 'If no key data is missing, return [].');

  return sections.join('\n\n');
}

function buildBusinessRequirementCategoryPrompt(
  input: SuggestBusinessRequirementCategoryInput,
  categories: Awaited<ReturnType<typeof projectRepo.findBusinessRequirementCatalogs>>['categories'],
) {
  return [
    `Project: ${input.projectId}`,
    `Short title: ${input.title ?? 'Not specified'}`,
    `Description: ${input.description}`,
    'Available categories:',
    ...categories.map(
      (category) => `- ${category.code}: ${category.name}${category.description ? ` (${category.description})` : ''}`,
    ),
    'Return the most appropriate category code, or null if there is no clear match.',
  ].join('\n');
}

function buildRequirementShortTitlePrompt(input: {
  kind: 'businessRequirement' | 'requirement';
  description: string;
  type?: string | null;
  level?: string | null;
  moduleName?: string | null;
  justification?: string | null;
}) {
  return [
    `Requirement kind: ${input.kind === 'businessRequirement' ? 'Business requirement' : 'System/software requirement'}`,
    input.type ? `Type: ${input.type}` : null,
    input.level ? `Level: ${input.level}` : null,
    input.moduleName ? `Module/submodule: ${input.moduleName}` : null,
    `Description: ${input.description}`,
    input.justification ? `Justification: ${input.justification}` : null,
    'Generate one short title.',
  ]
    .filter((line): line is string => Boolean(line))
    .join('\n');
}

function buildRequirementTypeClassificationPrompt(input: {
  description: string;
  level?: string | null;
  moduleName?: string | null;
  moduleDescription?: string | null;
  justification?: string | null;
}) {
  return [
    input.level ? `Level: ${input.level}` : null,
    input.moduleName ? `Module/submodule: ${input.moduleName}` : null,
    input.moduleDescription ? `Module description: ${input.moduleDescription}` : null,
    `Description: ${input.description}`,
    input.justification ? `Justification: ${input.justification}` : null,
    'Choose one type: FUNCTIONAL, NON_FUNCTIONAL, INTERFACE, DATA, CONSTRAINT, OTHER.',
  ]
    .filter((line): line is string => Boolean(line))
    .join('\n');
}

function normalizeGeneratedRequirementShortTitle(value: string) {
  const trimmed = value.trim();

  if (!trimmed) {
    return '';
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && 'title' in parsed && typeof parsed.title === 'string') {
      return normalizeGeneratedRequirementShortTitle(parsed.title);
    }
  } catch {
    // The streaming title prompt asks for plain text; JSON parsing is only a tolerance path.
  }

  return trimmed
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.!?;:]+$/g, '')
    .trim()
    .slice(0, 240);
}

type ProjectInitialDataContext = NonNullable<Awaited<ReturnType<typeof projectRepo.findProjectInitialDataContext>>>;

const projectInitialDataLogScope = 'project-initial-data';
const initialDataRepairOutputMaxChars = 100_000;
const qualityPromptContextListLimit = 40;

function elapsedMs(startedAtMs: number) {
  return Date.now() - startedAtMs;
}

function logInitialDataAi(event: string, dims: Record<string, unknown>) {
  logServerInfo(projectInitialDataLogScope, event, dims);
}

function logInitialDataAiError(event: string, error: unknown, dims: Record<string, unknown>) {
  logServerError(projectInitialDataLogScope, event, error, dims);
}

function limitQualityPromptContext<T>(items: T[]) {
  return items.slice(0, qualityPromptContextListLimit);
}

type InitialDataValidationIssue = {
  path: string;
  message: string;
  code?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function formatValidationIssuePath(path: unknown) {
  if (!Array.isArray(path) || path.length === 0) {
    return 'root';
  }

  return path.map((part) => String(part)).join('.');
}

function collectValidationIssues(error: unknown, seen = new Set<unknown>()): InitialDataValidationIssue[] {
  if (!error || seen.has(error)) {
    return [];
  }

  seen.add(error);
  const issues: InitialDataValidationIssue[] = [];

  if (isRecord(error) && Array.isArray(error.issues)) {
    for (const issue of error.issues) {
      if (!isRecord(issue)) {
        continue;
      }

      issues.push({
        path: formatValidationIssuePath(issue.path),
        message: typeof issue.message === 'string' ? issue.message : 'Validation issue',
        code: typeof issue.code === 'string' ? issue.code : undefined,
      });
    }
  }

  if (error instanceof Error && error.cause) {
    issues.push(...collectValidationIssues(error.cause, seen));
  }

  if (NoObjectGeneratedError.isInstance(error) && error.cause) {
    issues.push(...collectValidationIssues(error.cause, seen));
  }

  if (TypeValidationError.isInstance(error) && error.cause) {
    issues.push(...collectValidationIssues(error.cause, seen));
  }

  return issues;
}

function summarizeValidationIssues(error: unknown) {
  const deduped = new Map<string, InitialDataValidationIssue>();

  for (const issue of collectValidationIssues(error)) {
    deduped.set(`${issue.path}:${issue.message}`, issue);
  }

  return Array.from(deduped.values());
}

function formatValidationIssuesForPrompt(issues: InitialDataValidationIssue[]) {
  if (issues.length === 0) {
    return '- The generated object did not match the required schema. Re-check every required field and range.';
  }

  return issues
    .slice(0, 30)
    .map((issue) => `- ${issue.path}: ${issue.message}${issue.code ? ` (${issue.code})` : ''}`)
    .join('\n');
}

function limitRepairOutputText(text: string) {
  if (text.length <= initialDataRepairOutputMaxChars) {
    return text;
  }

  return text.slice(0, initialDataRepairOutputMaxChars);
}

function formatInitialDataList(values: string[]) {
  return values.length > 0 ? values.map((value) => `- ${value}`).join('\n') : '- Not specified.';
}

function formatInitialDataRecords<T>(values: T[], map: (value: T) => string) {
  return values.length > 0 ? values.map((value) => `- ${map(value)}`).join('\n') : '- Not specified.';
}

function jsonStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function formatClarifyingQuestionAnswer(question: ProjectInitialDataContext['clarifyingQuestions'][number]) {
  const selectedOptionExternalIds = jsonStringArray(question.selectedOptionExternalIds);
  const selectedIds = new Set(
    selectedOptionExternalIds.length > 0
      ? selectedOptionExternalIds
      : question.selectedOptionExternalId
        ? [question.selectedOptionExternalId]
        : [],
  );
  const selectedLabels = question.options
    .filter((option) => selectedIds.has(option.externalOptionId))
    .map((option) => option.label);
  const answer = question.freeTextAnswer?.trim() || selectedLabels.join(', ') || 'Not answered.';

  return `${question.question}\n  Answer: ${answer}`;
}

export function buildInitialProjectDataPrompt(input: { context: ProjectInitialDataContext; pdfText?: string | null }) {
  const { context } = input;

  const sections = [
    `Project name: ${context.name}`,
    `Project type: ${context.projectType.name}${context.projectType.description ? ` (${context.projectType.description})` : ''}`,
    `Target language: ${context.language.nativeName || context.language.name}`,
    `Brief description: ${context.description}`,
    `Problem statement: ${context.problemStatement}`,
    `Objectives:\n${formatInitialDataList(context.objectives.map((item) => item.text))}`,
    `Included scope:\n${formatInitialDataRecords(context.scopeIncluded, (item) => item.description)}`,
    `Excluded scope:\n${formatInitialDataRecords(context.scopeExcluded, (item) => item.description)}`,
    `Assumptions:\n${formatInitialDataList(context.assumptions.map((item) => item.text))}`,
    `Dependencies:\n${formatInitialDataList(context.dependencies.map((item) => item.text))}`,
    `Constraints:\n${formatInitialDataList(context.restrictions.map((item) => item.text))}`,
    `Roles:\n${formatInitialDataRecords(context.roles, (role) => `${role.name}: ${role.objective}`)}`,
    `Stakeholders:\n${formatInitialDataRecords(
      context.stakeholders,
      (stakeholder) => `${stakeholder.name}${stakeholder.description ? `: ${stakeholder.description}` : ''}`,
    )}`,
    `Clarifying answers:\n${formatInitialDataRecords(context.clarifyingQuestions, formatClarifyingQuestionAnswer)}`,
    `Available business requirement categories:\n${formatInitialDataRecords(
      context.businessRequirementCategories,
      (category) => `${category.code}: ${category.name}${category.description ? ` (${category.description})` : ''}`,
    )}`,
    `Available requirement source types:\n${formatInitialDataRecords(
      context.requirementSourceTypes,
      (sourceType) =>
        `${sourceType.code}: ${sourceType.name}${sourceType.description ? ` (${sourceType.description})` : ''}`,
    )}`,
    [
      'Required volume:',
      '- Glossary: generate every useful relevant term you can justify from the context, minimum 8 and maximum 30.',
      '- Business requirements: 8 to 12.',
      '- Root modules: 4 to 6.',
      '- Submodules total: 8 to 14.',
      '- Normal requirements: 25 to 40.',
    ].join('\n'),
    [
      'Allowed enum values:',
      '- requirement.type: FUNCTIONAL, NON_FUNCTIONAL, INTERFACE, DATA, CONSTRAINT, OTHER.',
      '- requirement.level: USER, SYSTEM, SOFTWARE. Use BUSINESS only when the item truly belongs at business level.',
      '- priority: LOW, MEDIUM, HIGH, CRITICAL.',
      '- risk: LOW, MEDIUM, HIGH.',
      '- difficulty: EASY, MEDIUM, HARD.',
      '- Every normal requirement object must include title, description, moduleTempId, type, level, priority, risk, difficulty, derivedFromBusinessRequirementTempId, justification, and acceptanceCriteria.',
      '- acceptanceCriteria must be an array of 2 to 4 plain strings, not objects.',
      '- derivedFromBusinessRequirementTempId must be one generated business requirement tempId or null.',
    ].join('\n'),
  ];

  if (input.pdfText?.trim()) {
    sections.push(`Additional context extracted from the imported PDF:\n${input.pdfText.trim()}`);
  }

  sections.push(
    [
      'Quality bar:',
      '- Each normal requirement must describe one concrete initial behavior or condition.',
      '- Do not write requirements like "the module must manage everything related to X".',
      '- Acceptance criteria must be observable and specific to the requirement.',
      '- Keep traceability by referencing derivedFromBusinessRequirementTempId when there is a clear business origin.',
    ].join('\n'),
  );

  return sections.join('\n\n');
}

function buildInitialProjectDataRepairPrompt(input: {
  originalPrompt: string;
  invalidOutput: string;
  validationIssues: InitialDataValidationIssue[];
}) {
  return [
    'The previous response for the project initial data was rejected because it did not match the required schema.',
    'Return a corrected complete JSON object only. Do not explain the changes.',
    'Keep the content aligned with the original project context. Preserve useful generated content when possible, but fix every schema issue.',
    [
      'Strict reminders:',
      '- Top-level keys must be exactly glossaryTerms, businessRequirements, modules, requirements.',
      '- businessRequirements must contain 8 to 12 items.',
      '- modules must contain 4 to 6 root modules and 8 to 14 total submodules.',
      '- requirements must contain 25 to 40 items.',
      '- Every requirement must point moduleTempId to an existing submodule tempId, never a root module tempId.',
      '- Every requirement must include derivedFromBusinessRequirementTempId as a valid business requirement tempId or null.',
      '- acceptanceCriteria must be 2 to 4 strings per requirement.',
      '- Use only enum values listed in the original prompt.',
    ].join('\n'),
    `Validation issues:\n${formatValidationIssuesForPrompt(input.validationIssues)}`,
    `Original project prompt:\n${input.originalPrompt}`,
    `Invalid generated JSON to repair:\n${limitRepairOutputText(input.invalidOutput)}`,
  ].join('\n\n');
}

function buildBusinessRequirementQualityPrompt(
  context: Awaited<ReturnType<typeof projectRepo.findBusinessRequirementQualityContextById>>,
) {
  if (!context) {
    throw new Error('No se encontró el requerimiento de negocio para analizar.');
  }

  const { requirement } = context;
  const peerRequirements = limitQualityPromptContext(
    context.peerRequirements.filter((peerRequirement) => peerRequirement.id !== requirement.id),
  );

  return [
    `Code: ${requirement.code ?? 'No code'}`,
    `Short title: ${requirement.title ?? 'Not specified'}`,
    `Description: ${requirement.description}`,
    `Status: ${requirement.state}`,
    `Category: ${requirement.category?.name ?? 'Not specified'}`,
    `Source: ${requirement.sourceType?.name ?? 'Not specified'}`,
    `Derived scope: ${
      Array.from(
        new Set(
          requirement.derivedRequirements.map((derivedRequirement) => derivedRequirement.module?.name).filter(Boolean),
        ),
      ).join(', ') || 'Not specified'
    }`,
    `Current derived requirements: ${requirement.derivedRequirements.length}`,
    'Other business requirements in project:',
    ...(peerRequirements.length > 0
      ? peerRequirements.map(
          (peerRequirement) =>
            `- ${peerRequirement.code ?? 'No code'}: ${peerRequirement.title ?? 'Untitled'} | status=${peerRequirement.state} | category=${peerRequirement.category?.name ?? 'Not specified'} | source=${peerRequirement.sourceType?.name ?? 'Not specified'} | ${peerRequirement.description}`,
        )
      : ['- None.']),
    'Evaluate the statement against the defined quality attributes.',
  ].join('\n');
}

function buildRequirementQualityPrompt(
  requirement: Awaited<ReturnType<typeof projectRepo.findRequirementQualityContextById>>,
) {
  if (!requirement) {
    throw new Error('No se encontró el requerimiento para analizar.');
  }

  const sameModuleRequirements = limitQualityPromptContext(
    requirement.sameModuleRequirements.filter((sameModuleRequirement) => sameModuleRequirement.id !== requirement.id),
  );
  const directlyRelatedRequirements = limitQualityPromptContext([
    ...requirement.outgoingRelations.map((relation) => ({
      direction: 'outgoing',
      type: relation.type,
      requirement: relation.targetRequirement,
    })),
    ...requirement.incomingRelations.map((relation) => ({
      direction: 'incoming',
      type: relation.type,
      requirement: relation.sourceRequirement,
    })),
  ]);

  return [
    `Code: ${requirement.code ?? 'No code'}`,
    `Short title: ${requirement.title ?? 'Not specified'}`,
    `Description: ${requirement.description}`,
    `Type: ${requirement.type ?? 'Not specified'}`,
    `Level: ${requirement.level ?? 'Not specified'}`,
    `Status: ${requirement.state}`,
    `Priority: ${requirement.priority ?? 'Not specified'}`,
    `Risk: ${requirement.risk ?? 'Not specified'}`,
    `Difficulty: ${requirement.difficulty ?? 'Not specified'}`,
    `Module: ${requirement.module?.parent?.name ? `${requirement.module.parent.name} / ` : ''}${requirement.module?.name ?? 'Not specified'}`,
    `Module description: ${requirement.module?.description ?? requirement.module?.parent?.description ?? 'Not specified'}`,
    `Derived from business requirement: ${
      requirement.derivedFromBusinessRequirement
        ? `${requirement.derivedFromBusinessRequirement.code ?? 'No code'} | ${requirement.derivedFromBusinessRequirement.title ?? 'Untitled'} | ${requirement.derivedFromBusinessRequirement.description}`
        : 'Not specified'
    }`,
    `Derived from normal requirement: ${
      requirement.parentRequirement
        ? `${requirement.parentRequirement.code ?? 'No code'} | ${requirement.parentRequirement.title ?? 'Untitled'} | type=${requirement.parentRequirement.type ?? 'Not specified'} | level=${requirement.parentRequirement.level ?? 'Not specified'} | status=${requirement.parentRequirement.state} | ${requirement.parentRequirement.description}`
        : 'Not specified'
    }`,
    `Current requirement justification: ${requirement.justification?.text ?? 'Not specified'}`,
    'Acceptance criteria:',
    ...(requirement.acceptanceCriteria.length > 0
      ? requirement.acceptanceCriteria.map(
          (criterion) => `- criterionId=${criterion.id} | code=${criterion.code ?? 'No code'} | ${criterion.text}`,
        )
      : ['- Not specified']),
    'Same module/submodule requirements:',
    ...(sameModuleRequirements.length > 0
      ? sameModuleRequirements.map(
          (sameModuleRequirement) =>
            `- ${sameModuleRequirement.code ?? 'No code'}: ${sameModuleRequirement.title ?? 'Untitled'} | type=${sameModuleRequirement.type ?? 'Not specified'} | level=${sameModuleRequirement.level ?? 'Not specified'} | status=${sameModuleRequirement.state} | ${sameModuleRequirement.description}`,
        )
      : ['- None.']),
    'Directly related requirements:',
    ...(directlyRelatedRequirements.length > 0
      ? directlyRelatedRequirements.map(
          (relatedRequirement) =>
            `- direction=${relatedRequirement.direction} | type=${relatedRequirement.type} | ${relatedRequirement.requirement.code ?? 'No code'}: ${relatedRequirement.requirement.title ?? 'Untitled'} | reqType=${relatedRequirement.requirement.type ?? 'Not specified'} | level=${relatedRequirement.requirement.level ?? 'Not specified'} | status=${relatedRequirement.requirement.state} | ${relatedRequirement.requirement.description}`,
        )
      : ['- None.']),
    'Evaluate the requirement against the defined quality attributes.',
  ].join('\n');
}

function buildRequirementCorrectionPrompt(
  requirement: Awaited<ReturnType<typeof projectRepo.findRequirementQualityContextById>>,
) {
  if (!requirement) {
    throw new Error('No se encontró el requerimiento para corregir.');
  }

  return [
    buildRequirementQualityPrompt(requirement),
    'Current quality analysis:',
    requirement.qualityAnalysis
      ? JSON.stringify(
          {
            overallScore: requirement.qualityAnalysis.overallScore,
            isPassing: requirement.qualityAnalysis.isPassing,
            summary: requirement.qualityAnalysis.summary,
            attributes: requirement.qualityAnalysis.attributes.map((attribute) => ({
              attribute: attribute.attribute,
              score: attribute.score,
              passed: attribute.passed,
              message: attribute.message,
              reason: attribute.reason,
              recommendation: attribute.recommendation,
            })),
          },
          null,
          2,
        )
      : 'No quality analysis exists yet.',
    [
      'Return a corrected title, description, requirement justification, and any acceptance criterion changes needed.',
      'Important: requirement justification is not the rationale for your correction.',
      'It must justify why the requirement itself should exist in the project context.',
    ].join('\n'),
  ].join('\n\n');
}

function formatRequirementSuggestionModule(module: {
  id: string;
  parentId: string | null;
  name: string;
  description: string | null;
  _count: {
    requirements: number;
  };
}) {
  return `- moduleId=${module.id} | parentId=${module.parentId ?? 'root'} | ${module.name} | requirements=${module._count.requirements} | ${module.description ?? 'No description'}`;
}

function formatRequirementSuggestionCandidate(requirement: {
  id: string;
  code: string | null;
  title: string | null;
  description: string;
  type: unknown;
  level: unknown;
  state: unknown;
  module: {
    id: string;
    name: string;
    parent: {
      id: string;
      name: string;
    } | null;
  } | null;
}) {
  const modulePath = requirement.module
    ? `${requirement.module.parent?.name ? `${requirement.module.parent.name} / ` : ''}${requirement.module.name}`
    : 'No module';

  return `- requirementId=${requirement.id} | ${requirement.code ?? 'No code'}: ${requirement.title ?? 'Untitled'} | type=${requirement.type ?? 'Not specified'} | level=${requirement.level ?? 'Not specified'} | status=${requirement.state ?? 'Not specified'} | module=${modulePath} | ${requirement.description}`;
}

function buildRequirementStructureSuggestionsPrompt(
  context: Awaited<ReturnType<typeof projectRepo.findRequirementStructureSuggestionContextById>>,
) {
  if (!context) {
    throw new Error('No se encontrÃ³ el requerimiento para sugerir estructura.');
  }

  const { project, requirement } = context;
  const candidateRequirements = limitQualityPromptContext(context.candidateRequirements);
  const modules = limitQualityPromptContext(context.modules);
  const directRelations = limitQualityPromptContext(context.directRelations);

  return [
    `Project: ${project.name}`,
    `Project language: ${project.language.nativeName || project.language.name}`,
    `Project description: ${project.description}`,
    `Problem statement: ${project.problemStatement}`,
    'Current requirement:',
    `- requirementId=${requirement.id}`,
    `- code=${requirement.code ?? 'No code'}`,
    `- title=${requirement.title ?? 'Untitled'}`,
    `- description=${requirement.description}`,
    `- type=${requirement.type ?? 'Not specified'}`,
    `- level=${requirement.level ?? 'Not specified'}`,
    `- status=${requirement.state}`,
    `- module=${requirement.module?.parent?.name ? `${requirement.module.parent.name} / ` : ''}${requirement.module?.name ?? 'Not specified'}`,
    `- moduleDescription=${requirement.module?.description ?? requirement.module?.parent?.description ?? 'Not specified'}`,
    `- derivedBusinessRequirement=${
      requirement.derivedFromBusinessRequirement
        ? `${requirement.derivedFromBusinessRequirement.code ?? 'No code'} | ${requirement.derivedFromBusinessRequirement.title ?? 'Untitled'} | ${requirement.derivedFromBusinessRequirement.description}`
        : 'Not specified'
    }`,
    `- parentRequirement=${
      requirement.parentRequirement
        ? `${requirement.parentRequirement.code ?? 'No code'} | ${requirement.parentRequirement.title ?? 'Untitled'} | ${requirement.parentRequirement.description}`
        : 'Not specified'
    }`,
    `- justification=${requirement.justification?.text ?? 'Not specified'}`,
    'Acceptance criteria:',
    ...(requirement.acceptanceCriteria.length > 0
      ? requirement.acceptanceCriteria.map((criterion) => `- ${criterion.code ?? 'No code'}: ${criterion.text}`)
      : ['- None.']),
    'Existing modules and submodules:',
    ...(modules.length > 0 ? modules.map(formatRequirementSuggestionModule) : ['- None.']),
    'Candidate requirements for new relations:',
    ...(candidateRequirements.length > 0
      ? candidateRequirements.map(formatRequirementSuggestionCandidate)
      : ['- None.']),
    'Existing direct relations for the current requirement:',
    ...(directRelations.length > 0
      ? directRelations.map((relation) => {
          const direction = relation.sourceRequirementId === requirement.id ? 'outgoing' : 'incoming';
          const related = direction === 'outgoing' ? relation.targetRequirement : relation.sourceRequirement;

          return `- direction=${direction} | type=${relation.type} | relatedRequirementId=${related.id} | ${related.code ?? 'No code'}: ${related.title ?? 'Untitled'} | ${related.description}`;
        })
      : ['- None.']),
    'Return only suggestions that are useful enough to show as pending user-facing recommendations.',
  ].join('\n');
}

function buildRequirementSetQualityPrompt(input: {
  projectName: string;
  scopeLabel: string;
  scopeInstruction: string;
  businessRequirements: Awaited<
    ReturnType<typeof projectRepo.findBusinessRequirementsWorkspaceByProjectId>
  >['businessRequirements'];
  requirements: Awaited<ReturnType<typeof projectRepo.findModulesWorkspaceByProjectId>>['requirements'];
}) {
  return [
    `Project: ${input.projectName}`,
    `Evaluation scope: ${input.scopeLabel}`,
    input.scopeInstruction,
    'The current scope is the unit being evaluated. Use the additional context only to detect alignment gaps, duplication, contradictions, consistency and completeness issues.',
    'Do not penalize this scope for omitting details that clearly belong to sibling or related scopes, unless the omission creates a traceability, coverage or validation gap in this scope.',
    'Business requirements:',
    ...(input.businessRequirements.length > 0
      ? input.businessRequirements.map(
          (requirement) => `- ${requirement.code}: ${requirement.title ?? 'Untitled'} | ${requirement.description}`,
        )
      : ['- None in this scope.']),
    'System requirements:',
    ...(input.requirements.length > 0
      ? input.requirements.map(
          (requirement) =>
            `- ${requirement.code}: ${requirement.title} | moduleId=${requirement.moduleId} | ${requirement.description}`,
        )
      : ['- None in this scope.']),
    'Evaluate only the selected requirement subset.',
  ].join('\n');
}

function buildBusinessRequirementsAssistantPrompt(input: {
  projectName: string;
  prompt: string;
  selectedRequirementSummary?: string;
  businessRequirements: Awaited<
    ReturnType<typeof projectRepo.findBusinessRequirementsWorkspaceByProjectId>
  >['businessRequirements'];
  categories: Awaited<ReturnType<typeof projectRepo.findBusinessRequirementCatalogs>>['categories'];
  sourceTypes: Awaited<ReturnType<typeof projectRepo.findBusinessRequirementCatalogs>>['sourceTypes'];
  scopeAreas: Awaited<ReturnType<typeof projectRepo.findBusinessRequirementCatalogs>>['scopeAreas'];
}) {
  return [
    `Project: ${input.projectName}`,
    `User request: ${input.prompt}`,
    input.selectedRequirementSummary
      ? `Selected requirement: ${input.selectedRequirementSummary}`
      : 'No requirement is selected.',
    'Existing business requirements:',
    ...input.businessRequirements.map(
      (requirement) =>
        `- ${requirement.id} | ${requirement.code}: ${requirement.title ?? 'Untitled'} | ${requirement.description}`,
    ),
    'Available categories:',
    ...input.categories.map((category) => `- ${category.id} | ${category.code}: ${category.name}`),
    'Available sources:',
    ...input.sourceTypes.map((sourceType) => `- ${sourceType.id} | ${sourceType.code}: ${sourceType.name}`),
    'Available scope areas:',
    ...input.scopeAreas.map((scopeArea) => `- ${scopeArea.id}: ${scopeArea.description}`),
    'Return a brief message and actionable proposals to create, edit, or delete business requirements.',
  ].join('\n');
}

export async function sendMessageToLlm(prompt: string) {
  const response = await generateText({
    model: LOW_TIER_AI_MODEL,
    messages: [
      { role: 'system', content: MESSAGE_SYSTEM_PROMPT },
      { role: 'user', content: prompt },
    ],
  });

  const content = response.text.trim();

  if (!content) {
    throw new Error('Could not get a response from the model');
  }

  return content;
}

async function requestClarifyingQuestions(
  input: GenerateClarifyingQuestionsInput,
  labels: {
    projectTypeLabel: string;
    languageLabel: string;
    pdfText?: string;
  },
) {
  const textResult = await generateText({
    model: LOW_TIER_AI_MODEL,
    output: Output.array({
      element: clarifyingQuestionSchema,
    }),
    system: CLARIFYING_SYSTEM_PROMPT,
    prompt: buildClarifyingPrompt(input, labels),
    temperature: 0.3,
  });

  const jsonResult = JSON.parse(textResult.text);

  return clarifyingQuestionsSchema.parse(jsonResult.elements);
}

export async function generateClarifyingQuestions(input: GenerateClarifyingQuestionsInput) {
  const [language, projectType] = await Promise.all([
    projectRepo.findActiveLanguageById(input.languageId),
    projectRepo.findActiveProjectTypeById(input.projectTypeId),
  ]);

  let pdfText: string | undefined;

  if (input.importFile) {
    try {
      const buffer = Buffer.from(input.importFile.base64Content, 'base64');
      pdfText = await extractTextFromPdfBuffer(buffer);
    } catch (error) {
      console.error('No se pudo extraer texto del PDF para preguntas aclaratorias.', error);
    }
  }

  return requestClarifyingQuestions(input, {
    projectTypeLabel: projectType?.name ?? input.projectTypeId,
    languageLabel: language?.nativeName || language?.name || input.languageId,
    pdfText,
  });
}

export async function generateClarifyingQuestionsForProject(input: {
  projectId: string;
  pdfText?: string | null;
  traceId?: string;
}) {
  const context = await projectRepo.findProjectInitialDataContext(input.projectId);

  if (!context) {
    throw new Error('No se encontrÃ³ el proyecto para generar preguntas aclaratorias.');
  }

  logInitialDataAi('ai.clarifying.context_ready', {
    traceId: input.traceId ?? null,
    projectId: input.projectId,
    objectives: context.objectives.length,
    includedScope: context.scopeIncluded.length,
    roles: context.roles.length,
    stakeholders: context.stakeholders.length,
    pdfTextChars: input.pdfText?.length ?? 0,
  });

  return requestClarifyingQuestions(
    {
      name: context.name,
      projectTypeId: context.projectType.id,
      languageId: context.language.id,
      description: context.description,
      problemStatement: context.problemStatement,
      objectives: context.objectives.map((item) => item.text),
      scopeIncluded: context.scopeIncluded.map((item) => item.description),
      scopeExcluded: context.scopeExcluded.map((item) => item.description),
      assumptions: context.assumptions.map((item) => item.text),
      dependencies: context.dependencies.map((item) => item.text),
      restrictions: context.restrictions.map((item) => item.text),
      roles: context.roles.map((role) => ({
        name: role.name,
        objective: role.objective,
      })),
      stakeholders: context.stakeholders.map((stakeholder) => ({
        name: stakeholder.name,
        description: stakeholder.description ?? '',
      })),
    },
    {
      projectTypeLabel: context.projectType.name,
      languageLabel: context.language.nativeName || context.language.name,
      pdfText: input.pdfText?.trim() || undefined,
    },
  );
}

export async function generateInitialProjectData(input: {
  projectId: string;
  pdfText?: string | null;
  traceId?: string;
  reportStage?: (stage: ProjectInitialDataStage) => Promise<void>;
}) {
  const traceId = input.traceId ?? `pid-${input.projectId.slice(0, 8)}-${Date.now().toString(36)}`;
  const contextStartedAtMs = Date.now();
  logInitialDataAi('ai.context.start', { traceId, projectId: input.projectId });
  await input.reportStage?.(ProjectInitialDataStage.BUILDING_CONTEXT);

  const context = await projectRepo.findProjectInitialDataContext(input.projectId);

  if (!context) {
    logInitialDataAi('ai.context.missing_project', {
      traceId,
      projectId: input.projectId,
      elapsedMs: elapsedMs(contextStartedAtMs),
    });
    throw new Error('No se encontrÃ³ el proyecto para generar la base inicial.');
  }

  logInitialDataAi('ai.context.done', {
    traceId,
    projectId: input.projectId,
    objectives: context.objectives.length,
    includedScope: context.scopeIncluded.length,
    excludedScope: context.scopeExcluded.length,
    assumptions: context.assumptions.length,
    dependencies: context.dependencies.length,
    restrictions: context.restrictions.length,
    roles: context.roles.length,
    stakeholders: context.stakeholders.length,
    clarifyingQuestions: context.clarifyingQuestions.length,
    categories: context.businessRequirementCategories.length,
    sourceTypes: context.requirementSourceTypes.length,
    elapsedMs: elapsedMs(contextStartedAtMs),
  });

  const prompt = buildInitialProjectDataPrompt({
    context,
    pdfText: input.pdfText,
  });
  const model = HIGH_TIER_AI_MODEL;
  logInitialDataAi('ai.prompt.ready', {
    traceId,
    projectId: input.projectId,
    promptChars: prompt.length,
    systemPromptChars: PROJECT_INITIAL_DATA_SYSTEM_PROMPT.length,
    pdfTextChars: input.pdfText?.length ?? 0,
    model: String(model),
  });

  const generateStartedAtMs = Date.now();

  try {
    await input.reportStage?.(ProjectInitialDataStage.GENERATING_INITIAL_DATA);
    logInitialDataAi('ai.model_request.start', {
      traceId,
      projectId: input.projectId,
      model: String(model),
      temperature: 0.25,
    });

    const result = await generateText({
      model,
      output: Output.object({
        schema: initialProjectDataGenerationSchema,
        name: 'project_initial_data',
      }),
      system: PROJECT_INITIAL_DATA_SYSTEM_PROMPT,
      prompt,
      temperature: 0.25,
    });

    logInitialDataAi('ai.model_request.done', {
      traceId,
      projectId: input.projectId,
      glossaryTerms: result.output.glossaryTerms.length,
      businessRequirements: result.output.businessRequirements.length,
      modules: result.output.modules.length,
      submodules: result.output.modules.reduce((total, module) => total + module.submodules.length, 0),
      requirements: result.output.requirements.length,
      acceptanceCriteria: result.output.requirements.reduce(
        (total, requirement) => total + requirement.acceptanceCriteria.length,
        0,
      ),
      elapsedMs: elapsedMs(generateStartedAtMs),
    });

    return result.output;
  } catch (error) {
    const validationIssues = summarizeValidationIssues(error);
    const generatedText = NoObjectGeneratedError.isInstance(error) ? error.text : undefined;

    logInitialDataAiError('ai.model_request.failed', error, {
      traceId,
      projectId: input.projectId,
      model: String(model),
      generatedTextChars: generatedText?.length ?? null,
      finishReason: NoObjectGeneratedError.isInstance(error) ? (error.finishReason ?? null) : null,
      validationIssues: validationIssues.slice(0, 30),
      elapsedMs: elapsedMs(generateStartedAtMs),
    });

    if (generatedText) {
      const repairStartedAtMs = Date.now();
      logInitialDataAi('ai.repair_request.start', {
        traceId,
        projectId: input.projectId,
        model: String(model),
        invalidOutputChars: generatedText.length,
        validationIssues: validationIssues.length,
      });

      try {
        const repaired = await generateText({
          model,
          output: Output.object({
            schema: initialProjectDataGenerationSchema,
            name: 'project_initial_data',
          }),
          system: PROJECT_INITIAL_DATA_SYSTEM_PROMPT,
          prompt: buildInitialProjectDataRepairPrompt({
            originalPrompt: prompt,
            invalidOutput: generatedText,
            validationIssues,
          }),
          temperature: 0.1,
        });

        logInitialDataAi('ai.repair_request.done', {
          traceId,
          projectId: input.projectId,
          glossaryTerms: repaired.output.glossaryTerms.length,
          businessRequirements: repaired.output.businessRequirements.length,
          modules: repaired.output.modules.length,
          submodules: repaired.output.modules.reduce((total, module) => total + module.submodules.length, 0),
          requirements: repaired.output.requirements.length,
          acceptanceCriteria: repaired.output.requirements.reduce(
            (total, requirement) => total + requirement.acceptanceCriteria.length,
            0,
          ),
          elapsedMs: elapsedMs(repairStartedAtMs),
        });

        return repaired.output;
      } catch (repairError) {
        const repairValidationIssues = summarizeValidationIssues(repairError);
        logInitialDataAiError('ai.repair_request.failed', repairError, {
          traceId,
          projectId: input.projectId,
          model: String(model),
          validationIssues: repairValidationIssues.slice(0, 30),
          elapsedMs: elapsedMs(repairStartedAtMs),
        });
        throw repairError;
      }
    }

    throw error;
  }
}

export async function suggestBusinessRequirementCategory(input: SuggestBusinessRequirementCategoryInput) {
  const catalogs = await projectRepo.findBusinessRequirementCatalogs(input.projectId);

  const result = await generateText({
    model: LOW_TIER_AI_MODEL,
    output: Output.object({
      schema: suggestBusinessRequirementCategoryResultSchema,
    }),
    system: BUSINESS_REQUIREMENT_CATEGORY_SYSTEM_PROMPT,
    prompt: buildBusinessRequirementCategoryPrompt(input, catalogs.categories),
    temperature: 0.2,
  });

  return result.output;
}

export async function generateRequirementShortTitle(input: {
  kind: 'businessRequirement' | 'requirement';
  description: string;
  type?: string | null;
  level?: string | null;
  moduleName?: string | null;
  justification?: string | null;
}) {
  const result = await generateText({
    model: LOW_TIER_AI_MODEL,
    output: Output.object({
      schema: requirementShortTitleResultSchema,
    }),
    system: REQUIREMENT_SHORT_TITLE_SYSTEM_PROMPT,
    prompt: buildRequirementShortTitlePrompt(input),
    temperature: 0.2,
  });

  return normalizeGeneratedRequirementShortTitle(result.output.title);
}

export async function streamRequirementShortTitle(
  input: {
    kind: 'businessRequirement' | 'requirement';
    description: string;
    type?: string | null;
    level?: string | null;
    moduleName?: string | null;
    justification?: string | null;
  },
  onDelta?: (chunk: { delta: string; title: string }) => void | Promise<void>,
  options: { signal?: AbortSignal } = {},
) {
  const result = streamText({
    model: LOW_TIER_AI_MODEL,
    system: REQUIREMENT_SHORT_TITLE_TEXT_SYSTEM_PROMPT,
    prompt: buildRequirementShortTitlePrompt(input),
    temperature: 0.2,
    abortSignal: options.signal,
  });

  let rawTitle = '';

  for await (const delta of result.textStream) {
    rawTitle += delta;
    await onDelta?.({
      delta,
      title: normalizeGeneratedRequirementShortTitle(rawTitle),
    });
  }

  return normalizeGeneratedRequirementShortTitle(rawTitle);
}

export async function classifyRequirementType(input: {
  description: string;
  level?: string | null;
  moduleName?: string | null;
  moduleDescription?: string | null;
  justification?: string | null;
}) {
  const result = await generateText({
    model: LOW_TIER_AI_MODEL,
    output: Output.object({
      schema: requirementTypeClassificationResultSchema,
    }),
    system: REQUIREMENT_TYPE_CLASSIFICATION_SYSTEM_PROMPT,
    prompt: buildRequirementTypeClassificationPrompt(input),
    temperature: 0.1,
  });

  return result.output;
}

export async function analyzeBusinessRequirementQuality(input: { projectId: string; businessRequirementId: string }) {
  const requirement = await projectRepo.findBusinessRequirementQualityContextById(
    input.projectId,
    input.businessRequirementId,
  );

  const result = await generateText({
    model: MEDIUM_TIER_AI_MODEL,
    output: Output.object({
      schema: businessRequirementQualityAnalysisResultSchema,
    }),
    system: BUSINESS_REQUIREMENT_QUALITY_SYSTEM_PROMPT,
    prompt: buildBusinessRequirementQualityPrompt(requirement),
    temperature: 0.2,
  });

  return result.output;
}

export async function analyzeRequirementQuality(input: { projectId: string; requirementId: string }) {
  const requirement = await projectRepo.findRequirementQualityContextById(input.projectId, input.requirementId);

  const result = await generateText({
    model: MEDIUM_TIER_AI_MODEL,
    output: Output.object({
      schema: requirementQualityAnalysisResultSchema,
    }),
    system: REQUIREMENT_QUALITY_SYSTEM_PROMPT,
    prompt: buildRequirementQualityPrompt(requirement),
    temperature: 0.2,
  });

  return result.output;
}

export async function suggestRequirementCorrection(input: { projectId: string; requirementId: string }) {
  const requirement = await projectRepo.findRequirementQualityContextById(input.projectId, input.requirementId);

  const result = await generateText({
    model: MEDIUM_TIER_AI_MODEL,
    output: Output.object({
      schema: requirementCorrectionSuggestionSchema,
    }),
    system: REQUIREMENT_CORRECTION_SYSTEM_PROMPT,
    prompt: buildRequirementCorrectionPrompt(requirement),
    temperature: 0.2,
  });

  return result.output;
}

export async function suggestRequirementStructure(input: { projectId: string; requirementId: string }) {
  const context = await projectRepo.findRequirementStructureSuggestionContextById(input.projectId, input.requirementId);

  const result = await generateText({
    model: LOW_TIER_AI_MODEL,
    output: Output.object({
      schema: requirementStructureSuggestionsResultSchema,
    }),
    system: REQUIREMENT_STRUCTURE_SUGGESTIONS_SYSTEM_PROMPT,
    prompt: buildRequirementStructureSuggestionsPrompt(context),
    temperature: 0.2,
  });

  return result.output;
}

export async function analyzeProjectRequirementSetQuality(input: {
  projectId: string;
  scopeType?: RequirementSetQualityScopeType;
  moduleId?: string | null;
}) {
  const [project, businessWorkspace, modulesWorkspace] = await Promise.all([
    projectRepo.findById(input.projectId),
    projectRepo.findBusinessRequirementsWorkspaceByProjectId(input.projectId),
    projectRepo.findModulesWorkspaceByProjectId(input.projectId),
  ]);

  if (!project) {
    throw new Error('No se encontró el proyecto para analizar el conjunto.');
  }

  const scopeType = input.scopeType ?? RequirementSetQualityScopeType.PROJECT;
  const module = input.moduleId ? modulesWorkspace.modules.find((item) => item.id === input.moduleId) : null;
  const scopedModuleIds =
    scopeType === RequirementSetQualityScopeType.MODULE && module
      ? new Set([module.id, ...module.childIds])
      : new Set<string>();
  const requirements =
    scopeType === RequirementSetQualityScopeType.PROJECT
      ? modulesWorkspace.requirements
      : scopeType === RequirementSetQualityScopeType.MODULE
        ? modulesWorkspace.requirements.filter((requirement) => scopedModuleIds.has(requirement.moduleId))
        : [];
  const businessRequirements =
    scopeType === RequirementSetQualityScopeType.MODULE
      ? businessWorkspace.businessRequirements.filter((businessRequirement) =>
          requirements.some((requirement) => requirement.derivedFromBusinessRequirementId === businessRequirement.id),
        )
      : businessWorkspace.businessRequirements;
  const scopeLabel =
    scopeType === RequirementSetQualityScopeType.PROJECT
      ? 'Complete project requirement set'
      : scopeType === RequirementSetQualityScopeType.BUSINESS_REQUIREMENTS
        ? 'Business requirements subset'
        : `Module subset: ${module?.name ?? input.moduleId}`;
  const scopeInstruction =
    scopeType === RequirementSetQualityScopeType.PROJECT
      ? 'Evaluate the complete project requirement set: business requirements plus all system requirements.'
      : scopeType === RequirementSetQualityScopeType.BUSINESS_REQUIREMENTS
        ? 'Evaluate the business requirement subset only. Do not evaluate system requirements as part of this scope.'
        : 'Evaluate the selected module/submodule subset only. Business requirements are included as traceability context for requirements in this module.';

  const result = await generateText({
    model: LOW_TIER_AI_MODEL,
    output: Output.object({
      schema: requirementSetQualityAnalysisResultSchema,
    }),
    system: REQUIREMENT_SET_QUALITY_SYSTEM_PROMPT,
    prompt: buildRequirementSetQualityPrompt({
      projectName: project.name,
      scopeLabel,
      scopeInstruction,
      businessRequirements,
      requirements,
    }),
    temperature: 0.2,
  });

  return result.output;
}

export async function askBusinessRequirementsAssistant(input: AskBusinessRequirementsAssistantInput) {
  const [project, businessWorkspace, catalogs] = await Promise.all([
    projectRepo.findById(input.projectId),
    projectRepo.findBusinessRequirementsWorkspaceByProjectId(input.projectId),
    projectRepo.findBusinessRequirementCatalogs(input.projectId),
  ]);

  if (!project) {
    throw new Error('No se encontró el proyecto para el asistente.');
  }

  const selectedRequirement = input.selectedBusinessRequirementId
    ? businessWorkspace.businessRequirements.find(
        (requirement) => requirement.id === input.selectedBusinessRequirementId,
      )
    : null;

  const result = await generateText({
    model: LOW_TIER_AI_MODEL,
    output: Output.object({
      schema: businessRequirementsAssistantResponseSchema,
    }),
    system: BUSINESS_REQUIREMENTS_ASSISTANT_SYSTEM_PROMPT,
    prompt: buildBusinessRequirementsAssistantPrompt({
      projectName: project.name,
      prompt: input.prompt,
      selectedRequirementSummary: selectedRequirement
        ? `${selectedRequirement.code}: ${selectedRequirement.title ?? 'Sin título'} | ${selectedRequirement.description}`
        : undefined,
      businessRequirements: businessWorkspace.businessRequirements,
      categories: catalogs.categories,
      sourceTypes: catalogs.sourceTypes,
      scopeAreas: catalogs.scopeAreas,
    }),
    temperature: 0.3,
  });

  return result.output;
}
