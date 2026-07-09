export const requirementTypeLabelOptions = [
  'Funcional',
  'No funcional',
  'Interfaz',
  'Datos',
  'Restricción',
  'Otro',
] as const;

export const requirementLevelLabelOptions = ['Negocio', 'Usuario', 'Sistema', 'Software'] as const;

export const requirementPriorityLabelOptions = ['Baja', 'Media', 'Alta', 'Crítica'] as const;

export const requirementRiskLabelOptions = ['Bajo', 'Medio', 'Alto'] as const;

export const requirementDifficultyLabelOptions = ['Fácil', 'Media', 'Alta'] as const;

export const requirementStatusLabelOptions = ['Propuesto', 'En revisión', 'Validado', 'Rechazado'] as const;

export type RequirementTypeLabel = (typeof requirementTypeLabelOptions)[number];
export type RequirementLevelLabel = (typeof requirementLevelLabelOptions)[number];
export type RequirementPriorityLabel = (typeof requirementPriorityLabelOptions)[number];
export type RequirementRiskLabel = (typeof requirementRiskLabelOptions)[number];
export type RequirementDifficultyLabel = (typeof requirementDifficultyLabelOptions)[number];
export type RequirementStatusLabel = (typeof requirementStatusLabelOptions)[number];

export type RequirementTypeCode = 'FUNCTIONAL' | 'NON_FUNCTIONAL' | 'INTERFACE' | 'DATA' | 'CONSTRAINT' | 'OTHER';

export type RequirementLevelCode = 'BUSINESS' | 'USER' | 'SYSTEM' | 'SOFTWARE';
export type RequirementPriorityCode = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type RequirementRiskCode = 'LOW' | 'MEDIUM' | 'HIGH';
export type RequirementDifficultyCode = 'EASY' | 'MEDIUM' | 'HARD';
export type RequirementStateCode = 'PROPOSED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
export type RequirementRelationTypeCode = 'RELATES_TO' | 'DEPENDS_ON' | 'CONFLICTS_WITH' | 'DUPLICATES' | 'REFINES';

export const requirementRelationTypeOptions = [
  { value: 'RELATES_TO', label: 'Relaciona con' },
  { value: 'DEPENDS_ON', label: 'Depende de' },
  { value: 'CONFLICTS_WITH', label: 'Conflicta con' },
  { value: 'DUPLICATES', label: 'Duplica' },
  { value: 'REFINES', label: 'Refina' },
] as const satisfies Array<{ value: RequirementRelationTypeCode; label: string }>;

export const symmetricRequirementRelationTypes = ['RELATES_TO', 'CONFLICTS_WITH', 'DUPLICATES'] as const;

export function requirementRelationTypeCodeToLabel(value: string | null | undefined) {
  return requirementRelationTypeOptions.find((option) => option.value === value)?.label ?? 'Relacion';
}

export function isSymmetricRequirementRelationType(value: string) {
  return symmetricRequirementRelationTypes.some((type) => type === value);
}

const requirementTypeLabels: Record<RequirementTypeCode, RequirementTypeLabel> = {
  FUNCTIONAL: 'Funcional',
  NON_FUNCTIONAL: 'No funcional',
  INTERFACE: 'Interfaz',
  DATA: 'Datos',
  CONSTRAINT: 'Restricción',
  OTHER: 'Otro',
};

const requirementLevelLabels: Record<RequirementLevelCode, RequirementLevelLabel> = {
  BUSINESS: 'Negocio',
  USER: 'Usuario',
  SYSTEM: 'Sistema',
  SOFTWARE: 'Software',
};

const requirementPriorityLabels: Record<RequirementPriorityCode, RequirementPriorityLabel> = {
  LOW: 'Baja',
  MEDIUM: 'Media',
  HIGH: 'Alta',
  CRITICAL: 'Crítica',
};

const requirementRiskLabels: Record<RequirementRiskCode, RequirementRiskLabel> = {
  LOW: 'Bajo',
  MEDIUM: 'Medio',
  HIGH: 'Alto',
};

const requirementDifficultyLabels: Record<RequirementDifficultyCode, RequirementDifficultyLabel> = {
  EASY: 'Fácil',
  MEDIUM: 'Media',
  HARD: 'Alta',
};

const requirementStateLabels: Record<RequirementStateCode, RequirementStatusLabel> = {
  PROPOSED: 'Propuesto',
  IN_REVIEW: 'En revisión',
  APPROVED: 'Validado',
  REJECTED: 'Rechazado',
};

const requirementTypeCodesByLabel: Record<RequirementTypeLabel, RequirementTypeCode> = {
  Funcional: 'FUNCTIONAL',
  'No funcional': 'NON_FUNCTIONAL',
  Interfaz: 'INTERFACE',
  Datos: 'DATA',
  Restricción: 'CONSTRAINT',
  Otro: 'OTHER',
};

const requirementLevelCodesByLabel: Record<RequirementLevelLabel, RequirementLevelCode> = {
  Negocio: 'BUSINESS',
  Usuario: 'USER',
  Sistema: 'SYSTEM',
  Software: 'SOFTWARE',
};

const requirementPriorityCodesByLabel: Record<RequirementPriorityLabel, RequirementPriorityCode> = {
  Baja: 'LOW',
  Media: 'MEDIUM',
  Alta: 'HIGH',
  Crítica: 'CRITICAL',
};

const requirementRiskCodesByLabel: Record<RequirementRiskLabel, RequirementRiskCode> = {
  Bajo: 'LOW',
  Medio: 'MEDIUM',
  Alto: 'HIGH',
};

const requirementDifficultyCodesByLabel: Record<RequirementDifficultyLabel, RequirementDifficultyCode> = {
  Fácil: 'EASY',
  Media: 'MEDIUM',
  Alta: 'HARD',
};

const requirementStateCodesByLabel: Record<RequirementStatusLabel, RequirementStateCode> = {
  Propuesto: 'PROPOSED',
  'En revisión': 'IN_REVIEW',
  Validado: 'APPROVED',
  Rechazado: 'REJECTED',
};

export const defaultRequirementDraft = {
  type: 'Funcional' as RequirementTypeLabel,
  level: 'Software' as RequirementLevelLabel,
  priority: 'Media' as RequirementPriorityLabel,
  risk: 'Medio' as RequirementRiskLabel,
  difficulty: 'Media' as RequirementDifficultyLabel,
  status: 'Propuesto' as RequirementStatusLabel,
};

export const requirementCodePrefixesByType: Record<RequirementTypeCode, string> = {
  FUNCTIONAL: 'RF',
  NON_FUNCTIONAL: 'RNF',
  INTERFACE: 'RI',
  DATA: 'RD',
  CONSTRAINT: 'RST',
  OTHER: 'RO',
};

export function requirementTypeCodeToLabel(value: string | null | undefined): RequirementTypeLabel {
  return value && value in requirementTypeLabels ? requirementTypeLabels[value as RequirementTypeCode] : 'Funcional';
}

export function requirementLevelCodeToLabel(value: string | null | undefined): RequirementLevelLabel {
  return value && value in requirementLevelLabels ? requirementLevelLabels[value as RequirementLevelCode] : 'Software';
}

export function requirementPriorityCodeToLabel(value: string | null | undefined): RequirementPriorityLabel {
  return value && value in requirementPriorityLabels
    ? requirementPriorityLabels[value as RequirementPriorityCode]
    : 'Media';
}

export function requirementRiskCodeToLabel(value: string | null | undefined): RequirementRiskLabel {
  return value && value in requirementRiskLabels ? requirementRiskLabels[value as RequirementRiskCode] : 'Medio';
}

export function requirementDifficultyCodeToLabel(value: string | null | undefined): RequirementDifficultyLabel {
  return value && value in requirementDifficultyLabels
    ? requirementDifficultyLabels[value as RequirementDifficultyCode]
    : 'Media';
}

export function requirementStateCodeToLabel(value: string | null | undefined): RequirementStatusLabel {
  return value && value in requirementStateLabels ? requirementStateLabels[value as RequirementStateCode] : 'Propuesto';
}

export function requirementTypeLabelToCode(value: RequirementTypeLabel): RequirementTypeCode {
  return requirementTypeCodesByLabel[value];
}

export function requirementLevelLabelToCode(value: RequirementLevelLabel): RequirementLevelCode {
  return requirementLevelCodesByLabel[value];
}

export function requirementPriorityLabelToCode(value: RequirementPriorityLabel): RequirementPriorityCode {
  return requirementPriorityCodesByLabel[value];
}

export function requirementRiskLabelToCode(value: RequirementRiskLabel): RequirementRiskCode {
  return requirementRiskCodesByLabel[value];
}

export function requirementDifficultyLabelToCode(value: RequirementDifficultyLabel): RequirementDifficultyCode {
  return requirementDifficultyCodesByLabel[value];
}

export function requirementStatusLabelToCode(value: RequirementStatusLabel): RequirementStateCode {
  return requirementStateCodesByLabel[value];
}

export function getRequirementCodePrefixFromLabel(type: RequirementTypeLabel): string {
  return requirementCodePrefixesByType[requirementTypeLabelToCode(type)];
}

export function getNextRequirementCodeForType(type: RequirementTypeLabel, existingCodes: string[]): string {
  const prefix = getRequirementCodePrefixFromLabel(type);

  const nextSequence =
    existingCodes.reduce((maxSequence, code) => {
      if (!code.startsWith(`${prefix}-`)) {
        return maxSequence;
      }

      const sequence = Number.parseInt(code.slice(prefix.length + 1), 10);
      if (Number.isNaN(sequence)) {
        return maxSequence;
      }

      return Math.max(maxSequence, sequence);
    }, 0) + 1;

  return `${prefix}-${String(nextSequence).padStart(2, '0')}`;
}

export type RequirementQualityStatusState = 'pending' | 'ready' | 'outdated' | 'failed' | 'not-evaluable';

export type RequirementQualityStatusInput = {
  status: 'READY' | 'FAILED' | 'NOT_EVALUABLE';
  overallScore: number | null;
  isPassing: boolean | null;
  summary: string | null;
  isStale?: boolean;
  attributes: Array<{
    passed: boolean;
    message: string;
  }>;
};

export function buildRequirementQualityStatus(input: {
  description: string;
  acceptanceCriteria: Array<{ text: string }>;
  justification: string | null | undefined;
  qualityAnalysis?: RequirementQualityStatusInput | null;
}) {
  if (!input.qualityAnalysis) {
    return {
      verified: false,
      issues: ['Análisis pendiente.'],
      summary: 'Aún no se ha ejecutado el análisis de calidad con IA.',
      score: null,
      state: 'pending' as RequirementQualityStatusState,
    };
  }

  if (input.qualityAnalysis.status === 'FAILED') {
    return {
      verified: false,
      issues: ['No se pudo completar el análisis.'],
      summary: input.qualityAnalysis.summary ?? 'No fue posible ejecutar el análisis de calidad.',
      score: null,
      state: 'failed' as RequirementQualityStatusState,
    };
  }

  if (input.qualityAnalysis.status === 'NOT_EVALUABLE') {
    return {
      verified: false,
      issues: ['No evaluable.'],
      summary: input.qualityAnalysis.summary ?? 'El texto no expresa un requerimiento evaluable.',
      score: null,
      state: 'not-evaluable' as RequirementQualityStatusState,
    };
  }

  const failedMessages = input.qualityAnalysis.attributes
    .filter((attribute) => !attribute.passed)
    .map((attribute) => attribute.message);

  if (input.qualityAnalysis.isStale) {
    return {
      verified: false,
      issues: ['Análisis desactualizado.'],
      summary: input.qualityAnalysis.summary ?? 'El análisis existe, pero el requerimiento cambió después.',
      score: input.qualityAnalysis.overallScore,
      state: 'outdated' as RequirementQualityStatusState,
    };
  }

  return {
    verified: input.qualityAnalysis.isPassing === true,
    issues: failedMessages,
    summary: input.qualityAnalysis.summary ?? 'Análisis de calidad disponible.',
    score: input.qualityAnalysis.overallScore,
    state: 'ready' as RequirementQualityStatusState,
  };
}

export function buildBaselineRequirementQualityStatus(input: {
  description: string;
  acceptanceCriteria: Array<{ text: string }>;
  justification: string | null | undefined;
}) {
  const issues: string[] = [];
  const description = input.description.trim();
  const hasAcceptanceCriteria = input.acceptanceCriteria.some((criterion) => criterion.text.trim().length > 0);
  const justification = input.justification?.trim() ?? '';

  if (description.length < 40) {
    issues.push('La descripción podría ser demasiado breve.');
  }

  if (!hasAcceptanceCriteria) {
    issues.push('Sin criterios de aceptación.');
  }

  if (!justification) {
    issues.push('Sin justificación.');
  }

  return {
    verified: issues.length === 0,
    issues,
    summary: issues.length === 0 ? 'El requerimiento cuenta con la información base necesaria.' : issues.join(' '),
    score: issues.length === 0 ? 5 : null,
    state: (issues.length === 0 ? 'ready' : 'pending') as RequirementQualityStatusState,
  };
}
