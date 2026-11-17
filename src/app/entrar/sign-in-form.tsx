'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

const NETWORK_ERROR = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.';

export function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      const { error } = await authClient.signIn.email({
        email: String(form.get('email')).trim(),
        password: String(form.get('password')),
      });
      if (error) {
        if (error.status === 429) {
          setError('Hiciste varios intentos. Espera un minuto y vuelve a intentar.');
        } else if (error.code === 'FAILED_TO_CREATE_SESSION') {
          setError('Tu cuenta está desactivada. Habla con una de las dueñas del estudio.');
        } else if (!error.status) {
          setError(NETWORK_ERROR);
        } else {
          setError('El correo o la contraseña no coinciden. Revísalos e intenta de nuevo.');
        }
        return;
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Correo</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Contraseña</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Entrando…' : 'Entrar'}
      </Button>
      <Link href="/olvide-mi-contrasena" className="text-center text-primary underline underline-offset-4">
        Olvidé mi contraseña
      </Link>
    </form>
  );
}
