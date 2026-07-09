import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { tanstackStartCookies } from 'better-auth/tanstack-start';

import { env } from '#/env';
import { prisma } from '#/db';

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),

  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    },
  },

  plugins: [tanstackStartCookies()],
});

export type Session = typeof auth.$Infer.Session;
