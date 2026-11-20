'use client';

import { ArrowLeft, MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AuthHeading, AuthLayout } from '@/components/auth-layout';
import { FieldMessage } from '@/components/kit/field-message';
import { Notice } from '@/components/kit/notice';
import { Seal } from '@/components/kit/seal';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { checkEmail } from '@/lib/email-check';
import { NETWORK_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';
import { resetLinkDurationText } from '@/lib/reset-link-duration';

type Alert = { tone: 'err' | 'warn'; message: string } | null;

export default function OlvidePage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [alert, setAlert] = useState<Alert>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);

  // Al mandar el enlace, el foco pasa al título "Revisa tu correo".
  useEffect(() => {
    if (sentTo) sentRef.current?.focus();
  }, [sentTo]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
    const missing = checkEmail(email);
    if (missing) {
      setFieldError(missing);
      setAlert(null);
      emailRef.current?.focus();
      return;
    }
    setPending(true);
    setAlert(null);
    setFieldError(null);
    try {
      const { error } = await authClient.requestPasswordReset({ email, redirectTo: '/poner-contrasena' });
      if (error?.status === 429) {
        setAlert({ tone: 'warn', message: TOO_MANY_ATTEMPTS });
      } else if (error && !error.status) {
        setAlert({ tone: 'err', message: NETWORK_ERROR });
      } else {
        // Siempre el mismo mensaje, exista o no el correo.
        setSentTo(email);
      }
      setPending(false);
    } catch {
      setAlert({ tone: 'err', message: NETWORK_ERROR });
      setPending(false);
    }
  }

  if (sentTo) {
    return (
      <AuthLayout>
        <Seal tone="accent">
          <MailCheck />
        </Seal>
        <div className="mt-4.5">
          <h1 ref={sentRef} tabIndex={-1} id="t-enviado" className="text-4xl outline-none lg:text-[46px]">
            Revisa tu <em className="hl">correo</em>
          </h1>
        </div>
        <p role="status" className="mt-2.5 text-[17px] text-muted-foreground">
          Si <b className="font-medium [overflow-wrap:anywhere] text-ink">{sentTo}</b> tiene cuenta en el panel, en unos minutos le llega un
          enlace para elegir una contraseña nueva. El enlace sirve durante {resetLinkDurationText()}.
        </p>
        <div className="mt-6 flex flex-col">
          <Link href="/entrar" className={buttonVariants({ variant: 'outline', size: 'lg', className: 'w-full' })}>
            Volver a entrar
          </Link>
        </div>
        <p className="mt-5.5 border-t border-border pt-4.5 text-muted-foreground">¿No llega? Revisa tu carpeta de correo no deseado.</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <Link
        href="/entrar"
        className="mb-1 inline-flex min-h-12 items-center gap-2 font-medium text-muted-foreground no-underline outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-[var(--em)]"
      >
        <ArrowLeft aria-hidden className="size-5" />
        Volver a entrar
      </Link>
      <AuthHeading
        title="Olvidé mi"
        highlight="contraseña"
        id="t-olvide"
        lead="Escribe tu correo y te mandamos un enlace para elegir una nueva."
      />
      <form onSubmit={onSubmit} noValidate aria-labelledby="t-olvide" className="mt-6 flex flex-col gap-4 lg:mt-6.5 lg:gap-[18px]">
        <div role="alert" aria-live="assertive" id="form-error" className="empty:hidden">
          {alert && <Notice tone={alert.tone}>{alert.message}</Notice>}
        </div>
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
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? 'email-msg' : alert ? 'form-error' : undefined}
            onChange={(e) => {
              if (fieldError && e.target.value) setFieldError(null);
            }}
            required
          />
          <FieldMessage id="email-msg">{fieldError}</FieldMessage>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          {pending ? 'Enviando…' : 'Mandarme el enlace'}
        </Button>
      </form>
    </AuthLayout>
  );
}
