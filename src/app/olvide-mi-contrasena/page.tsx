'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

const NETWORK_ERROR = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.';

export default function OlvidePage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email')).trim();
    if (!email || !email.includes('@')) {
      setError('Escribe tu correo completo.');
      return;
    }
    setPending(true);
    setError(null);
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
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12">
      <h1 className="mb-4 font-heading text-4xl">Olvidé mi contraseña</h1>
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
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? 'Enviando…' : 'Mandarme el enlace'}
          </Button>
        </form>
      )}
      <Link href="/entrar" className="mt-6 text-center text-primary underline underline-offset-4">
        Volver a entrar
      </Link>
    </main>
  );
}
