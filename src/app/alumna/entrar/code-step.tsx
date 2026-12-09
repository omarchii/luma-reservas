'use client';

import { Clock, Info, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { ACodeInput } from '@/components/alumna/code-input';
import { ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { authMessage, CODE_NOT_ARRIVED, type AuthError } from '@/lib/alumna/auth-messages';
import { cn } from '@/lib/utils';

/** Cuánto espera para poder pedir otro código. */
const RESEND_SECONDS = 30;
/**
 * De 600 a 1023 px (D-58, tableta) las casillas y su renglón («Reenviar…» y «Cambiar correo») van en un bloque de 376
 * al centro: casillas de 56 × 60. En celular y en la ventana de computadora, a todo lo ancho como siempre.
 */
const BLOQUE_CODIGO = 'w-full min-[600px]:max-lg:mx-auto min-[600px]:max-lg:max-w-[376px]';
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
  // El código se mandó solo y no hubo respuesta (sin internet): el aviso bajo las casillas lleva el ícono de red.
  const [errorOffline, setErrorOffline] = useState(false);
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

  // Tras un código equivocado, el foco vuelve al cuadro con los números seleccionados: al escribir, el primero los
  // reemplaza. Va en un efecto (corre después del render en el que `busy` vuelve a false): en el render anterior el
  // cuadro sigue deshabilitado y el foco no se queda.
  const [refocus, setRefocus] = useState(0);
  useEffect(() => {
    if (refocus === 0) return;
    const el = document.getElementById('codigo') as HTMLInputElement | null;
    el?.focus();
    el?.select();
  }, [refocus]);

  async function check(value: string) {
    setResendFailed(false);
    setBusy(true);
    setError(null);
    setErrorCode(undefined);
    setErrorOffline(false);
    setSentAgain(false);
    const { error: failed } = await alumnaAuthClient.signIn.emailOtp({ email, otp: value }).catch(offline);
    if (failed) {
      setBusy(false);
      setError(authMessage(failed));
      setErrorCode(failed.code);
      setErrorOffline(!failed.status);
      if (failed.code === 'OTP_EXPIRED' || failed.code === 'TOO_MANY_ATTEMPTS') {
        setDead(true);
        setShake((n) => n + 1);
        return;
      }
      setShake((n) => n + 1);
      setRefocus((n) => n + 1);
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
      // Sin internet, el botón (o la liga) que se tocó queda marcado; los demás errores van bajo las casillas.
      if (!failed.status) setResendFailed(true);
      else {
        setError(authMessage(failed));
        setErrorCode(failed.code);
        setErrorOffline(false);
      }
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
      <div className={cn('flex flex-col gap-3', BLOQUE_CODIGO)}>
        <ACodeInput value={code} onChange={type} onComplete={check} disabled={busy || dead} dim={dead} error={!!error} shake={shake} errorId={error ? 'codigo-error' : undefined} />
        {error ? (
          <p id="codigo-error" role="alert" className="flex items-center justify-center gap-2 text-sm leading-[1.4] font-medium text-em">
            {errorOffline ? <WifiOff aria-hidden className="size-4 shrink-0" strokeWidth={1.8} /> : errorCode === 'OTP_EXPIRED' ? <Clock aria-hidden className="size-4 shrink-0" strokeWidth={1.8} /> : <Info aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />}
            {/* `.cod-m>span`: a la izquierda, junto a su ícono, y partido parejo. */}
            <span className="text-balance">{error}</span>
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
            {resendFailed ? <ASinInternet id="reenvio-falla" /> : null}
          </div>
          <div className="flex justify-center">
            <ATextLink onClick={onChangeEmail}>Cambiar correo</ATextLink>
          </div>
        </>
      ) : (
        <div className={cn('flex flex-col gap-2', BLOQUE_CODIGO)}>
          <div className="flex items-center justify-between gap-3">
            {wait > 0 && !error ? (
              <span className="text-sm text-(--a-txt2)">{`Reenviar en 0:${String(wait).padStart(2, '0')}`}</span>
            ) : (
              <ATextLink onClick={resend} disabled={busy} className={resendFailed ? 'text-em' : undefined} aria-describedby={resendFailed ? 'reenvio-falla' : undefined}>
                Enviarme otro código
              </ATextLink>
            )}
            <ATextLink onClick={onChangeEmail} disabled={busy}>
              Cambiar correo
            </ATextLink>
          </div>
          {resendFailed ? <ASinInternet id="reenvio-falla" /> : null}
        </div>
      )}
      {dead ? null : <p className="text-center text-sm leading-normal text-(--a-txt2)">{CODE_NOT_ARRIVED}</p>}
      {/* A3 del C8: al terminar «Reenviar en 0:…» la liga aparece sola; el lector lo dice una vez. Siempre en la página
          (vacío mientras corre la espera) para que el cambio se anuncie; escondido, no cambia cómo se ve. */}
      <p role="status" className="sr-only">
        {wait <= 0 && !dead ? 'Ya puedes pedir otro código.' : ''}
      </p>
    </>
  );
}
