import { describe, expect, it } from 'vitest';

import {
  BUSINESS_REQUIREMENT_QUALITY_SYSTEM_PROMPT,
  PROJECT_INITIAL_DATA_SYSTEM_PROMPT,
  REQUIREMENT_CORRECTION_SYSTEM_PROMPT,
  REQUIREMENT_QUALITY_SYSTEM_PROMPT,
  REQUIREMENT_SHORT_TITLE_SYSTEM_PROMPT,
} from './ai.prompts';

describe('PROJECT_INITIAL_DATA_SYSTEM_PROMPT', () => {
  it('sets the expected baseline quality guardrails', () => {
    expect(PROJECT_INITIAL_DATA_SYSTEM_PROMPT).toContain('Do not create a tiny placeholder project');
    expect(PROJECT_INITIAL_DATA_SYSTEM_PROMPT).toContain('Do not try to fully specify every module');
    expect(PROJECT_INITIAL_DATA_SYSTEM_PROMPT).toContain('Requirements must describe concrete initial functions');
    expect(PROJECT_INITIAL_DATA_SYSTEM_PROMPT).toContain('Glossary terms should be as complete as the context allows');
    expect(PROJECT_INITIAL_DATA_SYSTEM_PROMPT).toContain(
      'Every normal requirement must include two to four acceptance criteria',
    );
  });
});

describe('quality analysis prompts', () => {
  it('requires score gaps to explain what failed', () => {
    expect(BUSINESS_REQUIREMENT_QUALITY_SYSTEM_PROMPT).toContain(
      'If score is below 5, the message must explicitly state what failed or what is missing',
    );
    expect(REQUIREMENT_QUALITY_SYSTEM_PROMPT).toContain(
      'If score is below 5, it must explicitly state what failed or what is missing',
    );
    expect(REQUIREMENT_QUALITY_SYSTEM_PROMPT).toContain('reason: concrete reason when score is below 5');
  });

  it('keeps additional quality context scoped to the current requirement', () => {
    expect(BUSINESS_REQUIREMENT_QUALITY_SYSTEM_PROMPT).toContain(
      'Use other business requirements only to detect redundancy',
    );
    expect(BUSINESS_REQUIREMENT_QUALITY_SYSTEM_PROMPT).toContain(
      'Evaluate the current business requirement, not the whole business requirement set',
    );
    expect(REQUIREMENT_QUALITY_SYSTEM_PROMPT).toContain(
      'Use derived, same-module, and directly related requirements only to detect alignment',
    );
    expect(REQUIREMENT_QUALITY_SYSTEM_PROMPT).toContain(
      'Evaluate the current requirement, not the module or full requirement set',
    );
  });

  it('allows correction proposals to create, update, and delete acceptance criteria', () => {
    expect(REQUIREMENT_CORRECTION_SYSTEM_PROMPT).toContain(
      'use acceptanceCriteriaChanges to create, update, or delete criteria as needed',
    );
    expect(REQUIREMENT_CORRECTION_SYSTEM_PROMPT).toContain('use the exact criterionId from the prompt');
    expect(REQUIREMENT_CORRECTION_SYSTEM_PROMPT).toContain(
      'Use derived, same-module, and directly related requirements to preserve alignment',
    );
  });

  it('distinguishes correction summary from requirement justification', () => {
    expect(REQUIREMENT_CORRECTION_SYSTEM_PROMPT).toContain(
      'The justification field is the corrected requirement justification',
    );
    expect(REQUIREMENT_CORRECTION_SYSTEM_PROMPT).toContain(
      'Do not use the justification field to explain why you changed the requirement',
    );
  });
});

describe('REQUIREMENT_SHORT_TITLE_SYSTEM_PROMPT', () => {
  it('requires short scoped titles without adding unsupported context', () => {
    expect(REQUIREMENT_SHORT_TITLE_SYSTEM_PROMPT).toContain('Prefer 3 to 8 words');
    expect(REQUIREMENT_SHORT_TITLE_SYSTEM_PROMPT).toContain('Use only the supplied requirement information');
    expect(REQUIREMENT_SHORT_TITLE_SYSTEM_PROMPT).toContain('Do not include the requirement code');
  });
});
