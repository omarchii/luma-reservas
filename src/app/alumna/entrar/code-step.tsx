'use client';

import { Clock, Info, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { ACodeInput } from '@/components/alumna/code-input';
import { ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { ALUMNA_NETWORK_ERROR, authMessage, CODE_NOT_ARRIVED, type AuthError } from '@/lib/alumna/auth-messages';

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
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);
  // El código ya no sirve (venció o se acabaron los intentos): las casillas se apagan y toca pedir otro.
  const [dead, setDead] = useState(false);
  // Pedir otro código falló sin internet: el botón queda marcado.
  const [resendFailed, setResendFailed] = useState(false);
  const [shake, setShake] = useState(0);
  const [sentAgain, setSentAgain] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // Al vencer el código, el foco va al botón que lo reemplaza; al reenviar bien, vuelve a las casillas.
  const wasDead = useRef(false);
  useEffect(() => {
    if (dead) document.getElementById('otro-codigo')?.focus();
    else if (wasDead.current) document.getElementById('codigo')?.focus();
    wasDead.current = dead;
  }, [dead]);

  async function check(value: string) {
    setBusy(true);
    setError(null);
    setErrorCode(undefined);
    setSentAgain(false);
    const { error: failed } = await alumnaAuthClient.signIn.emailOtp({ email, otp: value }).catch(offline);
    if (failed) {
      setBusy(false);
      setError(authMessage(failed));
      setErrorCode(failed.code);
      if (failed.code === 'OTP_EXPIRED' || failed.code === 'TOO_MANY_ATTEMPTS') {
        setDead(true);
        setShake((n) => n + 1);
        return;
      }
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
    setResendFailed(false);
    const { error: failed } = await alumnaAuthClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' }).catch(offline);
    setResending(false);
    if (failed) {
      if (dead && !failed.status) setResendFailed(true);
      else setError(authMessage(failed));
      return;
    }
    setError(null);
    setDead(false);
    setCode('');
    setSentAgain(true);
    setWait(RESEND_SECONDS);
  }

  return (
    <>
      <ASheetHeader title="Escribe tu código." lead={`Lo mandamos a ${email}.`} />
      <div className="flex flex-col gap-3">
        <ACodeInput value={code} onChange={type} onComplete={check} disabled={busy || dead} dim={dead} error={!!error} shake={shake} errorId={error ? 'codigo-error' : undefined} />
        {error ? (
          <p id="codigo-error" role="alert" className="flex items-center justify-center gap-2 text-center text-sm leading-[1.4] font-medium text-em">
            {errorCode === 'OTP_EXPIRED' ? <Clock aria-hidden className="size-4 shrink-0" strokeWidth={1.8} /> : <Info aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />}
            {error}
          </p>
        ) : null}
      </div>
      <p role="status" className="text-center text-sm text-(--a-txt2) empty:hidden">
        {busy ? 'Entrando…' : sentAgain ? 'Te mandamos un código nuevo.' : ''}
      </p>
      {dead ? (
        <>
          <div className="flex flex-col gap-2">
            <AButton id="otro-codigo" block onClick={resend} loading={resending} failed={resendFailed} aria-describedby={resendFailed ? 'reenvio-falla' : undefined}>
              Enviarme otro código
            </AButton>
            {resendFailed ? (
              <AButtonError id="reenvio-falla" icon={WifiOff}>
                {ALUMNA_NETWORK_ERROR}
              </AButtonError>
            ) : null}
          </div>
          <div className="flex justify-center">
            <ATextLink onClick={onChangeEmail}>Cambiar correo</ATextLink>
          </div>
        </>
      ) : (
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
      )}
      {dead ? null : <p className="text-center text-sm leading-normal text-(--a-txt2)">{CODE_NOT_ARRIVED}</p>}
    </>
  );
}
