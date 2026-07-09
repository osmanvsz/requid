import { createServerFn } from '@tanstack/react-start';

import { generateClarifyingQuestionsSchema, messageLlmSchema } from '#/server/schemas/ai.schema';
import { generateClarifyingQuestions, sendMessageToLlm } from '#/server/services/ai.service';
import { requireSession } from '#/server/auth';

export const messageLlmFn = createServerFn({
  method: 'POST',
})
  .inputValidator(messageLlmSchema)
  .handler(async ({ data }) => {
    await requireSession();
    return sendMessageToLlm(data.prompt);
  });

export const generateClarifyingQuestionsFn = createServerFn({
  method: 'POST',
})
  .inputValidator(generateClarifyingQuestionsSchema)
  .handler(async ({ data }) => {
    await requireSession();
    return generateClarifyingQuestions(data);
  });
