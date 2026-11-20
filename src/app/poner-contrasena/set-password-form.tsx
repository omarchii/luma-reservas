'use client';

import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AuthHeading } from '@/components/auth-layout';
import { FieldMessage } from '@/components/kit/field-message';
import { Notice } from '@/components/kit/notice';
import { PasswordInput } from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { NETWORK_ERROR, SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';
import { passwordRules } from '@/lib/password-rules';
import { cn } from '@/lib/utils';
import { ExpiredLink } from './expired-link';

const MISSING_RULE = 'Escribe al menos 8 letras, números o signos.';
const TOO_LONG = 'Es demasiado larga: usa máximo 128 letras, números o signos.';
/** Solo estos dos quieren decir que el enlace ya no sirve (venció, ya se usó o la cuenta ya no existe). */
const EXPIRED_CODES = ['INVALID_TOKEN', 'USER_NOT_FOUND'];

export function SetPasswordForm({ token, firstName, email }: { token: string; firstName: string; email: string }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [alert, setAlert] = useState<{ tone: 'err' | 'warn'; message: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [expired, setExpired] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const rules = passwordRules(password);

  // Si el enlace venció mientras escribía, el foco pasa al título que lo explica.
  useEffect(() => {
    if (expired) document.getElementById('t-vencido')?.focus();
  }, [expired]);

  if (expired) return <ExpiredLink />;

  function fail(message: string) {
    setFieldError(message);
    inputRef.current?.focus();
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    if (!rules.ok) return fail(MISSING_RULE);
    if (password.length > 128) return fail(TOO_LONG);
    setFieldError(null);
    setAlert(null);
    setPending(true);
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token });
      if (error) {
        setPending(false);
        if (!error.status) setAlert({ tone: 'err', message: NETWORK_ERROR });
        else if (error.status === 429) setAlert({ tone: 'warn', message: TOO_MANY_ATTEMPTS });
        else if (error.code === 'PASSWORD_TOO_SHORT') fail(MISSING_RULE);
        else if (error.code === 'PASSWORD_TOO_LONG') fail(TOO_LONG);
        else if (error.code && EXPIRED_CODES.includes(error.code)) setExpired(true);
        else setAlert({ tone: 'err', message: SERVER_ERROR });
        return;
      }
      // Guardada. Entra de una vez; si no se puede (cuenta desactivada, límite de intentos), va a Entrar con el aviso.
      // Sin setPending(false): el botón sigue cargando hasta que cambie la página.
      const signIn = await authClient.signIn.email({ email, password }).catch(() => null);
      if (signIn && !signIn.error) {
        router.replace('/panel');
        router.refresh();
      } else {
        router.replace('/entrar?listo=1');
      }
    } catch {
      setAlert({ tone: 'err', message: NETWORK_ERROR });
      setPending(false);
    }
  }

  return (
    <>
      <AuthHeading
        eyebrow={firstName ? `Hola, ${firstName}` : undefined}
        title="Elige tu"
        highlight="contraseña"
        id="t-elegir"
        lead={
          <>
            Con ella vas a entrar al panel con tu correo <b className="font-medium [overflow-wrap:anywhere] text-ink">{email}</b>.
          </>
        }
      />
      <form onSubmit={onSubmit} noValidate aria-labelledby="t-elegir" className="mt-6 flex flex-col gap-4 lg:mt-6.5 lg:gap-[18px]">
        <div role="alert" id="form-error" className="empty:sr-only">
          {alert && <Notice tone={alert.tone}>{alert.message}</Notice>}
        </div>
        {/* Para que el gestor de contraseñas la guarde con su correo. */}
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Contraseña nueva</Label>
          <PasswordInput
            ref={inputRef}
            id="password"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setFieldError(null);
            }}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? 'password-rules password-msg' : 'password-rules'}
            required
          />
          <FieldMessage id="password-msg">{fieldError}</FieldMessage>
        </div>
        <ul id="password-rules" className="-mt-1 flex flex-col gap-1.5">
          <Rule ok={rules.length}>Al menos 8 letras, números o signos</Rule>
        </ul>
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          {pending ? 'Guardando…' : 'Guardar y entrar'}
        </Button>
      </form>
    </>
  );
}

function Rule({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={cn('flex items-center gap-[9px] transition-colors duration-[var(--t-fast)]', ok ? 'text-ok' : 'text-muted-foreground')}>
      <span
        aria-hidden
        className={cn(
          'grid size-[22px] flex-none place-items-center rounded-full transition-[background-color,box-shadow,transform] duration-[var(--t-sheet)] ease-[var(--e-spring)] motion-reduce:transition-none',
          ok ? 'scale-[1.08] bg-ok text-white' : 'text-transparent shadow-[inset_0_0_0_1.5px_var(--field)]',
        )}
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
      {children}
      <span className="sr-only">{ok ? ' (lista)' : ' (falta)'}</span>
    </li>
  );
}
