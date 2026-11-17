'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthLayout } from '@/components/auth-layout';
import { FormError } from '@/components/form-error';
import { authClient } from '@/lib/auth-client';

const NETWORK_ERROR = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.';

export default function OlvidePage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email')).trim();
    if (!email || !email.includes('@')) {
      setError('Escribe tu correo completo.');
      setFieldError(true);
      document.getElementById('email')?.focus();
      return;
    }
    setPending(true);
    setError(null);
    setFieldError(false);
    try {
      const { error } = await authClient.requestPasswordReset({ email, redirectTo: '/poner-contrasena' });
      if (error?.status === 429) {
        setError('Hiciste varios intentos. Espera un minuto y vuelve a intentar.');
      } else if (error && !error.status) {
        setError(NETWORK_ERROR);
      } else {
        // Siempre el mismo mensaje, exista o no el correo.
        setSent(true);
      }
      setPending(false);
    } catch {
      setError(NETWORK_ERROR);
      setPending(false);
    }
  }

  return (
    <AuthLayout title="Olvidé mi contraseña">
      {sent ? (
        <p className="text-lg">
          Si ese correo está registrado, te llegará un enlace para elegir una nueva contraseña. Revisa también la
          carpeta de spam.
        </p>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
          <p>Escribe tu correo y te mandamos un enlace.</p>
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Correo</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={error ? 'form-error' : undefined}
              required
            />
          </div>
          <FormError id="form-error" message={error} focusMessage={!fieldError} />
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? 'Enviando…' : 'Mandarme el enlace'}
          </Button>
        </form>
      )}
      <Link href="/entrar" className="mt-6 text-center text-primary underline underline-offset-4">
        Volver a entrar
      </Link>
    </AuthLayout>
  );
}
