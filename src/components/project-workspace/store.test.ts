import { describe, expect, it } from 'vitest';

import { createProjectWorkspaceStore } from '#/lib/project-workspace/store/create-project-workspace-store';
import type { ProjectRequirementRecord, ProjectWorkspaceData } from './types';

function createWorkspaceFixture(): ProjectWorkspaceData {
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
        description: '',
        parentId: null,
        sortOrder: 1,
        childIds: ['submodule-login', 'submodule-recovery'],
        requirementIds: [],
        requirementCount: 0,
      },
      'submodule-login': {
        id: 'submodule-login',
        name: 'Inicio de sesión',
        description: '',
        parentId: 'module-auth',
        sortOrder: 1,
        childIds: [],
        requirementIds: ['requirement-rf-01'],
        requirementCount: 1,
      },
      'submodule-recovery': {
        id: 'submodule-recovery',
        name: 'Recuperación de contraseña',
        description: '',
        parentId: 'module-auth',
        sortOrder: 2,
        childIds: [],
        requirementIds: [],
        requirementCount: 0,
      },
    },
    rootModuleIds: ['module-auth'],
    requirementsById: {
      'requirement-rf-01': {
        id: 'requirement-rf-01',
        code: 'RF-01',
        title: 'Inicio de sesión',
        text: 'El sistema deberá permitir al usuario iniciar sesión.',
        moduleId: 'module-auth',
        submoduleId: 'submodule-login',
        type: 'Funcional',
        level: 'Software',
        priority: 'Alta',
        risk: 'Bajo',
        difficulty: 'Fácil',
        status: 'Propuesto',
        version: 1,
        derivedFromBusinessRequirementId: null,
        parentRequirementId: null,
        childRequirementIds: [],
        relatedRequirementIds: [],
        relations: [],
        acceptanceCriteria: [
          { id: 'criterion-rf-01-01', code: 'CA-01', text: 'El sistema deberá mostrar el formulario de login.' },
          { id: 'criterion-rf-01-02', code: 'CA-02', text: 'El sistema deberá validar las credenciales.' },
        ],
        justification: 'Es el punto de entrada al sistema.',
        qualityStatus: { verified: false, issues: [], summary: '', score: null, state: 'pending' },
        qualityAnalysis: null,
        aiSuggestions: [],
        historySummary: '',
      },
    },
    businessRequirementsById: {},
    businessRequirementOrder: [],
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
    rolesById: {},
    roleOrder: [],
    glossaryTermsById: {},
    glossaryOrder: [],
    assistantThread: [],
    assistantProposals: [],
    defaultModuleId: 'module-auth',
    defaultSubmoduleId: 'submodule-login',
    defaultRequirementId: 'requirement-rf-01',
  };
}

describe('project workspace store', () => {
  it('starts with only the default root module expanded', () => {
    const store = createProjectWorkspaceStore(createWorkspaceFixture());

    expect(store.getState().expandedModuleIds).toEqual(['module-auth']);
  });

  it('opens a requirement detail and switches the panel to assistant', () => {
    const store = createProjectWorkspaceStore(createWorkspaceFixture());

    store.getState().openRequirementDetail('requirement-rf-01');

    const state = store.getState();

    expect(state.activeSection).toBe('module');
    expect(state.openedRequirementId).toBe('requirement-rf-01');
    expect(state.rightPanelTab).toBe('assistant');
    expect(state.expandedModuleIds).toContain('module-auth');
    expect(state.expandedModuleIds).not.toContain('submodule-login');
  });

  it('focuses a submodule without expanding it in the sidebar state', () => {
    const store = createProjectWorkspaceStore(createWorkspaceFixture());

    store.getState().focusSubmodule('submodule-recovery');

    const state = store.getState();

    expect(state.selectedModuleId).toBe('module-auth');
    expect(state.focusedSubmoduleId).toBe('submodule-recovery');
    expect(state.openedRequirementId).toBeNull();
    expect(state.expandedModuleIds).toContain('module-auth');
    expect(state.expandedModuleIds).not.toContain('submodule-recovery');
  });

  it('creates and applies assistant proposals locally', () => {
    const store = createProjectWorkspaceStore(createWorkspaceFixture());

    store.getState().selectRequirement('requirement-rf-01');
    store.getState().sendAssistantMessage('Agrega un criterio de aceptación');

    const afterReply = store.getState();
    const proposal = afterReply.assistantPendingProposals.at(-1);

    expect(proposal).toBeDefined();
    expect(proposal?.title).toContain('Agregar criterio');

    const previousCriteriaCount = afterReply.workspace.requirementsById['requirement-rf-01'].acceptanceCriteria.length;

    store.getState().applyProposal(proposal!.id);

    const afterApply = store.getState();

    expect(afterApply.workspace.requirementsById['requirement-rf-01'].acceptanceCriteria.length).toBe(
      previousCriteriaCount + 1,
    );

    store.getState().undoLastBatch();

    const afterUndo = store.getState();

    expect(afterUndo.workspace.requirementsById['requirement-rf-01'].acceptanceCriteria.length).toBe(
      previousCriteriaCount,
    );
  });

  it('replaces glossary and role slices while preserving valid selections', () => {
    const store = createProjectWorkspaceStore(createWorkspaceFixture());

    store.getState().replaceGlossaryTerms([
      {
        id: 'glossary-new',
        term: 'Autenticación',
        definition: 'Proceso para validar la identidad del usuario.',
      },
    ]);
    store.getState().replaceRoles([
      {
        id: 'role-new',
        name: 'Arquitecto',
        objective: 'Define lineamientos técnicos del proyecto.',
      },
    ]);

    const state = store.getState();

    expect(state.workspace.glossaryOrder).toEqual(['glossary-new']);
    expect(state.workspace.roleOrder).toEqual(['role-new']);
    expect(state.selectedGlossaryTermId).toBe('glossary-new');
    expect(state.selectedRoleId).toBe('role-new');
  });

  it('upserts a requirement into the focused module and updates its count', () => {
    const store = createProjectWorkspaceStore(createWorkspaceFixture());

    const newRequirement: ProjectRequirementRecord = {
      id: 'requirement-rnf-01',
      code: 'RNF-01',
      title: 'Tiempo de respuesta del login',
      text: 'El sistema deberá responder la autenticación en menos de dos segundos bajo carga operativa normal.',
      moduleId: 'module-auth',
      submoduleId: 'submodule-login',
      type: 'No funcional',
      level: 'Software',
      priority: 'Crítica',
      risk: 'Alto',
      difficulty: 'Media',
      status: 'Propuesto',
      version: 1,
      derivedFromBusinessRequirementId: null,
      parentRequirementId: null,
      childRequirementIds: [],
      relatedRequirementIds: [],
      relations: [],
      acceptanceCriteria: [
        {
          id: 'criterion-rnf-01-01',
          code: 'CA-01',
          text: 'Cuando el usuario envíe credenciales válidas, el resultado deberá devolverse antes de dos segundos.',
        },
      ],
      justification: 'Es un requisito operativo visible para el usuario final.',
      qualityStatus: { verified: false, issues: [], summary: '', score: null, state: 'pending' },
      qualityAnalysis: null,
      aiSuggestions: [],
      historySummary: '',
    };

    store.getState().upsertRequirement(newRequirement);

    const state = store.getState();

    expect(state.workspace.requirementsById[newRequirement.id]).toBeDefined();
    expect(state.workspace.modulesById['submodule-login'].requirementIds).toContain(newRequirement.id);
    expect(state.workspace.modulesById['submodule-login'].requirementCount).toBe(2);
    expect(state.selectedRequirementId).toBe(newRequirement.id);
    expect(state.workspace.requirementsById[newRequirement.id].qualityStatus.state).toBe('pending');
  });

  it('moves an upserted requirement between submodules without changing the current view', () => {
    const store = createProjectWorkspaceStore(createWorkspaceFixture());
    const previousView = {
      selectedModuleId: store.getState().selectedModuleId,
      focusedSubmoduleId: store.getState().focusedSubmoduleId,
    };
    const currentRequirement = store.getState().workspace.requirementsById['requirement-rf-01'];

    store.getState().upsertRequirement({
      ...currentRequirement,
      submoduleId: 'submodule-recovery',
      version: currentRequirement.version + 1,
    });

    const state = store.getState();

    expect(state.workspace.modulesById['submodule-login'].requirementIds).not.toContain('requirement-rf-01');
    expect(state.workspace.modulesById['submodule-login'].requirementCount).toBe(0);
    expect(state.workspace.modulesById['submodule-recovery'].requirementIds).toContain('requirement-rf-01');
    expect(state.workspace.modulesById['submodule-recovery'].requirementCount).toBe(1);
    expect(state.workspace.requirementsById['requirement-rf-01'].submoduleId).toBe('submodule-recovery');
    expect(state.selectedRequirementId).toBe('requirement-rf-01');
    expect(state.selectedModuleId).toBe(previousView.selectedModuleId);
    expect(state.focusedSubmoduleId).toBe(previousView.focusedSubmoduleId);
  });

  it('rehydrates module workspace and falls back to the next available requirement', () => {
    const store = createProjectWorkspaceStore(createWorkspaceFixture());

    store.getState().openRequirementDetail('requirement-rf-01');

    const replacementRequirement: ProjectRequirementRecord = {
      id: 'requirement-ri-01',
      code: 'RI-01',
      title: 'Pantalla de acceso',
      text: 'La interfaz deberá presentar un formulario claro de autenticación con campos y mensajes de error visibles.',
      moduleId: 'module-auth',
      submoduleId: 'submodule-login',
      type: 'Interfaz',
      level: 'Software',
      priority: 'Media',
      risk: 'Medio',
      difficulty: 'Fácil',
      status: 'En revisión',
      version: 1,
      derivedFromBusinessRequirementId: null,
      parentRequirementId: null,
      childRequirementIds: [],
      relatedRequirementIds: [],
      relations: [],
      acceptanceCriteria: [
        {
          id: 'criterion-ri-01-01',
          code: 'CA-01',
          text: 'El formulario deberá mostrar campos etiquetados y visibles en escritorio y móvil.',
        },
      ],
      justification: 'Hace explícita la parte visual del flujo de autenticación.',
      qualityStatus: { verified: false, issues: [], summary: '', score: null, state: 'pending' },
      qualityAnalysis: null,
      aiSuggestions: [],
      historySummary: '',
    };

    store.getState().replaceModulesWorkspace(
      [
        {
          id: 'module-auth',
          name: 'Autenticación y seguridad',
          description: '',
          parentId: null,
          sortOrder: 1,
          childIds: ['submodule-login', 'submodule-recovery'],
          requirementIds: [],
          requirementCount: 0,
        },
        {
          id: 'submodule-login',
          name: 'Inicio de sesión',
          description: '',
          parentId: 'module-auth',
          sortOrder: 1,
          childIds: [],
          requirementIds: ['requirement-ri-01'],
          requirementCount: 1,
        },
        {
          id: 'submodule-recovery',
          name: 'Recuperación de contraseña',
          description: '',
          parentId: 'module-auth',
          sortOrder: 2,
          childIds: [],
          requirementIds: [],
          requirementCount: 0,
        },
      ],
      [replacementRequirement],
    );

    const state = store.getState();

    expect(state.selectedRequirementId).toBe('requirement-ri-01');
    expect(state.workspace.requirementsById['requirement-ri-01']).toBeDefined();
  });

  it('keeps the selected requirement when upserting a different existing requirement (e.g. after relation sync)', () => {
    const base = createWorkspaceFixture();
    const reqA = base.requirementsById['requirement-rf-01'];
    const reqB: ProjectRequirementRecord = {
      ...reqA,
      id: 'requirement-rf-02',
      code: 'RF-02',
      title: 'Otro requerimiento',
      acceptanceCriteria: [],
      relatedRequirementIds: [],
      relations: [],
      childRequirementIds: [],
    };
    const workspace: ProjectWorkspaceData = {
      ...base,
      requirementsById: {
        ...base.requirementsById,
        [reqB.id]: reqB,
      },
      modulesById: {
        ...base.modulesById,
        'submodule-login': {
          ...base.modulesById['submodule-login'],
          requirementIds: ['requirement-rf-01', 'requirement-rf-02'],
          requirementCount: 2,
        },
      },
    };

    const store = createProjectWorkspaceStore(workspace);
    store.getState().selectRequirement('requirement-rf-01');

    store.getState().upsertRequirement({ ...reqA, version: 2 });
    store.getState().upsertRequirement({ ...reqB, text: 'Texto actualizado del RF-02.' });

    expect(store.getState().selectedRequirementId).toBe('requirement-rf-01');
  });
});
