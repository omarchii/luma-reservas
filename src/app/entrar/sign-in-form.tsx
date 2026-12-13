'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AUTH_BOTON, AUTH_CAMPO, AUTH_FORMA, AUTH_LIGA } from '@/components/auth-layout';
import { FieldMessage } from '@/components/kit/field-message';
import { Notice } from '@/components/kit/notice';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { checkEmail } from '@/lib/email-check';
import { NETWORK_ERROR, SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';
import { olvidarUltimas } from '@/lib/panel/ultimas-alumnas';

const MISMATCH = 'El correo o la contraseña no coinciden. Revísalos e intenta de nuevo.';
const DISABLED = 'Esta cuenta ya no tiene acceso al panel. Pídele a Gerencia que la active de nuevo.';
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
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [wasBlocked, setWasBlocked] = useState(false);

  // Si la sesión anterior se acabó sola, sus últimas alumnas abiertas y sus avisos no le quedan a quien entra ahora.
  useEffect(() => {
    olvidarUltimas();
    toast.dismiss();
  }, []);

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
          // El aviso se vuelve a montar en cada intento (arriba se hizo setAlert(null)) y al montarse se mece (.mece de Notice).
          setAlert({ kind: 'mismatch' });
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
    <form onSubmit={onSubmit} noValidate aria-labelledby="t-entrar" className={AUTH_FORMA}>
      <p aria-live="polite" className="sr-only">
        {spoken}
      </p>
      <div className={AUTH_CAMPO}>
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
          placeholder="tu correo"
          aria-invalid={fields.email || mismatch ? true : undefined}
          aria-describedby={fields.email ? 'email-msg' : showAlert ? 'form-error' : undefined}
          onChange={(e) => clearField('email', e.target.value)}
          required
        />
        <FieldMessage id="email-msg">{fields.email}</FieldMessage>
      </div>
      <div className={AUTH_CAMPO}>
        <Label htmlFor="password">Contraseña</Label>
        {/* Sin «Mostrar»: el Entrar aprobado (libre-d.js, formEntrar) trae la contraseña sola (bloque 12, 2026-12-12). */}
        <Input
          ref={passwordRef}
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="tu contraseña"
          aria-invalid={fields.password || mismatch ? true : undefined}
          aria-describedby={fields.password ? 'password-msg' : showAlert ? 'form-error' : undefined}
          onChange={(e) => clearField('password', e.target.value)}
          required
        />
        <FieldMessage id="password-msg">{fields.password}</FieldMessage>
      </div>
      {/* El error va después de la contraseña y antes del botón (c-err, libre-d.js:113). */}
      <div role="alert" id="form-error" className="empty:sr-only">
        {alert?.kind === 'mismatch' && <Notice tone="err">{MISMATCH}</Notice>}
        {alert?.kind === 'blocked' && blocked && <Notice tone="warn">{TOO_MANY_ATTEMPTS}</Notice>}
        {alert?.kind === 'disabled' && <Notice tone="err">{DISABLED}</Notice>}
        {alert?.kind === 'network' && <Notice tone="err">{NETWORK_ERROR}</Notice>}
        {alert?.kind === 'server' && <Notice tone="err">{SERVER_ERROR}</Notice>}
      </div>
      <Button
        type="submit"
        loading={pending}
        disabled={blocked}
        // Bloqueado: sigue enfocable (aria-disabled) para que el foco no se pierda; se apaga a .38 como el disabled.
        focusableWhenDisabled={blocked}
        className={AUTH_BOTON}
      >
        {pending ? 'Entrando…' : blocked ? `Podrás intentar en ${clock}` : 'Entrar'}
      </Button>
      <Link href="/olvide-mi-contrasena" className={buttonVariants({ variant: 'link', className: AUTH_LIGA })}>
        ¿Olvidaste tu contraseña?
      </Link>
    </form>
  );
}
