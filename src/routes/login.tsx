import { useEffect, useRef, useState } from 'react';
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { AlertCircleIcon, Loader2Icon } from 'lucide-react';
import { z } from 'zod';

import { Alert, AlertDescription } from '#/components/ui/alert';
import { Button } from '#/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card';
import { signIn, useSession } from '#/lib/auth-client';

const searchSchema = z.object({
  redirect: z.string().optional(),
  error: z.string().optional(),
  error_description: z.string().optional(),
});

const LOGIN_ERROR_MESSAGES: Record<string, string> = {
  access_denied: 'Google rechazó o canceló el acceso. Intenta iniciar sesión nuevamente.',
  account_already_linked_to_different_user: 'Esta cuenta de Google ya está vinculada a otro usuario.',
  email_not_found: 'No se pudo obtener el correo electrónico de tu cuenta de Google.',
  invalid_callback_request: 'La respuesta del proveedor de autenticación no es válida. Intenta de nuevo.',
  invalid_code: 'No se pudo validar la respuesta de Google. Intenta iniciar sesión nuevamente.',
  no_callback_url: 'No se encontró la URL de retorno del inicio de sesión.',
  no_code: 'Google no devolvió el código necesario para completar el inicio de sesión.',
  oauth_provider_not_found: 'El proveedor de inicio de sesión no está configurado correctamente.',
  server_error: 'No se pudo conectar con el servidor. Intenta de nuevo más tarde.',
  state_not_found: 'La sesión de inicio de sesión expiró o no es válida. Intenta de nuevo.',
  unable_to_get_user_info: 'No se pudo obtener la información de tu cuenta de Google.',
  unable_to_link_account: 'No se pudo vincular la cuenta de Google con tu usuario.',
};

export const Route = createFileRoute('/login')({
  validateSearch: searchSchema,
  beforeLoad: async ({ context }) => {
    const session = (context as { session?: unknown }).session;
    if (session) {
      throw redirect({ to: '/' });
    }
  },
  component: LoginPage,
});

function LoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadingResetTimerRef = useRef<number | null>(null);
  const { data: session } = useSession();
  const router = useRouter();
  const { error: searchError, error_description: errorDescription } = Route.useSearch();

  const clearLoadingResetTimer = () => {
    if (loadingResetTimerRef.current === null) {
      return;
    }

    window.clearTimeout(loadingResetTimerRef.current);
    loadingResetTimerRef.current = null;
  };

  useEffect(() => {
    const message = getLoginErrorMessage(searchError, errorDescription);
    if (!message) return;

    setError(message);
    setIsLoading(false);
  }, [errorDescription, searchError]);

  useEffect(() => {
    if (!session) {
      return;
    }

    clearLoadingResetTimer();
    void router.navigate({ to: '/' });
  }, [router, session]);

  useEffect(() => {
    const resetLoadingWhenReturned = () => {
      if (!session) {
        setIsLoading(false);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        resetLoadingWhenReturned();
      }
    };

    window.addEventListener('pageshow', resetLoadingWhenReturned);
    window.addEventListener('focus', resetLoadingWhenReturned);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('pageshow', resetLoadingWhenReturned);
      window.removeEventListener('focus', resetLoadingWhenReturned);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearLoadingResetTimer();
    };
  }, [session]);

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setError(null);
    clearLoadingResetTimer();
    loadingResetTimerRef.current = window.setTimeout(() => {
      setIsLoading(false);
      loadingResetTimerRef.current = null;
    }, 30_000);

    try {
      const result = await signIn.social({ provider: 'google', callbackURL: '/', errorCallbackURL: '/login' });
      const failureMessage = getAuthClientFailureMessage(result);
      if (failureMessage) {
        setError(failureMessage);
        setIsLoading(false);
        clearLoadingResetTimer();
      }
    } catch (cause) {
      setError(getThrownAuthErrorMessage(cause));
      setIsLoading(false);
      clearLoadingResetTimer();
    }
  };

  if (session) {
    return null;
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-6">
        <div className="flex size-16 items-center justify-center rounded-xl border border-border bg-card shadow-md">
          <span className="text-3xl font-bold text-primary" style={{ fontFamily: 'Fraunces, serif' }}>
            R
          </span>
        </div>

        <Card className="w-80 gap-0 py-0">
          <CardHeader className="border-b px-6 py-5">
            <CardTitle className="text-center text-base font-medium">Inicia sesión en Requid</CardTitle>
            <CardDescription className="text-center text-xs">Usa tu cuenta de Google para continuar</CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-3 px-6 py-5">
            {error && (
              <Alert variant="destructive">
                <AlertCircleIcon />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <Button
              type="button"
              variant="outline"
              className="w-full justify-center gap-2.5"
              disabled={isLoading}
              onClick={handleGoogleSignIn}
            >
              {isLoading ? (
                <Loader2Icon data-icon="inline-start" className="animate-spin" />
              ) : (
                <GoogleIcon data-icon="inline-start" />
              )}
              {isLoading ? 'Iniciando sesión...' : 'Inicia sesión con Google'}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function getLoginErrorMessage(errorCode?: string | null, description?: string | null) {
  if (!errorCode) return null;
  const normalizedCode = errorCode.trim().toLowerCase();
  if (description?.trim()) return description.trim();
  return LOGIN_ERROR_MESSAGES[normalizedCode] ?? `No se pudo iniciar sesión. Motivo: ${normalizedCode}.`;
}

function getAuthClientFailureMessage(result: unknown) {
  if (!isRecord(result)) return null;
  const authError = result.error;
  if (!authError) return null;
  return getAuthErrorMessage(authError);
}

function getThrownAuthErrorMessage(cause: unknown) {
  const message = getAuthErrorMessage(cause);
  return message ?? 'No se pudo iniciar sesión. Revisa tu conexión e intenta de nuevo.';
}

function getAuthErrorMessage(error: unknown): string | null {
  if (typeof error === 'string') return getLoginErrorMessage(error);
  if (!isRecord(error)) return null;

  const message = typeof error.message === 'string' ? error.message.trim() : '';
  const code = typeof error.code === 'string' ? error.code.trim() : '';
  const statusText = typeof error.statusText === 'string' ? error.statusText.trim() : '';

  if (code) return getLoginErrorMessage(code, message || undefined);
  if (message) return message;
  if (statusText) return `No se pudo iniciar sesión. Motivo: ${statusText}.`;

  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function GoogleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true" {...props}>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
