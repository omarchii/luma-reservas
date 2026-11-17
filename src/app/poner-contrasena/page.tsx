'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

const NETWORK_ERROR = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.';

function SetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get('token');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!token || params.get('error')) {
    return (
      <p className="text-lg">
        Este enlace ya no sirve. Pídele a la dueña que te lo mande de nuevo, o{' '}
        <Link href="/olvide-mi-contrasena" className="text-primary underline">
          pide uno nuevo aquí
        </Link>
        .
      </p>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get('password'));
    if (password.length < 8) return setError('La contraseña necesita al menos 8 letras, números o signos.');
    if (password !== String(form.get('confirm'))) return setError('Las dos contraseñas no son iguales.');
    setPending(true);
    setError(null);
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token: token! });
      if (error) {
        if (!error.status) setError(NETWORK_ERROR);
        else if (error.status === 429) setError('Hiciste varios intentos. Espera un minuto y vuelve a intentar.');
        else setError('Este enlace ya no sirve. Pide uno nuevo.');
        return;
      }
      router.replace('/entrar?listo=1');
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Contraseña nueva</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          aria-describedby="password-hint"
          required
        />
        <p id="password-hint" className="text-sm text-muted-foreground">
          Al menos 8 letras, números o signos.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="confirm">Escríbela otra vez</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar contraseña'}
      </Button>
    </form>
  );
}

export default function PonerContrasenaPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12">
      <h1 className="mb-6 font-heading text-4xl">Elige tu contraseña</h1>
      <Suspense>
        <SetPasswordForm />
      </Suspense>
    </main>
  );
}
