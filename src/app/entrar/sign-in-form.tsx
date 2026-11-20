'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { FieldMessage } from '@/components/kit/field-message';
import { Notice } from '@/components/kit/notice';
import { PasswordInput } from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { checkEmail } from '@/lib/email-check';
import { NETWORK_ERROR, SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';

const MISMATCH = 'El correo o la contraseña no coinciden. Revísalos e intenta de nuevo.';
const DISABLED = 'Tu cuenta está desactivada. Habla con una de las dueñas del estudio.';
/** Lo que dura el bloqueo del inicio de sesión (Better Auth: 5 intentos por minuto). */
const BLOCK_SECONDS = 60;
/** Cada cuánto se anuncia al lector de pantalla cuánto falta. */
const ANNOUNCE_EVERY = 15;

type Alert = { kind: 'mismatch' | 'disabled' | 'network' | 'blocked' | 'server' } | null;
type FieldErrors = { email?: string; password?: string };

export function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  const [alert, setAlert] = useState<Alert>(null);
  const [fields, setFields] = useState<FieldErrors>({});
  const [pending, setPending] = useState(false);
  const [left, setLeft] = useState(0); // segundos que faltan para poder intentar otra vez
  const [shakeKey, setShakeKey] = useState(0);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [wasBlocked, setWasBlocked] = useState(false);

  // Cuenta regresiva del bloqueo. Al llegar a cero el aviso se va solo y se puede intentar otra vez.
  const blocked = left > 0;
  useEffect(() => {
    if (!blocked) return;
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [blocked]);

  // Lo que oye el lector de pantalla: cada 15 s cuánto falta, y al final que ya puede intentar.
  // El texto cambia solo cuando cambia el tramo, así que no se anuncia cada segundo.
  const tramo = Math.ceil(left / ANNOUNCE_EVERY) * ANNOUNCE_EVERY;
  const spoken = blocked ? (tramo < BLOCK_SECONDS ? `Podrás intentar en ${tramo} segundos.` : '') : wasBlocked ? 'Ya puedes intentar de nuevo.' : '';

  // El temblor corto cuando no coinciden: se quita y se vuelve a poner la clase para repetirlo.
  useEffect(() => {
    const el = formRef.current;
    if (!shakeKey || !el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    const done = () => el.classList.remove('shake');
    el.addEventListener('animationend', done, { once: true });
    return () => el.removeEventListener('animationend', done);
  }, [shakeKey]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || blocked) return;
    setWasBlocked(false);
    const form = new FormData(e.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');

    // Primero lo que falta, sin preguntarle al servidor.
    const missing: FieldErrors = { email: checkEmail(email) ?? undefined, password: password ? undefined : 'Escribe tu contraseña.' };
    if (missing.email || missing.password) {
      setFields(missing);
      setAlert(null);
      (missing.email ? emailRef : passwordRef).current?.focus();
      return;
    }

    setFields({});
    setAlert(null);
    setPending(true);
    try {
      const { error } = await authClient.signIn.email({ email, password });
      if (error) {
        setPending(false);
        if (error.status === 429) {
          setAlert({ kind: 'blocked' });
          setLeft(BLOCK_SECONDS);
          setWasBlocked(true);
        } else if (error.code === 'FAILED_TO_CREATE_SESSION') {
          setAlert({ kind: 'disabled' });
        } else if (!error.status) {
          setAlert({ kind: 'network' });
        } else if (error.status === 401 || error.code === 'INVALID_EMAIL_OR_PASSWORD') {
          setAlert({ kind: 'mismatch' });
          setShakeKey((k) => k + 1);
          passwordRef.current?.focus();
          passwordRef.current?.select();
        } else {
          setAlert({ kind: 'server' });
        }
        return;
      }
      // Sin setPending(false): el botón sigue cargando hasta que cambie la página.
      router.replace(next);
      router.refresh();
    } catch {
      setAlert({ kind: 'network' });
      setPending(false);
    }
  }

  function clearField(name: keyof FieldErrors, value: string) {
    if (fields[name] && value) setFields((f) => ({ ...f, [name]: undefined }));
  }

  const mismatch = alert?.kind === 'mismatch';
  const showAlert = alert !== null && (alert.kind !== 'blocked' || blocked);
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      aria-labelledby="t-entrar"
      className="mt-6 flex flex-col gap-4 lg:mt-6.5 lg:gap-[18px]"
    >
      <div role="alert" id="form-error" className="empty:sr-only">
        {alert?.kind === 'mismatch' && <Notice tone="err">{MISMATCH}</Notice>}
        {alert?.kind === 'blocked' && blocked && <Notice tone="warn">{TOO_MANY_ATTEMPTS}</Notice>}
        {alert?.kind === 'disabled' && <Notice tone="err">{DISABLED}</Notice>}
        {alert?.kind === 'network' && <Notice tone="err">{NETWORK_ERROR}</Notice>}
        {alert?.kind === 'server' && <Notice tone="err">{SERVER_ERROR}</Notice>}
      </div>
      <p aria-live="polite" className="sr-only">
        {spoken}
      </p>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Correo</Label>
        <Input
          ref={emailRef}
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={fields.email || mismatch ? true : undefined}
          aria-describedby={fields.email ? 'email-msg' : showAlert ? 'form-error' : undefined}
          onChange={(e) => clearField('email', e.target.value)}
          required
        />
        <FieldMessage id="email-msg">{fields.email}</FieldMessage>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Contraseña</Label>
        <PasswordInput
          ref={passwordRef}
          id="password"
          name="password"
          autoComplete="current-password"
          aria-invalid={fields.password || mismatch ? true : undefined}
          aria-describedby={fields.password ? 'password-msg' : showAlert ? 'form-error' : undefined}
          onChange={(e) => clearField('password', e.target.value)}
          required
        />
        <FieldMessage id="password-msg">{fields.password}</FieldMessage>
      </div>

      <Button
        type="submit"
        size="lg"
        loading={pending}
        disabled={blocked}
        // Bloqueado: sigue enfocable (aria-disabled) para que el foco no se pierda, con el aspecto de deshabilitado.
        focusableWhenDisabled={blocked}
        className="w-full aria-disabled:not-aria-busy:bg-sunk aria-disabled:not-aria-busy:text-muted-foreground aria-disabled:not-aria-busy:shadow-[inset_0_0_0_1px_var(--line)] aria-disabled:not-aria-busy:hover:bg-sunk"
      >
        {pending ? 'Entrando…' : blocked ? `Podrás intentar en ${clock}` : 'Entrar'}
      </Button>
      <Link
        href="/olvide-mi-contrasena"
        className="inline-flex min-h-11 items-center self-center px-2.5 font-medium text-em underline decoration-1 underline-offset-4 hover:decoration-2"
      >
        Olvidé mi contraseña
      </Link>
    </form>
  );
}
