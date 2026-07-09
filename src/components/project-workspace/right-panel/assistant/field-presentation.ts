import type { AssistantProposalChange } from './types';
import { asRecord, valueToText } from './utils';
import {
  requirementDifficultyCodeToLabel,
  requirementLevelCodeToLabel,
  requirementPriorityCodeToLabel,
  requirementRelationTypeCodeToLabel,
  requirementRiskCodeToLabel,
  requirementStateCodeToLabel,
  requirementTypeCodeToLabel,
} from '#/lib/requirements';

export type ProposalLabelResolver = {
  moduleName: (id: string) => string | null;
  requirementName: (id: string) => string | null;
  businessRequirementName: (id: string) => string | null;
  categoryName: (id: string) => string | null;
  sourceTypeName: (id: string) => string | null;
  projectTypeName: (id: string) => string | null;
  glossaryTermName: (id: string) => string | null;
  businessRequirementStateLabel: (code: string | null | undefined) => string | null;
};

export type OperationKind = 'create' | 'update' | 'delete' | 'rename' | 'reevaluate';

export type FieldDisplayMode = 'inline' | 'block';

export type MeaningfulDiffRow = {
  key: string;
  label: string;
  beforeText: string;
  afterText: string;
  beforeRaw: unknown;
  afterRaw: unknown;
  mode: FieldDisplayMode;
};

export type SnapshotRow = {
  key: string;
  label: string;
  text: string;
  mode: FieldDisplayMode;
};

const INTERNAL_REF = '(referencia interna)';

const OVERVIEW_LIST_LABELS: Record<string, string> = {
  objectives: 'Objetivos',
  assumptions: 'Supuestos',
  dependencies: 'Dependencias',
  restrictions: 'Restricciones',
  scopeIncluded: 'Alcance incluido',
  scopeExcluded: 'Alcance excluido',
  stakeholders: 'Interesados',
};

function getOperationRecord(change: AssistantProposalChange) {
  return asRecord(change.operation) ?? {};
}

export function getOperationType(change: AssistantProposalChange): string {
  const op = getOperationRecord(change);
  return typeof op.type === 'string' ? op.type : change.operationType;
}

export function getOperationKind(operationType: string): OperationKind {
  if (operationType === 'project.rename') return 'rename';
  if (operationType === 'quality.reevaluate') return 'reevaluate';
  if (operationType.endsWith('.create')) return 'create';
  if (operationType.endsWith('.delete')) return 'delete';
  return 'update';
}

function isDeepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a == null || b == null) return a === b;
  if (typeof a !== 'object' || typeof b !== 'object') return a === b;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function normalizeRequirementShape(record: Record<string, unknown>): Record<string, unknown> {
  const next = { ...record };
  if ('state' in next && !('status' in next)) {
    next.status = next.state;
    delete next.state;
  }
  if ('parentRequirementId' in next && !('derivedFromRequirementId' in next)) {
    next.derivedFromRequirementId = next.parentRequirementId;
    delete next.parentRequirementId;
  }
  return next;
}

function resolveId(_resolver: ProposalLabelResolver, id: unknown, fn: (s: string) => string | null) {
  if (typeof id !== 'string' || !id.trim()) return null;
  const resolved = fn(id);
  return resolved && resolved.trim().length > 0 ? resolved : null;
}

function formatAcceptanceCriteriaList(value: unknown, _r: ProposalLabelResolver): string {
  if (!Array.isArray(value)) return valueToText(value);
  if (value.length === 0) return 'Sin criterios';
  return value
    .map((item) => {
      if (item && typeof item === 'object' && 'text' in item) {
        const r = item as Record<string, unknown>;
        const code = typeof r.code === 'string' ? r.code : '';
        const text = typeof r.text === 'string' ? r.text : '';
        return code ? `• ${code}: ${text}` : `• ${text}`;
      }
      return `• ${valueToText(item)}`;
    })
    .join('\n');
}

function formatStringList(value: unknown): string {
  if (!Array.isArray(value)) return valueToText(value);
  if (value.length === 0) return 'Sin elementos';
  return value.map((item, index) => `${index + 1}. ${valueToText(item)}`).join('\n');
}

type FieldFormatter = (value: unknown, resolver: ProposalLabelResolver) => string;

function brPriorityLabel(value: unknown, _r: ProposalLabelResolver): string {
  if (value == null || value === '') return 'Sin valor';
  return requirementPriorityCodeToLabel(String(value));
}

function brRiskLabel(value: unknown, _r: ProposalLabelResolver): string {
  if (value == null || value === '') return 'Sin valor';
  return requirementRiskCodeToLabel(String(value));
}

const FIELD_CONFIG: Record<
  string,
  Record<string, { label: string; mode: FieldDisplayMode; format?: FieldFormatter }>
> = {
  requirement: {
    title: { label: 'Título', mode: 'block' },
    description: { label: 'Descripción', mode: 'block' },
    justification: { label: 'Justificación', mode: 'block' },
    acceptanceCriteria: {
      label: 'Criterios de aceptación',
      mode: 'block',
      format: formatAcceptanceCriteriaList,
    },
    type: {
      label: 'Tipo',
      mode: 'inline',
      format: (v, _r) => requirementTypeCodeToLabel(v == null ? undefined : String(v)),
    },
    level: {
      label: 'Nivel',
      mode: 'inline',
      format: (v, _r) => requirementLevelCodeToLabel(v == null ? undefined : String(v)),
    },
    priority: {
      label: 'Prioridad',
      mode: 'inline',
      format: (v, _r) => requirementPriorityCodeToLabel(v == null ? undefined : String(v)),
    },
    risk: {
      label: 'Riesgo',
      mode: 'inline',
      format: (v, _r) => requirementRiskCodeToLabel(v == null ? undefined : String(v)),
    },
    difficulty: {
      label: 'Dificultad',
      mode: 'inline',
      format: (v, _r) => requirementDifficultyCodeToLabel(v == null ? undefined : String(v)),
    },
    status: {
      label: 'Estado',
      mode: 'inline',
      format: (v, _r) => requirementStateCodeToLabel(v == null ? undefined : String(v)),
    },
    moduleId: {
      label: 'Submódulo',
      mode: 'inline',
      format: (v, r) => resolveId(r, v, (id) => r.moduleName(id)) ?? INTERNAL_REF,
    },
    parentModuleId: {
      label: 'Módulo padre',
      mode: 'inline',
      format: (v, r) => resolveId(r, v, (id) => r.moduleName(id)) ?? INTERNAL_REF,
    },
    derivedFromBusinessRequirementId: {
      label: 'Derivado de req. de negocio',
      mode: 'inline',
      format: (v, r) =>
        v == null || v === '' ? 'Sin origen' : (resolveId(r, v, (id) => r.businessRequirementName(id)) ?? INTERNAL_REF),
    },
    derivedFromRequirementId: {
      label: 'Derivado de requerimiento',
      mode: 'inline',
      format: (v, r) =>
        v == null || v === '' ? 'Sin origen' : (resolveId(r, v, (id) => r.requirementName(id)) ?? INTERNAL_REF),
    },
  },
  businessRequirement: {
    title: { label: 'Título', mode: 'block' },
    description: { label: 'Descripción', mode: 'block' },
    priority: { label: 'Prioridad', mode: 'inline', format: brPriorityLabel },
    risk: { label: 'Riesgo', mode: 'inline', format: brRiskLabel },
    state: {
      label: 'Estado',
      mode: 'inline',
      format: (v, r) =>
        (r.businessRequirementStateLabel(v == null ? undefined : String(v)) ?? null) ||
        requirementStateCodeToLabel(String(v)),
    },
    categoryId: {
      label: 'Categoría',
      mode: 'inline',
      format: (v, r) => resolveId(r, v, (id) => r.categoryName(id)) ?? INTERNAL_REF,
    },
    sourceTypeId: {
      label: 'Fuente',
      mode: 'inline',
      format: (v, r) => resolveId(r, v, (id) => r.sourceTypeName(id)) ?? INTERNAL_REF,
    },
  },
  module: {
    name: { label: 'Nombre', mode: 'block' },
    description: { label: 'Descripción', mode: 'block' },
    parentId: {
      label: 'Módulo padre',
      mode: 'inline',
      format: (v, r) =>
        v == null || v === '' ? 'Módulo raíz' : (resolveId(r, v, (id) => r.moduleName(id)) ?? INTERNAL_REF),
    },
  },
  glossaryTerm: {
    term: { label: 'Término', mode: 'block' },
    definition: { label: 'Definición', mode: 'block' },
  },
  role: {
    name: { label: 'Nombre', mode: 'block' },
    objective: { label: 'Objetivo', mode: 'block' },
  },
  overview: {
    description: { label: 'Descripción breve', mode: 'block' },
    problemStatement: { label: 'Planteamiento del problema', mode: 'block' },
    projectTypeId: {
      label: 'Tipo de proyecto',
      mode: 'inline',
      format: (v, r) => resolveId(r, v, (id) => r.projectTypeName(id)) ?? INTERNAL_REF,
    },
    text: { label: 'Texto', mode: 'block' },
    name: { label: 'Nombre', mode: 'block' },
    list: {
      label: 'Lista',
      mode: 'inline',
      format: (v, _r) => {
        if (typeof v === 'string' && v in OVERVIEW_LIST_LABELS) {
          return OVERVIEW_LIST_LABELS[v];
        }
        return valueToText(v);
      },
    },
  },
  project: {
    name: { label: 'Nombre del proyecto', mode: 'block' },
  },
  acceptanceCriterion: {
    text: { label: 'Texto del criterio', mode: 'block' },
    code: { label: 'Código', mode: 'inline' },
  },
  requirementRelation: {
    type: {
      label: 'Tipo de relación',
      mode: 'inline',
      format: (v, _r) => requirementRelationTypeCodeToLabel(v == null ? undefined : String(v)),
    },
    sourceRequirementId: {
      label: 'Requerimiento origen',
      mode: 'inline',
      format: (v, r) => resolveId(r, v, (id) => r.requirementName(id)) ?? INTERNAL_REF,
    },
    targetRequirementId: {
      label: 'Requerimiento destino',
      mode: 'inline',
      format: (v, r) => resolveId(r, v, (id) => r.requirementName(id)) ?? INTERNAL_REF,
    },
    sourceRequirementTempId: {
      label: 'Requerimiento origen (temporal)',
      mode: 'inline',
      format: () => 'Nuevo requerimiento en esta propuesta',
    },
    targetRequirementTempId: {
      label: 'Requerimiento destino (temporal)',
      mode: 'inline',
      format: () => 'Nuevo requerimiento en esta propuesta',
    },
  },
};

const HIDDEN_FIELDS: Record<string, Set<string>> = {
  requirement: new Set([
    'id',
    'code',
    'version',
    'relations',
    'moduleTempId',
    'type',
    'tempId',
    'input',
    'acceptanceCriteria',
    'list',
    'itemId',
  ]),
  businessRequirement: new Set([
    'id',
    'code',
    'version',
    'categoryLabel',
    'sourceTypeLabel',
    'derivedRequirementSummaries',
    'type',
    'tempId',
    'input',
  ]),
  module: new Set(['id', 'childIds', 'requirementCount', 'type', 'tempId', 'parentTempId', 'moduleTempId']),
  glossaryTerm: new Set(['id', 'type']),
  role: new Set(['id', 'type']),
  overview: new Set(['id', 'sortOrder', 'type', 'itemId']),
  project: new Set(['type']),
  acceptanceCriterion: new Set(['id', 'type', 'requirementId', 'criterionId', 'moduleId', 'moduleTempId']),
  requirementRelation: new Set([
    'id',
    'direction',
    'relatedRequirementId',
    'relatedRequirementCode',
    'relatedRequirementTitle',
    'relatedRequirementDescription',
    'relationId',
  ]),
};

function getFieldConfig(entityType: string, key: string) {
  if (!(entityType in FIELD_CONFIG)) return undefined;
  const group = FIELD_CONFIG[entityType];
  if (!(key in group)) return undefined;
  return group[key];
}

function formatFieldValue(entityType: string, key: string, value: unknown, resolver: ProposalLabelResolver): string {
  const cfg = getFieldConfig(entityType, key);
  if (cfg && cfg.format) return cfg.format(value, resolver);
  return valueToText(value);
}

function getHiddenSet(entityType: string): Set<string> | undefined {
  if (!(entityType in HIDDEN_FIELDS)) return undefined;
  return HIDDEN_FIELDS[entityType];
}

function collectKeys(a: Record<string, unknown> | null, b: Record<string, unknown> | null) {
  return Array.from(new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]));
}

function extractModuleLocationTexts(
  beforeRec: Record<string, unknown> | null,
  afterRec: Record<string, unknown> | null,
  resolver: ProposalLabelResolver,
): { changed: boolean; beforeText: string; afterText: string } | null {
  const beforeId = typeof beforeRec?.moduleId === 'string' ? beforeRec.moduleId : null;
  const afterId = typeof afterRec?.moduleId === 'string' ? afterRec.moduleId : null;
  const afterTemp =
    typeof afterRec?.moduleTempId === 'string' && afterRec.moduleTempId.trim().length > 0
      ? afterRec.moduleTempId
      : null;

  const beforeText = beforeId ? (resolver.moduleName(beforeId) ?? INTERNAL_REF) : 'Sin submódulo';
  const afterText = afterTemp
    ? 'Nuevo submódulo (en esta propuesta)'
    : afterId
      ? (resolver.moduleName(afterId) ?? INTERNAL_REF)
      : 'Sin submódulo';

  if (beforeText === afterText) return null;
  return { changed: true, beforeText, afterText };
}

export function computeMeaningfulDiff(
  change: AssistantProposalChange,
  resolver: ProposalLabelResolver,
): MeaningfulDiffRow[] {
  const entityType = change.entityType;
  let beforeRec = asRecord(change.before);
  let afterRec = asRecord(change.after);

  if (entityType === 'requirement') {
    beforeRec = beforeRec ? normalizeRequirementShape(beforeRec) : null;
    afterRec = afterRec ? normalizeRequirementShape(afterRec) : null;
  }

  const keys = collectKeys(beforeRec, afterRec).filter((k) => !getHiddenSet(entityType)?.has(k));

  const rows: MeaningfulDiffRow[] = [];
  const skipKeys = new Set<string>();

  if (entityType === 'requirement' && getOperationType(change) === 'requirement.update') {
    const loc = extractModuleLocationTexts(beforeRec, afterRec, resolver);
    if (loc) {
      rows.push({
        key: '__moduleLocation',
        label: 'Ubicación (submódulo)',
        beforeText: loc.beforeText,
        afterText: loc.afterText,
        beforeRaw: beforeRec?.moduleId ?? null,
        afterRaw: afterRec?.moduleTempId ?? afterRec?.moduleId ?? null,
        mode: 'inline',
      });
      skipKeys.add('moduleId');
      skipKeys.add('moduleTempId');
      skipKeys.add('parentModuleId');
    }
  }

  for (const key of keys) {
    if (skipKeys.has(key)) continue;
    if (getHiddenSet(entityType)?.has(key)) continue;

    const beforeRaw = beforeRec ? beforeRec[key] : undefined;
    const afterRaw = afterRec ? afterRec[key] : undefined;

    if (isDeepEqual(beforeRaw, afterRaw)) continue;

    const cfg = getFieldConfig(entityType, key);
    if (!cfg) continue;

    rows.push({
      key,
      label: cfg.label,
      beforeText: formatFieldValue(entityType, key, beforeRaw, resolver),
      afterText: formatFieldValue(entityType, key, afterRaw, resolver),
      beforeRaw,
      afterRaw,
      mode: cfg.mode,
    });
  }

  return rows;
}

function flattenRequirementCreateOperation(
  record: Record<string, unknown>,
  resolver: ProposalLabelResolver,
): SnapshotRow[] {
  const input = asRecord(record.input);
  const rows: SnapshotRow[] = [];

  const moduleId = typeof record.moduleId === 'string' ? record.moduleId : null;
  const moduleTempId = typeof record.moduleTempId === 'string' ? record.moduleTempId : null;
  if (moduleId) {
    rows.push({
      key: 'moduleId',
      label: 'Submódulo',
      text: resolver.moduleName(moduleId) ?? INTERNAL_REF,
      mode: 'inline',
    });
  } else if (moduleTempId) {
    rows.push({
      key: 'moduleTempId',
      label: 'Submódulo',
      text: 'Nuevo submódulo (en esta propuesta)',
      mode: 'inline',
    });
  }

  if (input) {
    const inputFields: Array<[string, string, FieldDisplayMode]> = [
      ['title', 'Título', 'block'],
      ['description', 'Descripción', 'block'],
      ['justification', 'Justificación', 'block'],
      ['type', 'Tipo', 'inline'],
      ['level', 'Nivel', 'inline'],
      ['priority', 'Prioridad', 'inline'],
      ['risk', 'Riesgo', 'inline'],
      ['difficulty', 'Dificultad', 'inline'],
      ['status', 'Estado', 'inline'],
    ];
    for (const [k, label, mode] of inputFields) {
      if (!(k in input)) continue;
      const v = input[k];
      if (v == null || v === '') continue;
      const text = String(v);
      rows.push({ key: `input.${k}`, label, text, mode });
    }

    const dfb = input.derivedFromBusinessRequirementId;
    if (typeof dfb === 'string' && dfb) {
      rows.push({
        key: 'derivedFromBusinessRequirementId',
        label: 'Derivado de req. de negocio',
        text: resolver.businessRequirementName(dfb) ?? INTERNAL_REF,
        mode: 'inline',
      });
    }
    const dfr = input.derivedFromRequirementId;
    if (typeof dfr === 'string' && dfr) {
      rows.push({
        key: 'derivedFromRequirementId',
        label: 'Derivado de requerimiento',
        text: resolver.requirementName(dfr) ?? INTERNAL_REF,
        mode: 'inline',
      });
    }
  }

  if (Array.isArray(record.acceptanceCriteria) && record.acceptanceCriteria.length > 0) {
    rows.push({
      key: 'acceptanceCriteria',
      label: 'Criterios de aceptación (nuevos)',
      text: formatStringList(record.acceptanceCriteria),
      mode: 'block',
    });
  }

  return rows;
}

export function buildSnapshotRows(
  change: AssistantProposalChange,
  side: 'before' | 'after',
  resolver: ProposalLabelResolver,
): SnapshotRow[] {
  const opType = getOperationType(change);
  const raw = side === 'after' ? change.after : change.before;
  const record = asRecord(raw);

  if (!record) return [];

  if (opType === 'requirement.create' && side === 'after') {
    return flattenRequirementCreateOperation(record, resolver);
  }

  if (opType === 'acceptanceCriterion.create' && side === 'after') {
    const op = getOperationRecord(change);
    const reqId = typeof op.requirementId === 'string' ? op.requirementId : change.entityId;
    const context = reqId ? `Para el requerimiento: ${resolver.requirementName(reqId) ?? INTERNAL_REF}` : null;
    const rows: SnapshotRow[] = [];
    if (context) {
      rows.push({ key: '__context', label: 'Contexto', text: context, mode: 'inline' });
    }
    if (typeof record.text === 'string') {
      rows.push({ key: 'text', label: 'Texto del criterio', text: record.text, mode: 'block' });
    }
    return rows;
  }

  if (opType === 'requirementRelation.create' && side === 'after') {
    const rows: SnapshotRow[] = [];
    for (const key of [
      'type',
      'sourceRequirementId',
      'targetRequirementId',
      'sourceRequirementTempId',
      'targetRequirementTempId',
    ] as const) {
      if (!(key in record)) continue;
      const cfg = getFieldConfig('requirementRelation', key);
      if (!cfg) continue;
      const text = formatFieldValue('requirementRelation', key, record[key], resolver);
      rows.push({ key, label: cfg.label, text, mode: cfg.mode });
    }
    return rows;
  }

  let entityType = change.entityType;
  let data = { ...record };

  if (entityType === 'requirement') {
    data = normalizeRequirementShape(data);
  }

  if (opType === 'overview.list.create' || opType === 'overview.list.update') {
    entityType = 'overview';
  }

  const keys = Object.keys(data).filter((k) => !getHiddenSet(entityType)?.has(k));
  const rows: SnapshotRow[] = [];

  for (const key of keys) {
    const cfg = getFieldConfig(entityType, key);
    if (!cfg) continue;
    const value = data[key];
    if (value == null || value === '') continue;
    const text = formatFieldValue(entityType, key, value, resolver);
    if (text === 'Sin valor' || text === '[]') continue;
    rows.push({ key, label: cfg.label, text, mode: cfg.mode });
  }

  return rows;
}

function readableEntityNoun(change: AssistantProposalChange, beforeRec: Record<string, unknown> | null): string {
  const op = getOperationType(change);
  if (op === 'project.rename') return 'proyecto';
  if (op.startsWith('overview.list.')) return 'elemento del resumen';
  if (op === 'overview.updateBasics') return 'información general del proyecto';
  if (change.entityType === 'businessRequirement') return 'requerimiento de negocio';
  if (change.entityType === 'glossaryTerm') return 'definición del glosario';
  if (change.entityType === 'role') return 'rol';
  if (change.entityType === 'requirementRelation') return 'relación entre requerimientos';
  if (change.entityType === 'acceptanceCriterion') return 'criterio de aceptación';
  if (change.entityType === 'module') {
    const parentId = beforeRec?.parentId;
    return parentId ? 'submódulo' : 'módulo';
  }
  if (change.entityType === 'requirement') return 'requerimiento';
  if (change.entityType === 'overview') return 'resumen del proyecto';
  return 'elemento';
}

function isRelocationOperation(change: AssistantProposalChange): boolean {
  const opType = getOperationType(change);
  const op = getOperationRecord(change);
  const beforeRec = asRecord(change.before);
  const afterRec = asRecord(change.after);

  if (opType === 'module.update') {
    if (op.parentTempId) return true;
    if (op.parentId !== undefined) {
      const beforeParentId = beforeRec?.parentId ?? null;
      return op.parentId !== beforeParentId;
    }
    if (beforeRec && afterRec && 'parentId' in beforeRec && 'parentId' in afterRec) {
      return beforeRec.parentId !== afterRec.parentId;
    }
    return false;
  }

  if (opType === 'requirement.update') {
    if (op.moduleTempId) return true;
    const beforeModuleId = typeof beforeRec?.moduleId === 'string' ? beforeRec.moduleId : null;
    const afterModuleId = typeof afterRec?.moduleId === 'string' ? afterRec.moduleId : null;
    if (beforeModuleId && afterModuleId && beforeModuleId !== afterModuleId) return true;
    if (typeof op.moduleId === 'string' && beforeModuleId) {
      return op.moduleId !== beforeModuleId;
    }
    return false;
  }

  return false;
}

function listActionVerb(change: AssistantProposalChange): string {
  const kind = getOperationKind(change.operationType);

  if (kind === 'reevaluate') return 'Reevaluar calidad de';
  if (kind === 'create') return 'Crear';
  if (kind === 'delete') return 'Eliminar';
  if (kind === 'rename') return 'Renombrar';
  if (isRelocationOperation(change)) return 'Mover';

  return 'Actualizar';
}

function verbForKind(kind: OperationKind, change?: AssistantProposalChange): string {
  if (change && isRelocationOperation(change)) return 'Mover';

  switch (kind) {
    case 'create':
      return 'Crear';
    case 'delete':
      return 'Eliminar';
    case 'rename':
      return 'Renombrar';
    case 'reevaluate':
      return 'Reevaluar calidad de';
    default:
      return 'Actualizar';
  }
}

/** Etiqueta compacta para el listado de cambios: p. ej. «Actualizar requerimiento». */
export function getChangeListLabel(change: AssistantProposalChange): string {
  const kind = getOperationKind(change.operationType);
  const beforeRec = asRecord(change.before);
  const noun = readableEntityNoun(change, beforeRec);
  const verb = listActionVerb(change);

  if (kind === 'reevaluate') {
    const op = getOperationRecord(change);
    if (op.target === 'businessRequirement') return `${verb} requerimiento de negocio`;
    return `${verb} requerimientos del proyecto`;
  }

  return `${verb} ${noun}`;
}

function pickDisplayCodeTitle(record: Record<string, unknown> | null): string | null {
  if (!record) return null;
  const code = typeof record.code === 'string' && record.code.trim() ? record.code.trim() : null;
  const title = typeof record.title === 'string' && record.title.trim() ? record.title.trim() : null;
  const name = typeof record.name === 'string' && record.name.trim() ? record.name.trim() : null;
  const term = typeof record.term === 'string' && record.term.trim() ? record.term.trim() : null;
  if (code && title) return `${code}: ${title}`;
  if (code) return code;
  if (title) return title;
  if (name) return name;
  if (term) return term;
  if (typeof record.text === 'string' && record.text.trim()) return record.text.trim().slice(0, 80);
  return null;
}

export function buildHeadline(change: AssistantProposalChange, resolver: ProposalLabelResolver): string {
  const kind = getOperationKind(change.operationType);
  const verb = verbForKind(kind, change);
  const beforeRec = asRecord(change.before);
  const afterRec = asRecord(change.after);
  const noun = readableEntityNoun(change, beforeRec);

  if (kind === 'reevaluate') {
    const op = getOperationRecord(change);
    const target =
      op.target === 'businessRequirement'
        ? 'un requerimiento de negocio'
        : 'el conjunto de requerimientos del proyecto';
    return `${verb} ${target}`;
  }

  const opType = getOperationType(change);
  let detail = pickDisplayCodeTitle(kind === 'delete' ? beforeRec : (afterRec ?? beforeRec));

  if (!detail && change.entityType === 'requirement' && change.entityId) {
    detail = resolver.requirementName(change.entityId);
  }
  if (!detail && change.entityType === 'businessRequirement' && change.entityId) {
    detail = resolver.businessRequirementName(change.entityId);
  }
  if (!detail && change.entityType === 'module' && change.entityId) {
    detail = resolver.moduleName(change.entityId);
  }
  if (!detail && change.entityType === 'glossaryTerm' && change.entityId) {
    detail = resolver.glossaryTermName(change.entityId);
  }

  if (opType === 'acceptanceCriterion.update' || opType === 'acceptanceCriterion.create') {
    const op = getOperationRecord(change);
    const reqId = typeof op.requirementId === 'string' ? op.requirementId : null;
    if (reqId) {
      const reqLabel = resolver.requirementName(reqId);
      if (reqLabel) detail = detail ? `${detail} · ${reqLabel}` : reqLabel;
    }
  }

  const tail = detail ? ` «${detail}»` : '';
  return `${verb} ${noun}${tail}`;
}

export function buildReevaluateMessage(change: AssistantProposalChange): string {
  const op = getOperationRecord(change);
  if (op.target === 'businessRequirement') {
    return 'Se volverá a ejecutar el análisis de calidad del requerimiento de negocio indicado.';
  }
  return 'Se volverá a ejecutar el análisis de calidad del conjunto de requerimientos del proyecto.';
}
