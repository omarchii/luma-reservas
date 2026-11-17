'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { AuthLayout } from '@/components/auth-layout';
import { FormError } from '@/components/form-error';
import { PasswordInput } from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

const NETWORK_ERROR = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.';

const TOO_SHORT = 'La contraseña necesita al menos 8 letras, números o signos.';
const TOO_LONG = 'La contraseña es demasiado larga (máximo 128).';

type FormErrorState = { message: string; field?: 'password' | 'confirm' };

function SetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get('token');
  const [error, setError] = useState<FormErrorState | null>(null);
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

  function fail(next: FormErrorState) {
    setError(next);
    if (next.field) {
      const el = document.getElementById(next.field) as HTMLInputElement | null;
      if (next.field === 'confirm' && el) el.value = '';
      el?.focus();
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get('password'));
    if (password.length < 8) {
      return fail({ message: TOO_SHORT, field: 'password' });
    }
    if (password !== String(form.get('confirm'))) {
      return fail({ message: 'Las dos contraseñas no son iguales. Escríbela otra vez.', field: 'confirm' });
    }
    if (password.length > 128) {
      return fail({ message: TOO_LONG, field: 'password' });
    }
    setPending(true);
    setError(null);
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token: token! });
      if (error) {
        if (!error.status) fail({ message: NETWORK_ERROR });
        else if (error.status === 429) fail({ message: 'Hiciste varios intentos. Espera un minuto y vuelve a intentar.' });
        else if (error.code === 'PASSWORD_TOO_SHORT') fail({ message: TOO_SHORT, field: 'password' });
        else if (error.code === 'PASSWORD_TOO_LONG') fail({ message: TOO_LONG, field: 'password' });
        else fail({ message: 'Este enlace ya no sirve. Pide uno nuevo.' });
        setPending(false);
        return;
      }
      // Sin setPending(false): el botón sigue desactivado hasta que cambie la página.
      router.replace('/entrar?listo=1');
    } catch {
      fail({ message: NETWORK_ERROR });
      setPending(false);
    }
  }

  const passwordInvalid = error?.field === 'password';
  const confirmInvalid = error?.field === 'confirm';
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Contraseña nueva</Label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          aria-invalid={passwordInvalid ? true : undefined}
          aria-describedby={passwordInvalid ? 'password-hint form-error' : 'password-hint'}
          required
        />
        <p id="password-hint" className="text-base text-muted-foreground">
          Al menos 8 letras, números o signos.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="confirm">Escríbela otra vez</Label>
        <PasswordInput
          id="confirm"
          name="confirm"
          autoComplete="new-password"
          aria-invalid={confirmInvalid ? true : undefined}
          aria-describedby={confirmInvalid ? 'form-error' : undefined}
          required
        />
      </div>
      <FormError id="form-error" message={error?.message ?? null} focusMessage={!error?.field} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar contraseña'}
      </Button>
    </form>
  );
}

export default function PonerContrasenaPage() {
  return (
    <AuthLayout title="Elige tu contraseña">
      <Suspense>
        <SetPasswordForm />
      </Suspense>
    </AuthLayout>
  );
}
