import { Outlet, createFileRoute, redirect } from '@tanstack/react-router';

import { getSession } from '#/lib/auth.functions';

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async ({ location }) => {
    const result = await getSession();

    if (!result.ok) {
      throw redirect({
        to: '/login',
        search: {
          redirect: location.href,
          ...(result.reason === 'server_error' ? { error: 'server_error' } : {}),
        },
      });
    }

    return { user: result.session.user };
  },
  component: () => <Outlet />,
});
