'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormError } from '@/components/form-error';
import { PasswordInput } from '@/components/password-input';
import { authClient } from '@/lib/auth-client';

const NETWORK_ERROR = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.';

export function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    setMismatch(false);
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
          setMismatch(true);
          setError('El correo o la contraseña no coinciden. Revísalos e intenta de nuevo.');
        }
        setPending(false);
        return;
      }
      // Sin setPending(false): el botón sigue desactivado hasta que cambie la página.
      router.replace(next);
      router.refresh();
    } catch {
      setError(NETWORK_ERROR);
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Correo</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          aria-invalid={mismatch ? true : undefined}
          aria-describedby={error ? 'form-error' : undefined}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Contraseña</Label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          aria-invalid={mismatch ? true : undefined}
          aria-describedby={error ? 'form-error' : undefined}
          required
        />
      </div>
      <FormError id="form-error" message={error} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Entrando…' : 'Entrar'}
      </Button>
      <Link href="/olvide-mi-contrasena" className="text-center text-primary underline underline-offset-4">
        Olvidé mi contraseña
      </Link>
    </form>
  );
}
