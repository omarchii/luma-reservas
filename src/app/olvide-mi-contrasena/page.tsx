'use client';

import { ChevronLeft, CircleCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AUTH_BOTON, AUTH_CAMPO, AUTH_FORMA, AUTH_LIGA, AuthHeading, AuthLayout } from '@/components/auth-layout';
import { FieldMessage } from '@/components/kit/field-message';
import { Notice } from '@/components/kit/notice';
import { Seal } from '@/components/kit/seal';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { checkEmail } from '@/lib/email-check';
import { CORREOS_NO_SALEN, ENLACES_DEL_DIA, HOY_NO_SALEN, NETWORK_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';
import { resetLinkDurationText } from '@/lib/reset-link-duration';

type Alert = { tone: 'err' | 'warn'; message: string } | null;

export default function OlvidePage() {
  const [enviado, setEnviado] = useState(false);
  /** El último correo que mandó: si no le llegó y vuelve al formulario, ya está escrito. */
  const [ultimo, setUltimo] = useState('');
  const [alert, setAlert] = useState<Alert>(null);
  /** Los correos no están saliendo (`n-equ-*`) o ese correo llegó a su tope (`q-etp-*`): el renglón de apoyo se va. Al volver a mandar no regresa hasta saber. */
  const [sinApoyo, setSinApoyo] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  /** Volvió con «No me llegó»: el foco va al correo. En la primera carga no se mueve. */
  const volvioRef = useRef(false);

  // Al mandar el enlace, el foco pasa al título "Te lo mandamos"; al volver al formulario, al correo ya escrito
  // (el botón que tenía el foco desaparece y el foco caería en la página).
  useEffect(() => {
    if (enviado) document.getElementById('t-enviado')?.focus();
    else if (volvioRef.current) {
      volvioRef.current = false;
      emailRef.current?.focus();
    }
  }, [enviado]);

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
      const caido = error?.code === CORREOS_NO_SALEN;
      // Se cuenta por el correo escrito, tenga cuenta o no.
      const tope = error?.code === ENLACES_DEL_DIA;
      setSinApoyo(caido || tope);
      if (caido) {
        setAlert({ tone: 'err', message: `${HOY_NO_SALEN} Intenta más tarde o avísale a Gerencia.` });
      } else if (tope) {
        setAlert({ tone: 'err', message: 'Ya van varios enlaces para ese correo. Si no te llegan, contacta a Soporte.' });
      } else if (error?.status === 429) {
        setAlert({ tone: 'warn', message: TOO_MANY_ATTEMPTS });
      } else if (error && !error.status) {
        setAlert({ tone: 'err', message: NETWORK_ERROR });
      } else {
        // Siempre el mismo mensaje, exista o no el correo.
        setUltimo(email);
        setEnviado(true);
      }
      setPending(false);
    } catch {
      setAlert({ tone: 'err', message: NETWORK_ERROR });
      setPending(false);
    }
  }

  if (enviado) {
    return (
      <AuthLayout>
        <div className={AUTH_FORMA}>
          <Seal className="self-center">
            <CircleCheck />
          </Seal>
          <AuthHeading
            centered
            title="Te lo mandamos"
            id="t-enviado"
            focusable
            lead={
              <>
                {/* Sin el correo (duda 15): no confirma si tiene cuenta. */}
                Si ese correo tiene cuenta en el panel, te llega un enlace en unos minutos. Sirve {resetLinkDurationText()}. Si no te llega, contacta a Soporte.
              </>
            }
          />
          <Link href="/entrar" className={buttonVariants({ className: AUTH_BOTON })}>
            Volver a entrar
          </Link>
          <button
            type="button"
            onClick={() => {
              volvioRef.current = true;
              setEnviado(false);
            }}
            className={buttonVariants({ variant: 'link', className: AUTH_LIGA })}
          >
            No me llegó: mandarlo otra vez
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className={AUTH_FORMA}>
        <AuthHeading centered title="¿Olvidaste tu contraseña?" id="t-olvide" lead={sinApoyo ? undefined : 'Escribe tu correo y te mandamos un enlace para poner una nueva.'} />
        <form onSubmit={onSubmit} noValidate aria-labelledby="t-olvide" className={AUTH_FORMA}>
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
              defaultValue={ultimo}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? 'email-msg' : alert ? 'form-error' : undefined}
              onChange={(e) => {
                if (fieldError && e.target.value) setFieldError(null);
              }}
              required
            />
            <FieldMessage id="email-msg">{fieldError}</FieldMessage>
          </div>
          <div role="alert" id="form-error" className="empty:sr-only">
            {alert && <Notice tone={alert.tone}>{alert.message}</Notice>}
          </div>
          <Button type="submit" className={AUTH_BOTON} loading={pending}>
            {pending ? 'Enviando…' : 'Mandar el enlace'}
          </Button>
          <Link href="/entrar" className={buttonVariants({ variant: 'link', className: AUTH_LIGA })}>
            <ChevronLeft aria-hidden className="size-[1.125rem]" />
            Volver a entrar
          </Link>
        </form>
      </div>
    </AuthLayout>
  );
}
