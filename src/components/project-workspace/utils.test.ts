import { describe, expect, it } from 'vitest';

import { createWorkspaceSearchIndex, filterRequirementsBySearchAndFilters } from './utils';
import type { RequirementFilterSelection } from './utils';
import type { ProjectRequirementRecord, ProjectWorkspaceData } from './types';

function createRequirement(
  patch: Partial<ProjectRequirementRecord> & Pick<ProjectRequirementRecord, 'id' | 'code' | 'title' | 'text'>,
): ProjectRequirementRecord {
  return {
    moduleId: 'module-auth',
    submoduleId: 'submodule-login',
    type: 'Funcional',
    level: 'Software',
    priority: 'Media',
    risk: 'Medio',
    difficulty: 'Media',
    status: 'Propuesto',
    version: 1,
    derivedFromBusinessRequirementId: null,
    parentRequirementId: null,
    childRequirementIds: [],
    relatedRequirementIds: [],
    relations: [],
    acceptanceCriteria: [],
    justification: '',
    qualityStatus: { verified: false, issues: [], summary: '', score: null, state: 'pending' },
    qualityAnalysis: null,
    aiSuggestions: [],
    historySummary: '',
    ...patch,
  };
}

function createWorkspaceFixture(): ProjectWorkspaceData {
  const requirements = [
    createRequirement({
      id: 'req-login',
      code: 'RF-01',
      title: 'Autenticación segura',
      text: 'El sistema deberá permitir iniciar sesión con credenciales institucionales.',
      priority: 'Alta',
      status: 'Propuesto',
      acceptanceCriteria: [
        {
          id: 'ca-login-1',
          code: 'CA-01',
          text: 'Cuando las credenciales sean válidas, el usuario deberá acceder al panel principal.',
        },
      ],
      justification: 'Protege el acceso a información sensible.',
    }),
    createRequirement({
      id: 'req-audit',
      code: 'RNF-01',
      title: 'Auditoría de accesos',
      text: 'El sistema deberá registrar cada intento de acceso para revisión operativa.',
      submoduleId: 'submodule-audit',
      priority: 'Crítica',
      status: 'En revisión',
      acceptanceCriteria: [
        {
          id: 'ca-audit-1',
          code: 'CA-01',
          text: 'Cada evento deberá incluir usuario, resultado y fecha de ejecución.',
        },
      ],
      justification: 'Permite trazabilidad ante incidentes.',
    }),
    createRequirement({
      id: 'req-report',
      code: 'RF-02',
      title: 'Reporte de sesiones',
      text: 'El sistema deberá mostrar un reporte resumido de sesiones activas.',
      submoduleId: 'submodule-audit',
      priority: 'Baja',
      status: 'Validado',
    }),
  ];

  return {
    project: {
      id: 'project-1',
      name: 'Proyecto SiCi',
      brandName: 'Requid',
      ownerName: 'Carla Núñez',
      ownerInitials: 'CN',
      ownerImageUrl: null,
    },
    overview: {
      description: '',
      problemStatement: '',
      status: 'DRAFT',
      language: { id: 'lang-1', name: 'Spanish', nativeName: 'Español' },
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
      'module-auth': {
        id: 'module-auth',
        name: 'Autenticación y seguridad',
        description: 'Control de acceso y sesiones',
        parentId: null,
        sortOrder: 1,
        childIds: ['submodule-login', 'submodule-audit'],
        requirementIds: [],
        requirementCount: 3,
      },
      'submodule-login': {
        id: 'submodule-login',
        name: 'Inicio de sesión',
        description: 'Ingreso de usuarios',
        parentId: 'module-auth',
        sortOrder: 1,
        childIds: [],
        requirementIds: ['req-login'],
        requirementCount: 1,
      },
      'submodule-audit': {
        id: 'submodule-audit',
        name: 'Auditoría',
        description: 'Trazabilidad de eventos',
        parentId: 'module-auth',
        sortOrder: 2,
        childIds: [],
        requirementIds: ['req-audit', 'req-report'],
        requirementCount: 2,
      },
    },
    rootModuleIds: ['module-auth'],
    requirementsById: Object.fromEntries(requirements.map((requirement) => [requirement.id, requirement])),
    businessRequirementsById: {
      'br-security': {
        id: 'br-security',
        code: 'RN-01',
        title: 'Controlar el acceso',
        description: 'El negocio necesita proteger la información de clientes.',
        text: 'El negocio necesita proteger la información de clientes.',
        version: 1,
        priority: 'HIGH',
        risk: 'MEDIUM',
        state: 'PROPOSED',
        categoryId: null,
        categoryLabel: null,
        sourceTypeId: null,
        sourceTypeLabel: null,
        scopeAreaIds: [],
        scopeLabels: ['Seguridad'],
        derivedRequirementIds: ['req-login'],
        derivedRequirementSummaries: [],
        qualityAnalysis: {
          status: 'READY',
          overallScore: null,
          isPassing: null,
          summary: null,
          updatedAt: null,
          attributes: [],
        },
        createdAt: null,
        updatedAt: null,
      },
    },
    businessRequirementOrder: ['br-security'],
    businessRequirementCatalogs: {
      categories: [],
      sourceTypes: [],
      scopeAreas: [],
      states: [
        { value: 'PROPOSED', label: 'Propuesto' },
        { value: 'IN_REVIEW', label: 'En revisión' },
        { value: 'APPROVED', label: 'Validado' },
        { value: 'REJECTED', label: 'Rechazado' },
      ],
    },
    requirementSetQualityAnalysis: null,
    requirementSetQualityAnalysesByScopeKey: {},
    rolesById: {
      admin: {
        id: 'admin',
        name: 'Administrador',
        objective: 'Gestiona usuarios y accesos.',
      },
    },
    roleOrder: ['admin'],
    glossaryTermsById: {
      session: {
        id: 'session',
        term: 'Sesión',
        definition: 'Periodo autenticado de uso del sistema.',
      },
    },
    glossaryOrder: ['session'],
    assistantThread: [],
    assistantProposals: [],
    defaultModuleId: 'module-auth',
    defaultSubmoduleId: 'submodule-login',
    defaultRequirementId: 'req-login',
  };
}

function filterIds(workspace: ProjectWorkspaceData, query: string, filters: RequirementFilterSelection) {
  return filterRequirementsBySearchAndFilters(
    Object.values(workspace.requirementsById),
    createWorkspaceSearchIndex(workspace, query),
    filters,
  ).map((requirement) => requirement.id);
}

describe('workspace search utilities', () => {
  it('ranks exact requirement code matches first', () => {
    const workspace = createWorkspaceFixture();
    const index = createWorkspaceSearchIndex(workspace, 'RF-01');

    expect(index.results[0]).toMatchObject({
      kind: 'requirement',
      entityId: 'req-login',
    });
    expect(index.matchedRequirementIds.has('req-login')).toBe(true);
  });

  it('finds requirements by title and content', () => {
    const workspace = createWorkspaceFixture();

    expect(filterIds(workspace, 'auditoría', { statuses: [], priorities: [] })).toContain('req-audit');
    expect(filterIds(workspace, 'sesiones activas', { statuses: [], priorities: [] })).toEqual(['req-report']);
  });

  it('finds requirements by justification and acceptance criteria', () => {
    const workspace = createWorkspaceFixture();

    expect(filterIds(workspace, 'incidentes', { statuses: [], priorities: [] })).toEqual(['req-audit']);
    expect(filterIds(workspace, 'panel principal', { statuses: [], priorities: [] })).toEqual(['req-login']);
  });

  it('normalizes accents in search queries', () => {
    const workspace = createWorkspaceFixture();

    expect(filterIds(workspace, 'autenticacion', { statuses: [], priorities: [] })).toContain('req-login');
  });

  it('combines multiple status filters with OR', () => {
    const workspace = createWorkspaceFixture();

    expect(
      filterIds(workspace, '', {
        statuses: ['Propuesto', 'Validado'],
        priorities: [],
      }),
    ).toEqual(['req-login', 'req-report']);
  });

  it('combines multiple priority filters with OR', () => {
    const workspace = createWorkspaceFixture();

    expect(
      filterIds(workspace, '', {
        statuses: [],
        priorities: ['Alta', 'Crítica'],
      }),
    ).toEqual(['req-login', 'req-audit']);
  });

  it('combines search, status and priority filters', () => {
    const workspace = createWorkspaceFixture();

    expect(
      filterIds(workspace, 'auditoria', {
        statuses: ['En revisión'],
        priorities: ['Crítica'],
      }),
    ).toEqual(['req-audit']);
    expect(
      filterIds(workspace, 'auditoria', {
        statuses: ['Propuesto'],
        priorities: ['Crítica'],
      }),
    ).toEqual([]);
  });
});
