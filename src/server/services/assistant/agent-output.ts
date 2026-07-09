import type { AssistantAgentOutput } from '#/server/schemas/assistant.schema';
import type { ProjectSnapshot } from './snapshot';

type NormalizeAgentOutputOptions = {
  snapshot?: ProjectSnapshot;
};

function asRecord(value: unknown) {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function stripNullProperties(value: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== null));
}

function isKnownEntityId(snapshot: ProjectSnapshot | undefined, value: string) {
  if (!snapshot) {
    return false;
  }

  return (
    snapshot.modules.some((module) => module.id === value) ||
    snapshot.requirements.some((requirement) => requirement.id === value) ||
    snapshot.businessRequirements.some((requirement) => requirement.id === value) ||
    snapshot.roles.some((role) => role.id === value) ||
    snapshot.glossary.some((term) => term.id === value)
  );
}

/** True if value looks like a persisted entity id (CUID/CUID2-style) or is present in the snapshot. */
function isCuidLike(value: unknown, snapshot?: ProjectSnapshot) {
  if (typeof value !== 'string' || value.length < 20) {
    return false;
  }

  if (snapshot && isKnownEntityId(snapshot, value)) {
    return true;
  }

  // CUID1 often starts with 'c'; CUID2 is base36-like. Allow alphanum without spaces.
  return /^[a-z][0-9a-z]{15,}$/i.test(value);
}

function normalizeReference(value: string) {
  return value
    .trim()
    .toLocaleLowerCase('es-MX')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function resolveBusinessRequirementReference(value: string, snapshot: ProjectSnapshot | undefined) {
  if (isCuidLike(value, snapshot)) {
    return value;
  }

  if (!snapshot) {
    return null;
  }

  const normalizedValue = normalizeReference(value);
  const exactMatch = snapshot.businessRequirements.find((requirement) => {
    const title = requirement.title ?? '';
    return [requirement.id, requirement.code, title, `${requirement.code}: ${title}`]
      .map(normalizeReference)
      .includes(normalizedValue);
  });

  if (exactMatch) {
    return exactMatch.id;
  }

  const codeMatches = snapshot.businessRequirements.filter((requirement) => {
    const normalizedCode = normalizeReference(requirement.code);
    return (
      normalizedValue === normalizedCode ||
      normalizedValue.startsWith(`${normalizedCode} `) ||
      normalizedValue.startsWith(`${normalizedCode}:`) ||
      normalizedValue.startsWith(`${normalizedCode}-`)
    );
  });

  return codeMatches.length === 1 ? (codeMatches[0]?.id ?? null) : null;
}

function resolveRequirementReference(value: string, snapshot: ProjectSnapshot | undefined) {
  if (isCuidLike(value, snapshot)) {
    return value;
  }

  if (!snapshot) {
    return null;
  }

  const normalizedValue = normalizeReference(value);
  const exactMatch = snapshot.requirements.find((requirement) => {
    const title = requirement.title;
    return [requirement.id, requirement.code, title, `${requirement.code}: ${title}`]
      .map(normalizeReference)
      .includes(normalizedValue);
  });

  if (exactMatch) {
    return exactMatch.id;
  }

  const codeMatches = snapshot.requirements.filter((requirement) => {
    const normalizedCode = normalizeReference(requirement.code);
    return (
      normalizedValue === normalizedCode ||
      normalizedValue.startsWith(`${normalizedCode} `) ||
      normalizedValue.startsWith(`${normalizedCode}:`) ||
      normalizedValue.startsWith(`${normalizedCode}-`)
    );
  });

  return codeMatches.length === 1 ? (codeMatches[0]?.id ?? null) : null;
}

function normalizeRequirementInputReferences(input: unknown, options: NormalizeAgentOutputOptions) {
  const normalizedInput = stripNullProperties(asRecord(input));
  const derivedFromBusinessRequirementId = normalizedInput.derivedFromBusinessRequirementId;
  const derivedFromRequirementId = normalizedInput.derivedFromRequirementId;

  if (typeof derivedFromBusinessRequirementId === 'string' && derivedFromBusinessRequirementId.trim().length > 0) {
    normalizedInput.derivedFromBusinessRequirementId = resolveBusinessRequirementReference(
      derivedFromBusinessRequirementId,
      options.snapshot,
    );
  }

  if (typeof derivedFromRequirementId === 'string' && derivedFromRequirementId.trim().length > 0) {
    normalizedInput.derivedFromRequirementId = resolveRequirementReference(derivedFromRequirementId, options.snapshot);
  }

  return normalizedInput;
}

function moveTempReference(
  operation: Record<string, unknown>,
  idKey: string,
  tempIdKey: string,
  options: NormalizeAgentOutputOptions,
) {
  const idValue = operation[idKey];

  if (typeof idValue !== 'string' || idValue.length === 0 || isCuidLike(idValue, options.snapshot)) {
    return;
  }

  if (operation[tempIdKey] == null || operation[tempIdKey] === '') {
    operation[tempIdKey] = idValue;
  }

  delete operation[idKey];
}

export function normalizeAgentOperation(operation: unknown, options: NormalizeAgentOutputOptions = {}) {
  if (!operation || typeof operation !== 'object' || Array.isArray(operation)) {
    return operation;
  }

  const record = operation as Record<string, unknown>;
  const normalized = stripNullProperties(record);

  if (normalized.type === 'module.create') {
    moveTempReference(normalized, 'parentId', 'parentTempId', options);
  }

  if (normalized.type === 'module.update') {
    moveTempReference(normalized, 'parentId', 'parentTempId', options);
  }

  if (normalized.type === 'requirement.create') {
    moveTempReference(normalized, 'moduleId', 'moduleTempId', options);
    normalized.input = normalizeRequirementInputReferences(record.input, options);
  }

  if (record.type === 'requirement.update') {
    moveTempReference(normalized, 'moduleId', 'moduleTempId', options);
    normalized.input = normalizeRequirementInputReferences(record.input, options);
  }

  if (record.type === 'requirementRelation.create') {
    for (const [idKey, tempIdKey] of [
      ['sourceRequirementId', 'sourceRequirementTempId'],
      ['targetRequirementId', 'targetRequirementTempId'],
    ] as const) {
      const idValue = normalized[idKey];

      if (typeof idValue === 'string' && idValue.length > 0 && !isCuidLike(idValue, options.snapshot)) {
        const resolvedRequirementId = resolveRequirementReference(idValue, options.snapshot);

        if (resolvedRequirementId) {
          normalized[idKey] = resolvedRequirementId;
          delete normalized[tempIdKey];
          continue;
        }
      }

      moveTempReference(normalized, idKey, tempIdKey, options);
    }
  }

  if (record.type === 'businessRequirement.update') {
    normalized.input = stripNullProperties(asRecord(record.input));
  }

  return normalized;
}

function isNoopOperation(operation: unknown) {
  if (!operation || typeof operation !== 'object' || Array.isArray(operation)) {
    return false;
  }

  const record = operation as Record<string, unknown>;

  if (record.type === 'module.update') {
    return (
      !record.name &&
      record.description === undefined &&
      record.parentId === undefined &&
      record.parentTempId === undefined
    );
  }

  if (record.type === 'requirement.update') {
    return !record.moduleId && !record.moduleTempId && Object.keys(asRecord(record.input)).length === 0;
  }

  if (record.type === 'businessRequirement.update') {
    return Object.keys(asRecord(record.input)).length === 0;
  }

  return false;
}

export function normalizeAgentOutput(output: AssistantAgentOutput, options: NormalizeAgentOutputOptions = {}) {
  return {
    message: output.message,
    proposal: output.proposal
      ? {
          title: output.proposal.title,
          summary: output.proposal.summary,
          changes: output.proposal.changes
            .map((change) => ({
              title: change.title,
              summary: change.summary,
              operation: normalizeAgentOperation(change.operation, options),
            }))
            .filter((change) => !isNoopOperation(change.operation)),
        }
      : null,
    clarification: output.clarification,
  };
}
