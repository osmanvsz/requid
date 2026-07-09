import { env } from './env';

export const FAST_AI_MODEL = env.FAST_AI_MODEL ?? 'google/gemini-2.5-flash-lite';
export const LOW_TIER_AI_MODEL = env.LOW_TIER_AI_MODEL ?? 'google/gemini-3-flash';
export const MEDIUM_TIER_AI_MODEL = env.MEDIUM_TIER_AI_MODEL ?? 'openai/gpt-5.5';
export const HIGH_TIER_AI_MODEL = env.HIGH_TIER_AI_MODEL ?? 'openai/gpt-5.5';
export const X_HIGH_TIER_AI_MODEL = env.X_HIGH_TIER_AI_MODEL ?? 'openai/gpt-5.5';

export const models = [
  // google/gemini-3-flash
  {
    name: 'Gemini 3 Flash',
    value: 'google/gemini-3-flash',
  },
  // openai/gpt-5.3-codex
  {
    name: 'GPT-5.3 Codex',
    value: 'openai/gpt-5.3-codex',
  },
  // openai/gpt-5.4-mini
  {
    name: 'GPT-5.4 Mini',
    value: 'openai/gpt-5.4-mini',
  },
  // openai/gpt-5.4
  {
    name: 'GPT-5.4',
    value: 'openai/gpt-5.4',
  },
  // openai/gpt-5.5
  {
    name: 'GPT-5.5',
    value: 'openai/gpt-5.5',
  },
  // anthropic/claude-haiku-4.5
  {
    name: 'Claude Haiku 4.5',
    value: 'anthropic/claude-haiku-4.5',
  },
  // anthropic/claude-sonnet-4.6
  {
    name: 'Claude Sonnet 4.6',
    value: 'anthropic/claude-sonnet-4.6',
  },
  // anthropic/claude-opus-4.7
  {
    name: 'Claude Opus 4.7',
    value: 'anthropic/claude-opus-4.7',
  },
  // deepseek/deepseek-v4-flash
  {
    name: 'DeepSeek V4 Flash',
    value: 'deepseek/deepseek-v4-flash',
  },
  // deepseek/deepseek-v4-pro
  {
    name: 'DeepSeek V4 Pro',
    value: 'deepseek/deepseek-v4-pro',
  },
];
