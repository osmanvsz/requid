import type { ChangeStatus, ProposalStatus } from './types';

export function formatTime(value: string) {
  return new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function statusVariant(
  status: ChangeStatus | ProposalStatus,
): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'APPLIED') return 'default';
  if (status === 'FAILED') return 'destructive';
  if (status === 'REJECTED' || status === 'SKIPPED' || status === 'UNDONE') return 'outline';
  return 'secondary';
}

export function asRecord(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

export function valueToText(value: unknown): string {
  if (value == null) return 'Sin valor';
  if (typeof value === 'string') return value || 'Sin valor';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.length > 0 ? value.map(valueToText).join(', ') : '[]';
  return JSON.stringify(value, null, 2);
}

export function operationLabel(operationType: string) {
  return operationType
    .replaceAll('.', ' / ')
    .replace('businessRequirement', 'req. negocio')
    .replace('acceptanceCriterion', 'criterio')
    .replace('requirement', 'requerimiento')
    .replace('module', 'módulo')
    .replace('overview', 'proyecto')
    .replace('glossary', 'glosario')
    .replace('role', 'rol')
    .replace('quality', 'calidad');
}
