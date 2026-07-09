import { zodSchema } from 'ai';
import { describe, expect, it } from 'vitest';

import {
  initialProjectDataGenerationSchema,
  projectInitialDataStatusResultSchema,
  requirementCorrectionSuggestionSchema,
  requirementQualityAnalysisResultSchema,
  requirementStructureSuggestionsResultSchema,
} from './ai.schema';

describe('AI response schemas', () => {
  it('keeps requirement quality nullable fields required for strict response_format', () => {
    const schema = zodSchema(requirementQualityAnalysisResultSchema).jsonSchema as {
      properties: {
        attributes: {
          items: {
            required: string[];
          };
        };
      };
    };

    expect(schema.properties.attributes.items.required).toEqual([
      'attribute',
      'score',
      'passed',
      'message',
      'reason',
      'recommendation',
    ]);
  });

  it('keeps requirement correction fields required for strict response_format', () => {
    const schema = zodSchema(requirementCorrectionSuggestionSchema).jsonSchema as {
      required: string[];
    };

    expect(schema.required).toEqual(['summary', 'title', 'description', 'justification', 'acceptanceCriteriaChanges']);
  });

  it('keeps structure suggestion nullable fields required for strict response_format', () => {
    const schema = zodSchema(requirementStructureSuggestionsResultSchema).jsonSchema as {
      properties: {
        relationSuggestions: {
          items: {
            required: string[];
          };
        };
        groupingSuggestions: {
          items: {
            required: string[];
          };
        };
      };
    };

    expect(schema.properties.relationSuggestions.items.required).toEqual([
      'targetRequirementId',
      'direction',
      'relationType',
      'title',
      'message',
      'rationale',
    ]);
    expect(schema.properties.groupingSuggestions.items.required).toEqual([
      'title',
      'message',
      'suggestedModuleName',
      'suggestedSubmoduleName',
      'rationale',
    ]);
  });

  it('keeps initial data nullable reference fields required for strict response_format', () => {
    const schema = zodSchema(initialProjectDataGenerationSchema).jsonSchema as {
      properties: {
        businessRequirements: {
          items: {
            required: string[];
          };
        };
        requirements: {
          items: {
            required: string[];
          };
        };
      };
    };

    expect(schema.properties.businessRequirements.items.required).toContain('categoryCode');
    expect(schema.properties.businessRequirements.items.required).toContain('sourceTypeCode');
    expect(schema.properties.requirements.items.required).toContain('derivedFromBusinessRequirementTempId');
  });

  it('rejects initial requirements that target missing submodules', () => {
    const valid = buildInitialProjectDataFixture();
    valid.requirements[0].moduleTempId = 'missing-submodule';

    const result = initialProjectDataGenerationSchema.safeParse(valid);

    expect(result.success).toBe(false);
    expect(result.error?.issues.some((issue) => issue.path.join('.') === 'requirements.0.moduleTempId')).toBe(true);
  });

  it('accepts the initial data status polling payload', () => {
    const result = projectInitialDataStatusResultSchema.safeParse({
      status: 'GENERATING',
      stage: 'GENERATING_INITIAL_DATA',
      stageMessage: 'Generando glosario, requerimientos de negocio, modulos y requerimientos...',
      progress: 55,
      error: null,
      warnings: [],
      startedAt: new Date('2026-05-11T12:00:00.000Z'),
      generatedAt: null,
      stageUpdatedAt: new Date('2026-05-11T12:01:00.000Z'),
    });

    expect(result.success).toBe(true);
  });
});

function buildInitialProjectDataFixture() {
  const businessRequirements = Array.from({ length: 8 }, (_, index) => ({
    tempId: `br-${index + 1}`,
    title: `Necesidad de negocio ${index + 1}`,
    description: `El negocio necesita cubrir la capacidad inicial numero ${index + 1} para operar el proceso principal con control suficiente.`,
    priority: 'HIGH',
    risk: 'MEDIUM',
    categoryCode: null,
    sourceTypeCode: null,
  }));

  const modules = Array.from({ length: 4 }, (_, moduleIndex) => ({
    tempId: `module-${moduleIndex + 1}`,
    name: `Modulo ${moduleIndex + 1}`,
    description: `Area principal del producto numero ${moduleIndex + 1} para organizar capacidades relacionadas.`,
    submodules: Array.from({ length: 2 }, (_unusedSubmodule, submoduleIndex) => ({
      tempId: `submodule-${moduleIndex + 1}-${submoduleIndex + 1}`,
      name: `Submodulo ${moduleIndex + 1}.${submoduleIndex + 1}`,
      description: `Area funcional concreta numero ${moduleIndex + 1}.${submoduleIndex + 1} para trabajo inicial.`,
    })),
  }));

  const submoduleIds = modules.flatMap((module) => module.submodules.map((submodule) => submodule.tempId));

  return {
    glossaryTerms: Array.from({ length: 8 }, (_, index) => ({
      term: `Termino ${index + 1}`,
      definition: `Definicion suficientemente clara del termino numero ${index + 1} dentro del dominio del proyecto.`,
    })),
    businessRequirements,
    modules,
    requirements: Array.from({ length: 25 }, (_, index) => ({
      title: `Requerimiento inicial ${index + 1}`,
      description: `El sistema debe permitir ejecutar la funcion inicial numero ${index + 1} bajo condiciones claras y verificables para el usuario objetivo.`,
      moduleTempId: submoduleIds[index % submoduleIds.length],
      type: 'FUNCTIONAL',
      level: 'SOFTWARE',
      priority: 'MEDIUM',
      risk: 'LOW',
      difficulty: 'MEDIUM',
      derivedFromBusinessRequirementTempId: businessRequirements[index % businessRequirements.length].tempId,
      justification: `Este requerimiento habilita una capacidad inicial necesaria para avanzar el proyecto numero ${index + 1}.`,
      acceptanceCriteria: [
        `Debe verificarse el resultado esperado de la funcion ${index + 1}.`,
        `Debe registrar una respuesta comprensible cuando la funcion ${index + 1} no pueda completarse.`,
      ],
    })),
  };
}
