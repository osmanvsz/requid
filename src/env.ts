import { createEnv } from '@t3-oss/env-core';
import { z } from 'zod';

const serverRuntimeEnv = typeof process !== 'undefined' ? process.env : {};

export const env = createEnv({
  server: {
    FAST_AI_MODEL: z.string().min(1).optional(),
    SERVER_URL: z.string().optional(),
    GCP_PROJECT_ID: z.string().min(1).optional(),
    GCS_BUCKET_NAME: z.string().min(1).optional(),
    GCS_KEY_FILE: z.string().min(1).optional(),
    DATABASE_URL: z.url().min(1),
    AI_GATEWAY_API_KEY: z.string().min(1).optional(),
    LOW_TIER_AI_MODEL: z.string().min(1).optional(),
    MEDIUM_TIER_AI_MODEL: z.string().min(1).optional(),
    HIGH_TIER_AI_MODEL: z.string().min(1).optional(),
    X_HIGH_TIER_AI_MODEL: z.string().min(1).optional(),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    BASE_URL: z.url(),
  },

  /**
   * The prefix that client-side variables must have. This is enforced both at
   * a type-level and at runtime.
   */
  clientPrefix: 'VITE_',

  client: {
    VITE_APP_TITLE: z.string().min(1).optional(),
  },

  /**
   * What object holds the environment variables at runtime. This is usually
   * `process.env` or `import.meta.env`.
   */
  runtimeEnv: {
    SERVER_URL: serverRuntimeEnv.SERVER_URL,
    GCP_PROJECT_ID: serverRuntimeEnv.GCP_PROJECT_ID,
    GCS_BUCKET_NAME: serverRuntimeEnv.GCS_BUCKET_NAME,
    GCS_KEY_FILE: serverRuntimeEnv.GCS_KEY_FILE,
    DATABASE_URL: serverRuntimeEnv.DATABASE_URL,
    VITE_APP_TITLE: import.meta.env.VITE_APP_TITLE,
    AI_GATEWAY_API_KEY: serverRuntimeEnv.AI_GATEWAY_API_KEY,
    LOW_TIER_AI_MODEL: serverRuntimeEnv.LOW_TIER_AI_MODEL,
    MEDIUM_TIER_AI_MODEL: serverRuntimeEnv.MEDIUM_TIER_AI_MODEL,
    HIGH_TIER_AI_MODEL: serverRuntimeEnv.HIGH_TIER_AI_MODEL,
    X_HIGH_TIER_AI_MODEL: serverRuntimeEnv.X_HIGH_TIER_AI_MODEL,
    BETTER_AUTH_SECRET: serverRuntimeEnv.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: serverRuntimeEnv.BETTER_AUTH_URL,
    GOOGLE_CLIENT_ID: serverRuntimeEnv.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: serverRuntimeEnv.GOOGLE_CLIENT_SECRET,
    BASE_URL: serverRuntimeEnv.BASE_URL,
  },

  /**
   * By default, this library will feed the environment variables directly to
   * the Zod validator.
   *
   * This means that if you have an empty string for a value that is supposed
   * to be a number (e.g. `PORT=` in a ".env" file), Zod will incorrectly flag
   * it as a type mismatch violation. Additionally, if you have an empty string
   * for a value that is supposed to be a string with a default value (e.g.
   * `DOMAIN=` in an ".env" file), the default value will never be applied.
   *
   * In order to solve these issues, we recommend that all new projects
   * explicitly specify this option as true.
   */
  emptyStringAsUndefined: true,
});
