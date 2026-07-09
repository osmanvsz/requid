import { describe, expect, it } from 'vitest';

import {
  buildProjectWorkspaceCsv,
  buildProjectWorkspacePdfBytes,
  getProjectRequirementExportRows,
} from '#/lib/project-workspace/export';
import type { ProjectWorkspaceData } from '#/components/project-workspace/types';

function createWorkspaceFixture(): ProjectWorkspaceData {
  return {
    project: {
      id: 'project-1',
      name: 'Proyecto Export',
      brandName: 'Requid',
      ownerName: 'Carla Nunez',
      ownerInitials: 'CN',
      ownerImageUrl: null,
    },
    overview: {
      description: 'Proyecto para validar exportaciones.',
      problemStatement: 'El equipo necesita compartir el alcance.',
      status: 'DRAFT',
      language: { id: 'lang-1', name: 'Spanish', nativeName: 'Espanol' },
      projectTypeId: 'pt-1',
      objectives: [],
      assumptions: [],
      dependencies: [],
      restrictions: [],
      scopeIncluded: [],
      scopeExcluded: [],
      stakeholders: [],
      projectTypes: [{ id: 'pt-1', name: 'Software' }],
    },
    modulesById: {
      'module-sales': {
        id: 'module-sales',
        name: 'Modulo Comercial',
        description: 'Gestiona el proceso comercial.',
        parentId: null,
        sortOrder: 1,
        childIds: ['submodule-orders'],
        requirementIds: [],
        requirementCount: 1,
      },
      'submodule-orders': {
        id: 'submodule-orders',
        name: 'Submodulo Pedidos',
        description: 'Captura y seguimiento de pedidos.',
        parentId: 'module-sales',
        sortOrder: 1,
        childIds: [],
        requirementIds: ['requirement-rf-01'],
        requirementCount: 1,
      },
    },
    rootModuleIds: ['module-sales'],
    requirementsById: {
      'requirement-rf-01': {
        id: 'requirement-rf-01',
        code: 'RF-01',
        title: 'Registrar pedido',
        text: 'El sistema debe permitir registrar un pedido confirmado.',
        moduleId: 'module-sales',
        submoduleId: 'submodule-orders',
        type: 'Funcional',
        level: 'Software',
        priority: 'Alta',
        risk: 'Medio',
        difficulty: 'Media',
        status: 'Validado',
        version: 3,
        derivedFromBusinessRequirementId: 'business-br-01',
        parentRequirementId: null,
        childRequirementIds: [],
        relatedRequirementIds: [],
        relations: [],
        acceptanceCriteria: [
          {
            id: 'criterion-1',
            code: 'CA-01',
            text: 'Dado un pedido valido, cuando se confirme, entonces se almacena con folio.',
          },
        ],
        justification: 'Reduce captura manual.',
        qualityStatus: {
          verified: true,
          issues: ['Falta una metrica clara.'],
          summary: 'Requiere una condicion verificable.',
          score: 4,
          state: 'ready',
        },
        qualityAnalysis: {
          status: 'READY',
          overallScore: 4,
          isPassing: false,
          summary: 'Requiere una condicion verificable.',
          updatedAt: '2026-04-30T20:00:00.000Z',
          isStale: false,
          attributes: [
            {
              attribute: 'NECESSARY',
              score: 4,
              passed: true,
              message: 'El requerimiento responde a una necesidad.',
              reason: null,
              recommendation: null,
              sortOrder: 1,
            },
            {
              attribute: 'VERIFIABLE',
              score: 2,
              passed: false,
              message: 'Falta una metrica clara.',
              reason: 'No define tiempo maximo.',
              recommendation: 'Usar criterios medibles.',
              sortOrder: 2,
            },
          ],
        },
        aiSuggestions: [],
        historySummary: '',
      },
    },
    businessRequirementsById: {
      'business-br-01': {
        id: 'business-br-01',
        code: 'BR-01',
        title: 'Venta trazable',
        description: 'La organizacion necesita trazabilidad de pedidos.',
        text: 'La organizacion necesita trazabilidad de pedidos.',
        version: 2,
        priority: 'HIGH',
        risk: 'LOW',
        state: 'APPROVED',
        categoryId: 'category-1',
        categoryLabel: 'Operacion',
        sourceTypeId: 'source-1',
        sourceTypeLabel: 'Entrevista',
        scopeAreaIds: ['scope-1'],
        scopeLabels: ['Pedidos'],
        derivedRequirementIds: ['requirement-rf-01'],
        derivedRequirementSummaries: [],
        qualityAnalysis: {
          status: 'READY',
          overallScore: 5,
          isPassing: true,
          summary: 'Requerimiento de negocio claro.',
          updatedAt: '2026-04-29T20:00:00.000Z',
          attributes: [
            {
              attribute: 'NECESSARY',
              score: 5,
              passed: true,
              message: 'Necesidad de negocio identificada.',
              sortOrder: 1,
            },
          ],
        },
        createdAt: '2026-04-28T20:00:00.000Z',
        updatedAt: '2026-04-29T20:00:00.000Z',
      },
    },
    businessRequirementOrder: ['business-br-01'],
    businessRequirementCatalogs: {
      categories: [],
      sourceTypes: [],
      scopeAreas: [],
      states: [],
    },
    requirementSetQualityAnalysis: {
      id: 'set-quality-project',
      scopeType: 'PROJECT',
      scopeKey: 'PROJECT',
      moduleId: null,
      status: 'READY',
      overallScore: 4.2,
      isPassing: true,
      summary: 'Conjunto consistente.',
      updatedAt: '2026-04-30T21:00:00.000Z',
      attributes: [
        {
          attribute: 'COMPLETE',
          score: 4,
          passed: true,
          message: 'Cubre el flujo principal.',
          sortOrder: 1,
        },
      ],
    },
    requirementSetQualityAnalysesByScopeKey: {},
    rolesById: {},
    roleOrder: [],
    glossaryTermsById: {},
    glossaryOrder: [],
    assistantThread: [],
    assistantProposals: [],
    defaultModuleId: 'module-sales',
    defaultSubmoduleId: 'submodule-orders',
    defaultRequirementId: 'requirement-rf-01',
  };
}

function pdfHex(text: string) {
  return Array.from(text)
    .map((character) => character.charCodeAt(0).toString(16).padStart(2, '0'))
    .join('');
}

function createLargeWorkspaceFixture(requirementCount: number): ProjectWorkspaceData {
  const workspace = structuredClone(createWorkspaceFixture());
  const baseRequirement = workspace.requirementsById['requirement-rf-01'];
  const requirementIds: string[] = [];

  for (let index = 1; index <= requirementCount; index += 1) {
    const id = `requirement-rf-${String(index).padStart(3, '0')}`;
    const code = `RF-${String(index).padStart(3, '0')}`;
    workspace.requirementsById[id] = {
      ...baseRequirement,
      id,
      code,
      title: `Registrar operacion ${index}`,
      text: `El sistema debe permitir registrar la operacion numero ${index} con trazabilidad completa.`,
      acceptanceCriteria: [
        {
          id: `criterion-${index}`,
          code: 'CA-01',
          text: `Dado un registro valido ${index}, cuando se guarde, entonces queda disponible para auditoria.`,
        },
      ],
    };
    requirementIds.push(id);
  }

  delete workspace.requirementsById['requirement-rf-01'];
  workspace.modulesById['submodule-orders'].requirementIds = requirementIds;
  workspace.modulesById['submodule-orders'].requirementCount = requirementIds.length;
  workspace.modulesById['module-sales'].requirementCount = requirementIds.length;
  workspace.defaultRequirementId = requirementIds[0] ?? null;
  return workspace;
}

describe('project workspace export', () => {
  it('orders requirement rows by module tree', () => {
    const rows = getProjectRequirementExportRows(createWorkspaceFixture());

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      rootModuleName: 'Modulo Comercial',
      submoduleName: 'Submodulo Pedidos',
      requirement: { code: 'RF-01' },
    });
  });

  it('exports CSV rows with available quality analysis', () => {
    const csv = buildProjectWorkspaceCsv(createWorkspaceFixture());

    expect(csv).toContain('Calidad disponible');
    expect(csv).toContain('Negocio');
    expect(csv).toContain('Proyecto');
    expect(csv).toContain('BR-01');
    expect(csv).toContain('RF-01');
    expect(csv).toContain('Modulo Comercial');
    expect(csv).toContain('Submodulo Pedidos');
    expect(csv).toContain('Necesario: 4/5');
    expect(csv).toContain('Verificable: 2/5');
    expect(csv).toContain('Recomendacion: Usar criterios medibles.');
    expect(csv).toContain('Requiere una condicion verificable.');
  });

  it('exports CSV without quality columns when includeQuality is false', () => {
    const csv = buildProjectWorkspaceCsv(createWorkspaceFixture(), { includeQuality: false });
    const [header] = csv.split('\r\n');

    expect(header).not.toContain('Calidad disponible');
    expect(header).not.toContain('Calidad atributos');
    expect(header.split(',').length).toBe(19);
  });

  it('builds a PDF document with quality analysis content', () => {
    const bytes = buildProjectWorkspacePdfBytes(createWorkspaceFixture(), new Date('2026-05-01T12:00:00.000Z'));
    const pdfSource = new TextDecoder().decode(bytes);

    expect(pdfSource.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfSource).toContain('/Type /Catalog');
    expect(pdfSource).toContain('/Type /Pages');
    expect(pdfSource).toMatch(/\/Count [1-9]/);
    expect(pdfSource).toContain(pdfHex('Analisis global de calidad'));
    expect(pdfSource).toContain(pdfHex('Puntaje: 4/5'));
    expect(pdfSource).toContain(pdfHex('Recomendacion: Usar criterios medibles.'));
  });

  it('builds PDF without global quality section when includeQuality is false', () => {
    const bytes = buildProjectWorkspacePdfBytes(createWorkspaceFixture(), new Date('2026-05-01T12:00:00.000Z'), {
      includeQuality: false,
    });
    const pdfSource = new TextDecoder().decode(bytes);

    expect(pdfSource.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfSource).not.toContain(pdfHex('Analisis global de calidad'));
  });

  it('exports 500 requirements within the 5 second budget', () => {
    const workspace = createLargeWorkspaceFixture(500);

    const csvWithQualityStartedAt = performance.now();
    const csvWithQuality = buildProjectWorkspaceCsv(workspace, { includeQuality: true });
    const csvWithQualityMs = performance.now() - csvWithQualityStartedAt;

    const csvWithoutQualityStartedAt = performance.now();
    const csvWithoutQuality = buildProjectWorkspaceCsv(workspace, { includeQuality: false });
    const csvWithoutQualityMs = performance.now() - csvWithoutQualityStartedAt;

    const pdfWithQualityStartedAt = performance.now();
    const pdfWithQuality = buildProjectWorkspacePdfBytes(workspace, new Date('2026-05-01T12:00:00.000Z'), {
      includeQuality: true,
    });
    const pdfWithQualityMs = performance.now() - pdfWithQualityStartedAt;

    const pdfWithoutQualityStartedAt = performance.now();
    const pdfWithoutQuality = buildProjectWorkspacePdfBytes(workspace, new Date('2026-05-01T12:00:00.000Z'), {
      includeQuality: false,
    });
    const pdfWithoutQualityMs = performance.now() - pdfWithoutQualityStartedAt;

    expect(csvWithQuality).toContain('RF-500');
    expect(csvWithoutQuality).toContain('RF-500');
    expect(pdfWithQuality.byteLength).toBeGreaterThan(0);
    expect(pdfWithoutQuality.byteLength).toBeGreaterThan(0);
    expect(csvWithQualityMs).toBeLessThan(5_000);
    expect(csvWithoutQualityMs).toBeLessThan(5_000);
    expect(pdfWithQualityMs).toBeLessThan(5_000);
    expect(pdfWithoutQualityMs).toBeLessThan(5_000);
  });
});
