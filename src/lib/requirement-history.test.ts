import { describe, expect, it } from 'vitest';

import {
  buildRequirementHistoryFieldDiffs,
  getRequirementHistorySnapshot,
  summarizeRequirementHistoryDiffs,
  valueToHistoryText,
} from './requirement-history';

describe('requirement history helpers', () => {
  it('builds diffs from before and after snapshots', () => {
    const diffs = buildRequirementHistoryFieldDiffs(
      {
        title: 'Actual',
        description: 'Texto anterior',
        priority: 'Media',
      },
      {
        title: 'Actual',
        description: 'Texto nuevo',
        priority: 'Alta',
      },
      ['title', 'description', 'priority'],
    );

    expect(diffs).toEqual([
      {
        key: 'description',
        label: 'Texto',
        before: 'Texto anterior',
        after: 'Texto nuevo',
      },
      {
        key: 'priority',
        label: 'Prioridad',
        before: 'Media',
        after: 'Alta',
      },
    ]);
  });

  it('ignores structurally equal objects', () => {
    const diffs = buildRequirementHistoryFieldDiffs(
      { acceptanceCriteria: [{ code: 'CA-01', text: 'Debe validar.' }] },
      { acceptanceCriteria: [{ code: 'CA-01', text: 'Debe validar.' }] },
    );

    expect(diffs).toEqual([]);
  });

  it('summarizes changed fields', () => {
    expect(
      summarizeRequirementHistoryDiffs(
        buildRequirementHistoryFieldDiffs({ title: 'Uno' }, { title: 'Dos' }, ['title']),
      ),
    ).toBe('Cambio en Titulo.');
  });

  it('formats empty values for display', () => {
    expect(valueToHistoryText('')).toBe('Sin valor');
    expect(valueToHistoryText([])).toBe('Sin elementos');
    expect(valueToHistoryText(['A', 'B'])).toBe('A, B');
  });

  it('normalizes requirement version snapshots with derivation labels', () => {
    expect(
      getRequirementHistorySnapshot({
        code: 'RF-01',
        version: 3,
        title: 'Inicio de sesion',
        description: 'El usuario puede iniciar sesion.',
        moduleId: 'module-1',
        type: 'Funcional',
        level: 'Software',
        priority: 'Media',
        risk: 'Medio',
        difficulty: 'Media',
        state: 'Propuesto',
        derivedFromBusinessRequirementId: 'br-1',
        derivedFromBusinessRequirementCode: 'BR-01',
        derivedFromBusinessRequirementTitle: 'Acceso seguro',
        derivedFromRequirementId: null,
        derivedFromRequirementCode: null,
        derivedFromRequirementTitle: null,
        justification: 'Necesario para acceso.',
        acceptanceCriteria: [{ code: 'CA-01', text: 'Valida credenciales.' }],
      }),
    ).toMatchObject({
      derivedFromBusinessRequirementId: 'br-1',
      derivedFromBusinessRequirementCode: 'BR-01',
      derivedFromBusinessRequirementTitle: 'Acceso seguro',
      derivedFromRequirementId: null,
      derivedFromRequirementCode: null,
      derivedFromRequirementTitle: null,
    });
  });

  it('normalizes requirement version snapshots', () => {
    expect(
      getRequirementHistorySnapshot({
        code: 'RF-01',
        version: 3,
        title: 'Inicio de sesion',
        description: 'El usuario puede iniciar sesion.',
        moduleId: 'module-1',
        type: 'Funcional',
        level: 'Software',
        priority: 'Media',
        risk: 'Medio',
        difficulty: 'Media',
        state: 'Propuesto',
        derivedFromBusinessRequirementId: null,
        derivedFromRequirementId: null,
        justification: 'Necesario para acceso.',
        acceptanceCriteria: [{ code: 'CA-01', text: 'Valida credenciales.' }],
      }),
    ).toMatchObject({
      code: 'RF-01',
      version: 3,
      description: 'El usuario puede iniciar sesion.',
      acceptanceCriteria: [{ code: 'CA-01', text: 'Valida credenciales.' }],
    });
  });

  it('uses a previous snapshot as fallback for assistant previews', () => {
    const previous = getRequirementHistorySnapshot({
      code: 'RF-01',
      version: 2,
      title: 'Inicio de sesion',
      description: 'Texto anterior.',
      moduleId: 'module-1',
      type: 'Funcional',
      level: 'Software',
      priority: 'Media',
      risk: 'Medio',
      difficulty: 'Media',
      state: 'Propuesto',
      derivedFromBusinessRequirementId: null,
      derivedFromRequirementId: null,
      justification: 'Justificacion anterior.',
      acceptanceCriteria: [{ code: 'CA-01', text: 'Valida credenciales.' }],
    });

    expect(
      getRequirementHistorySnapshot(
        {
          title: null,
          description: 'Texto nuevo.',
          priority: 'Alta',
          justification: '',
        },
        previous,
      ),
    ).toMatchObject({
      code: 'RF-01',
      version: 2,
      title: null,
      description: 'Texto nuevo.',
      priority: 'Alta',
      justification: '',
      acceptanceCriteria: [{ code: 'CA-01', text: 'Valida credenciales.' }],
    });
  });
});
