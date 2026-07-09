import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { auth } from '#/lib/auth';
import { jsonError } from '#/server/http/api-response';
import { jsonSseResponse } from '#/server/http/sse';
import { streamRequirementPostCreate } from '#/server/services/project.service';

const postCreateStreamBodySchema = z
  .object({
    target: z.enum(['requirement', 'businessRequirement']),
    requirementId: z.cuid('ID de requerimiento invalido').nullable().optional(),
    businessRequirementId: z.cuid('ID de requerimiento de negocio invalido').nullable().optional(),
    generateTitle: z.boolean().optional().default(false),
    analyzeQuality: z.boolean().optional().default(true),
    suggestStructure: z.boolean().optional().default(false),
  })
  .superRefine((input, context) => {
    if (input.target === 'requirement' && !input.requirementId) {
      context.addIssue({
        code: 'custom',
        path: ['requirementId'],
        message: 'ID de requerimiento requerido.',
      });
    }

    if (input.target === 'businessRequirement' && !input.businessRequirementId) {
      context.addIssue({
        code: 'custom',
        path: ['businessRequirementId'],
        message: 'ID de requerimiento de negocio requerido.',
      });
    }
  });

export const Route = createFileRoute('/api/v1/projects/$projectId/requirements/post-create-stream')({
  server: {
    handlers: {
      POST: async ({
        request,
        params,
      }: {
        request: Request;
        params: {
          projectId: string;
        };
      }) => {
        const session = await auth.api.getSession({ headers: request.headers });

        if (!session) {
          return jsonError('Unauthorized', 401);
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return jsonError('El cuerpo de la solicitud no es JSON valido.', 400);
        }

        const parsed = postCreateStreamBodySchema.safeParse(body);

        if (!parsed.success) {
          return jsonError('Solicitud invalida.', 400, { issues: parsed.error.issues });
        }

        return jsonSseResponse(
          (writer) =>
            streamRequirementPostCreate(
              session.session.userId,
              {
                projectId: params.projectId,
                ...parsed.data,
              },
              (event, data) => writer.event(event, data),
              { signal: request.signal },
            ),
          { signal: request.signal },
        );
      },
    },
  },
});
