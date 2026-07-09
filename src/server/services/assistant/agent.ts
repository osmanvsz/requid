import { Output, ToolLoopAgent, stepCountIs, tool } from 'ai';
import { z } from 'zod';

import { MEDIUM_TIER_AI_MODEL } from '#/constants';
import { PROJECT_ASSISTANT_SYSTEM_PROMPT } from '#/server/prompts/ai.prompts';
import { assistantAgentOutputSchema } from '#/server/schemas/assistant.schema';
import type {
  AssistantClarificationAnswer,
  AssistantClarificationRequestContent,
  AssistantContext,
  SendProjectAssistantMessageInput,
} from '#/server/schemas/assistant.schema';
import type { ProjectSnapshot } from './snapshot';
import { getEntityDetails, searchSnapshot } from './snapshot';

export function createProjectAssistantAgent(snapshot: ProjectSnapshot) {
  return new ToolLoopAgent({
    model: MEDIUM_TIER_AI_MODEL,
    instructions: PROJECT_ASSISTANT_SYSTEM_PROMPT,
    output: Output.object({
      schema: assistantAgentOutputSchema,
      name: 'project_assistant_response',
    }),
    stopWhen: stepCountIs(50),
    temperature: 0.2,
    tools: {
      getProjectSnapshot: tool({
        description: 'Read a compact snapshot of the active requirements project.',
        inputSchema: z.object({}),
        execute: async () => snapshot,
      }),
      searchProjectEntities: tool({
        description:
          'Search modules, requirements, business requirements, roles, and glossary terms in the active project.',
        inputSchema: z.object({
          query: z.string().trim().min(1),
          limit: z.number().int().min(1).max(20).optional().default(8),
        }),
        execute: async ({ query, limit }) => searchSnapshot(snapshot, query, limit),
      }),
      getEntityDetails: tool({
        description: 'Read details for one entity in the active project.',
        inputSchema: z.object({
          entityType: z.enum(['module', 'requirement', 'businessRequirement', 'role', 'glossaryTerm']),
          entityId: z.string().trim().min(1),
        }),
        execute: async ({ entityType, entityId }) => getEntityDetails(snapshot, entityType, entityId),
      }),
    },
  });
}

export function buildAssistantPrompt(input: SendProjectAssistantMessageInput, context: AssistantContext) {
  return [
    `Active project ID: ${input.projectId}`,
    `User request: ${input.prompt}`,
    'Visible UI context:',
    JSON.stringify(context, null, 2),
    'Use read-only tools before proposing changes unless the request can be answered without project details.',
    'If you propose changes, each change must be directly traceable to the user request.',
  ].join('\n\n');
}

export function buildClarificationAnswerPrompt(input: {
  projectId: string;
  clarification: AssistantClarificationRequestContent;
  answers: AssistantClarificationAnswer[];
  context: AssistantContext;
}) {
  return [
    `Active project ID: ${input.projectId}`,
    'The user answered the pending clarification. Continue the original assistant task using these answers.',
    'Clarification request:',
    JSON.stringify(input.clarification, null, 2),
    'User answers:',
    JSON.stringify(input.answers, null, 2),
    'Visible UI context:',
    JSON.stringify(input.context, null, 2),
    'Use read-only tools before proposing changes unless the continuation can be answered without project details.',
    'If the answers resolve the ambiguity, return a proposal or final response. Ask another structured clarification only if still blocked.',
  ].join('\n\n');
}
