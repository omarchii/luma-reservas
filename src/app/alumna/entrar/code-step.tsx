'use client';

import { Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ACodeInput } from '@/components/alumna/code-input';
import { ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { authMessage, CODE_NOT_ARRIVED, type AuthError } from '@/lib/alumna/auth-messages';

/** Cuánto espera para poder pedir otro código. */
const RESEND_SECONDS = 30;
const offline = (): { error: AuthError } => ({ error: {} });

type Props = {
  email: string;
  onChangeEmail: () => void;
  /** El código era el bueno y ya hay sesión. */
  onEntered: () => Promise<void>;
};

/**
 * Escribe tu código (renglón 3 de computadora). Al sexto número entra sola, sin botón. Si el código no es, las
 * casillas se sacuden y el aviso va pegado a ellas, en tierra (`codigoErrPc` con «pegado a las casillas»).
 */
export function CodeStep({ email, onChangeEmail, onEntered }: Props) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [sentAgain, setSentAgain] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function check(value: string) {
    setBusy(true);
    setError(null);
    setSentAgain(false);
    const { error: failed } = await alumnaAuthClient.signIn.emailOtp({ email, otp: value }).catch(offline);
    if (failed) {
      setBusy(false);
      setError(authMessage(failed));
      setShake((n) => n + 1);
      // Los números se quedan a la vista y seleccionados: al escribir, el primero los reemplaza.
      requestAnimationFrame(() => {
        const el = document.getElementById('codigo') as HTMLInputElement | null;
        el?.focus();
        el?.select();
      });
      return;
    }
    // Sigue «Entrando…» hasta que la hoja cambie de paso o la página se vaya.
    await onEntered();
  }

  function type(value: string) {
    if (error) setError(null);
    setCode(value);
  }

  async function resend() {
    // Dos toques seguidos mandarían dos códigos.
    if (resending) return;
    setResending(true);
    setError(null);
    const { error: failed } = await alumnaAuthClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' }).catch(offline);
    setResending(false);
    if (failed) {
      setError(authMessage(failed));
      return;
    }
    setCode('');
    setSentAgain(true);
    setWait(RESEND_SECONDS);
  }

  return (
    <>
      <ASheetHeader title="Escribe tu código." lead={`Lo mandamos a ${email}.`} />
      <div className="flex flex-col gap-3">
        <ACodeInput value={code} onChange={type} onComplete={check} disabled={busy} error={!!error} shake={shake} errorId={error ? 'codigo-error' : undefined} />
        {error ? (
          <p id="codigo-error" role="alert" className="flex items-center justify-center gap-2 text-center text-sm leading-[1.4] font-medium text-em">
            <Info aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            {error}
          </p>
        ) : null}
      </div>
      <p role="status" className="text-center text-sm text-(--a-txt2) empty:hidden">
        {busy ? 'Entrando…' : sentAgain ? 'Te mandamos un código nuevo.' : ''}
      </p>
      <div className="flex items-center justify-between gap-3">
        {wait > 0 && !error ? (
          <span className="text-sm text-(--a-txt2)">Reenviar en 0:{String(wait).padStart(2, '0')}</span>
        ) : (
          <ATextLink onClick={resend} disabled={busy}>
            Enviarme otro código
          </ATextLink>
        )}
        <ATextLink onClick={onChangeEmail} disabled={busy}>
          Cambiar correo
        </ATextLink>
      </div>
      <p className="text-center text-sm leading-normal text-(--a-txt2)">{CODE_NOT_ARRIVED}</p>
    </>
  );
}
