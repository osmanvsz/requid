import { describe, expect, it } from 'vitest';

import {
  buildBaselineRequirementQualityStatus,
  buildRequirementQualityStatus,
  getNextRequirementCodeForType,
  requirementDifficultyCodeToLabel,
  requirementDifficultyLabelToCode,
  requirementLevelCodeToLabel,
  requirementLevelLabelToCode,
  requirementPriorityCodeToLabel,
  requirementPriorityLabelToCode,
  requirementRiskCodeToLabel,
  requirementRiskLabelToCode,
  requirementStateCodeToLabel,
  requirementStatusLabelToCode,
  requirementTypeCodeToLabel,
  requirementTypeLabelToCode,
} from './requirements';

describe('requirements helpers', () => {
  it('round-trips visible labels with backend enum codes', () => {
    expect(requirementTypeCodeToLabel(requirementTypeLabelToCode('Restricción'))).toBe('Restricción');
    expect(requirementLevelCodeToLabel(requirementLevelLabelToCode('Negocio'))).toBe('Negocio');
    expect(requirementPriorityCodeToLabel(requirementPriorityLabelToCode('Crítica'))).toBe('Crítica');
    expect(requirementRiskCodeToLabel(requirementRiskLabelToCode('Alto'))).toBe('Alto');
    expect(requirementDifficultyCodeToLabel(requirementDifficultyLabelToCode('Fácil'))).toBe('Fácil');
    expect(requirementStateCodeToLabel(requirementStatusLabelToCode('En revisión'))).toBe('En revisión');
  });

  it('generates sequential requirement codes independently by type prefix', () => {
    expect(getNextRequirementCodeForType('Funcional', ['RF-01', 'RF-02', 'RNF-01'])).toBe('RF-03');
    expect(getNextRequirementCodeForType('No funcional', ['RF-09', 'RNF-01', 'RNF-05'])).toBe('RNF-06');
    expect(getNextRequirementCodeForType('Restricción', ['RST-02', 'RST-07'])).toBe('RST-08');
    expect(getNextRequirementCodeForType('Otro', ['RF-01', 'RNF-01'])).toBe('RO-01');
  });

  it('builds the baseline quality status from description, criteria and justification', () => {
    expect(
      buildBaselineRequirementQualityStatus({
        description:
          'El sistema deberá validar las credenciales del usuario antes de habilitar el acceso a la plataforma.',
        acceptanceCriteria: [{ text: 'Cuando las credenciales sean válidas, deberá concederse acceso.' }],
        justification: 'Protege el acceso a información sensible.',
      }),
    ).toEqual({
      verified: true,
      issues: [],
      summary: 'El requerimiento cuenta con la información base necesaria.',
      score: 5,
      state: 'ready',
    });

    expect(
      buildBaselineRequirementQualityStatus({
        description: 'Login',
        acceptanceCriteria: [],
        justification: '',
      }),
    ).toEqual({
      verified: false,
      issues: ['La descripción podría ser demasiado breve.', 'Sin criterios de aceptación.', 'Sin justificación.'],
      summary: 'La descripción podría ser demasiado breve. Sin criterios de aceptación. Sin justificación.',
      score: null,
      state: 'pending',
    });
  });

  it('builds persisted AI quality status including stale state', () => {
    expect(
      buildRequirementQualityStatus({
        description: 'El sistema deberá validar credenciales.',
        acceptanceCriteria: [],
        justification: '',
        qualityAnalysis: {
          status: 'READY',
          overallScore: 4,
          isPassing: true,
          summary: 'Cumple con observaciones menores.',
          isStale: true,
          attributes: [],
        },
      }),
    ).toEqual({
      verified: false,
      issues: ['Análisis desactualizado.'],
      summary: 'Cumple con observaciones menores.',
      score: 4,
      state: 'outdated',
    });
  });

  it('builds not-evaluable quality status without a misleading score', () => {
    expect(
      buildRequirementQualityStatus({
        description: 'asdf',
        acceptanceCriteria: [],
        justification: '',
        qualityAnalysis: {
          status: 'NOT_EVALUABLE',
          overallScore: null,
          isPassing: null,
          summary: 'No se evaluo la calidad porque el texto no expresa una necesidad verificable.',
          isStale: false,
          attributes: [],
        },
      }),
    ).toEqual({
      verified: false,
      issues: ['No evaluable.'],
      summary: 'No se evaluo la calidad porque el texto no expresa una necesidad verificable.',
      score: null,
      state: 'not-evaluable',
    });
  });
});
