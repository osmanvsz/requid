export type RequirementHistorySource = 'MANUAL' | 'SYSTEM' | 'ASSISTANT';

export type RequirementHistoryFieldDiff = {
  key: string;
  label: string;
  before: unknown;
  after: unknown;
};

export type RequirementHistoryAcceptanceCriterionSnapshot = {
  code: string | null;
  text: string;
};

export type RequirementHistorySnapshot = {
  code: string | null;
  version: number | null;
  title: string | null;
  description: string;
  moduleId: string | null;
  type: string | null;
  level: string | null;
  priority: string | null;
  risk: string | null;
  difficulty: string | null;
  state: string | null;
  derivedFromBusinessRequirementId: string | null;
  derivedFromBusinessRequirementCode: string | null;
  derivedFromBusinessRequirementTitle: string | null;
  derivedFromRequirementId: string | null;
  derivedFromRequirementCode: string | null;
  derivedFromRequirementTitle: string | null;
  justification: string;
  acceptanceCriteria: RequirementHistoryAcceptanceCriterionSnapshot[];
};

export type RequirementHistoryRecord = {
  id: string;
  source: RequirementHistorySource;
  operationType: string;
  title: string;
  summary: string;
  actorName: string | null;
  createdAt: string;
  before: unknown | null;
  after: unknown | null;
  changedFields: string[];
  fieldDiffs: RequirementHistoryFieldDiff[];
  snapshot: RequirementHistorySnapshot | null;
};

export const requirementHistoryFieldLabels: Record<string, string> = {
  code: 'Codigo',
  title: 'Titulo',
  description: 'Texto',
  text: 'Texto',
  moduleId: 'Submodulo',
  moduleName: 'Submodulo',
  type: 'Tipo',
  level: 'Nivel',
  priority: 'Prioridad',
  risk: 'Riesgo',
  difficulty: 'Dificultad',
  state: 'Estado',
  status: 'Estado',
  derivedFromBusinessRequirementId: 'Deriva de',
  derivedFromBusinessRequirementCode: 'Deriva de',
  derivedFromBusinessRequirementTitle: 'Deriva de (titulo)',
  derivedFromRequirementId: 'Deriva de requerimiento',
  derivedFromRequirementCode: 'Deriva de requerimiento',
  derivedFromRequirementTitle: 'Deriva de requerimiento (titulo)',
  justification: 'Justificacion',
  acceptanceCriteria: 'Criterios de aceptacion',
  criterionCode: 'Criterio',
  criterionText: 'Texto del criterio',
};

export const requirementHistoryComparableFields = [
  'title',
  'description',
  'moduleName',
  'type',
  'level',
  'priority',
  'risk',
  'difficulty',
  'state',
  'derivedFromBusinessRequirementCode',
  'derivedFromBusinessRequirementTitle',
  'derivedFromBusinessRequirementId',
  'derivedFromRequirementCode',
  'derivedFromRequirementTitle',
  'derivedFromRequirementId',
  'justification',
] as const;

export const acceptanceCriterionHistoryComparableFields = ['criterionCode', 'criterionText'] as const;

export function asHistoryRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function stringValue(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function nullableStringValue(value: unknown) {
  return typeof value === 'string' ? value.trim() || null : null;
}

function numberValue(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function getRecordString(record: Record<string, unknown> | null, key: string) {
  return record ? stringValue(record[key]) : null;
}

function getRecordNullableString(record: Record<string, unknown> | null, key: string) {
  return record ? nullableStringValue(record[key]) : null;
}

function hasRecordKey(record: Record<string, unknown> | null, key: string) {
  return record ? Object.prototype.hasOwnProperty.call(record, key) : false;
}

function getRecordNullableStringWithFallback(
  record: Record<string, unknown> | null,
  key: string,
  fallback: string | null = null,
) {
  return hasRecordKey(record, key) ? nullableStringValue(record?.[key]) : fallback;
}

function getRecordStringWithFallback(record: Record<string, unknown> | null, key: string, fallback = '') {
  if (!hasRecordKey(record, key)) {
    return fallback;
  }

  const value = record?.[key];
  return typeof value === 'string' ? value : '';
}

function getRecordNumberWithFallback(
  record: Record<string, unknown> | null,
  key: string,
  fallback: number | null = null,
) {
  return hasRecordKey(record, key) ? numberValue(record?.[key]) : fallback;
}

function normalizeAcceptanceCriterionSnapshot(value: unknown): RequirementHistoryAcceptanceCriterionSnapshot | null {
  if (typeof value === 'string') {
    const [maybeCode, ...textParts] = value.split(':');
    const text = textParts.join(':').trim();

    return {
      code: textParts.length > 0 ? maybeCode.trim() || null : null,
      text: text || value.trim(),
    };
  }

  const record = asHistoryRecord(value);
  if (!record) {
    return null;
  }

  const text =
    typeof record.text === 'string'
      ? record.text
      : typeof record.criterionText === 'string'
        ? record.criterionText
        : null;
  if (text == null) {
    return null;
  }

  return {
    code: nullableStringValue(record.code) ?? nullableStringValue(record.criterionCode),
    text,
  };
}

function normalizeAcceptanceCriteriaSnapshot(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((criterion) => normalizeAcceptanceCriterionSnapshot(criterion))
    .filter((criterion): criterion is RequirementHistoryAcceptanceCriterionSnapshot => criterion != null);
}

export function getRequirementHistorySnapshot(
  value: unknown,
  fallback: RequirementHistorySnapshot | null = null,
): RequirementHistorySnapshot | null {
  const record = asHistoryRecord(value);

  if (!record) {
    return fallback;
  }

  const inputRecord = asHistoryRecord(record.input);
  const contentRecord = inputRecord ?? record;
  const description = getRecordString(contentRecord, 'description') ?? fallback?.description;

  if (!description) {
    return fallback;
  }

  const acceptanceCriteria = normalizeAcceptanceCriteriaSnapshot(
    contentRecord.acceptanceCriteria ?? record.acceptanceCriteria,
  );

  return {
    code: getRecordNullableStringWithFallback(record, 'code', fallback?.code ?? null),
    version: getRecordNumberWithFallback(record, 'version', fallback?.version ?? null),
    title: getRecordNullableStringWithFallback(contentRecord, 'title', fallback?.title ?? null),
    description,
    moduleId: getRecordNullableStringWithFallback(record, 'moduleId', fallback?.moduleId ?? null),
    type: getRecordNullableStringWithFallback(contentRecord, 'type', fallback?.type ?? null),
    level: getRecordNullableStringWithFallback(contentRecord, 'level', fallback?.level ?? null),
    priority: getRecordNullableStringWithFallback(contentRecord, 'priority', fallback?.priority ?? null),
    risk: getRecordNullableStringWithFallback(contentRecord, 'risk', fallback?.risk ?? null),
    difficulty: getRecordNullableStringWithFallback(contentRecord, 'difficulty', fallback?.difficulty ?? null),
    state: hasRecordKey(contentRecord, 'state')
      ? getRecordNullableString(contentRecord, 'state')
      : getRecordNullableStringWithFallback(contentRecord, 'status', fallback?.state ?? null),
    derivedFromBusinessRequirementId: getRecordNullableStringWithFallback(
      contentRecord,
      'derivedFromBusinessRequirementId',
      fallback?.derivedFromBusinessRequirementId ?? null,
    ),
    derivedFromBusinessRequirementCode: getRecordNullableStringWithFallback(
      contentRecord,
      'derivedFromBusinessRequirementCode',
      fallback?.derivedFromBusinessRequirementCode ?? null,
    ),
    derivedFromBusinessRequirementTitle: getRecordNullableStringWithFallback(
      contentRecord,
      'derivedFromBusinessRequirementTitle',
      fallback?.derivedFromBusinessRequirementTitle ?? null,
    ),
    derivedFromRequirementId: getRecordNullableStringWithFallback(
      contentRecord,
      'derivedFromRequirementId',
      fallback?.derivedFromRequirementId ?? null,
    ),
    derivedFromRequirementCode: getRecordNullableStringWithFallback(
      contentRecord,
      'derivedFromRequirementCode',
      fallback?.derivedFromRequirementCode ?? null,
    ),
    derivedFromRequirementTitle: getRecordNullableStringWithFallback(
      contentRecord,
      'derivedFromRequirementTitle',
      fallback?.derivedFromRequirementTitle ?? null,
    ),
    justification: getRecordStringWithFallback(contentRecord, 'justification', fallback?.justification ?? ''),
    acceptanceCriteria: acceptanceCriteria.length > 0 ? acceptanceCriteria : (fallback?.acceptanceCriteria ?? []),
  };
}

export function isSameHistoryValue(before: unknown, after: unknown) {
  if (Object.is(before, after)) {
    return true;
  }

  if (before == null || after == null) {
    return before === after;
  }

  if (typeof before !== 'object' || typeof after !== 'object') {
    return before === after;
  }

  try {
    return JSON.stringify(before) === JSON.stringify(after);
  } catch {
    return false;
  }
}

export function buildRequirementHistoryFieldDiffs(
  before: unknown,
  after: unknown,
  preferredFields?: readonly string[],
): RequirementHistoryFieldDiff[] {
  const beforeRecord = asHistoryRecord(before);
  const afterRecord = asHistoryRecord(after);

  if (!beforeRecord && !afterRecord) {
    return [];
  }

  const keys =
    preferredFields && preferredFields.length > 0
      ? preferredFields
      : Array.from(new Set([...Object.keys(beforeRecord ?? {}), ...Object.keys(afterRecord ?? {})]));

  return keys
    .map((key) => ({
      key,
      label: requirementHistoryFieldLabels[key] ?? key,
      before: beforeRecord ? beforeRecord[key] : null,
      after: afterRecord ? afterRecord[key] : null,
    }))
    .filter((row) => !isSameHistoryValue(row.before, row.after));
}

export function summarizeRequirementHistoryDiffs(diffs: RequirementHistoryFieldDiff[]) {
  if (diffs.length === 0) {
    return 'Sin diferencias comparables.';
  }

  if (diffs.length === 1) {
    const [diff] = diffs;
    return `Cambio en ${diff.label}.`;
  }

  const labels = diffs.slice(0, 3).map((diff) => diff.label);
  const suffix = diffs.length > 3 ? ` y ${diffs.length - 3} mas` : '';
  return `Cambios en ${labels.join(', ')}${suffix}.`;
}

export function valueToHistoryText(value: unknown): string {
  if (value == null) return 'Sin valor';
  if (typeof value === 'string') return value.trim() || 'Sin valor';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.length > 0 ? value.map(valueToHistoryText).join(', ') : 'Sin elementos';
  return JSON.stringify(value, null, 2);
}
