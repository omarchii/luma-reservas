'use client';

import { useEffect, useRef, useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { NoTeLlega } from '@/components/alumna/aviso-correos';
import { ACodeError, ACodeInput, BLOQUE_CODIGO, LIGAS_CODIGO } from '@/components/alumna/code-input';
import { CorreoMandado } from '@/components/alumna/correo-mandado';
import { ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { CODIGOS_DEL_DIA, authMessage, type AuthError } from '@/lib/alumna/auth-messages';
import { NO_LLEGA, OTRO_MANDADO, apoyoDelCodigo } from '@/lib/alumna/codigo-apoyo';
import { cn } from '@/lib/utils';

/** Cuánto espera para poder pedir otro código. */
const RESEND_SECONDS = 30;
const offline = (): { error: AuthError } => ({ error: {} });

type Props = {
  email: string;
  onChangeEmail: () => void;
  /** El código era el bueno y ya hay sesión. */
  onEntered: () => Promise<void>;
  /** «Entrando…» empieza (`true`) o el código no era (`false`): mientras entra, la hoja no se cierra. */
  onEntrando?: (entrando: boolean) => void;
  /** WhatsApp con «no me llega el código», para «¿No te llega?». */
  waCodigo: string | null;
};

/**
 * Escribe tu código (renglón 3 de computadora). Al sexto número entra sola, sin botón. Si el código no es, las
 * casillas se sacuden y el aviso va pegado a ellas, en tierra; lo que escriba después empieza de nuevo (`ACodeInput`).
 */
export function CodeStep({ email, onChangeEmail, onEntered, onEntrando, waCodigo }: Props) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);
  // El código se mandó solo y no hubo respuesta (sin internet): el aviso bajo las casillas lleva el ícono de red.
  const [errorOffline, setErrorOffline] = useState(false);
  // El código que el servidor ya dijo que no es: el mismo no se vuelve a mandar. Con cualquier otro error (sin internet, el
  // servidor falló, muchos intentos por minuto) no se supo, y pegarlo otra vez sí lo manda.
  const [rejected, setRejected] = useState<string | null>(null);
  // El código ya no sirve (venció o se acabaron los intentos): las casillas se apagan y toca pedir otro.
  const [dead, setDead] = useState(false);
  // Pedir otro código falló sin internet: el botón queda marcado.
  const [resendFailed, setResendFailed] = useState(false);
  const [shake, setShake] = useState(0);
  const [sentAgain, setSentAgain] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);
  // Pedir otro volvió a fallar: el aviso se monta de nuevo para que el lector de pantalla lo diga aunque el texto sea el mismo.
  const [fallas, setFallas] = useState(0);
  // Si ya salió «¿No llega? Búscalo en Spam.» con este código (abajo, junto a `apoyoDelCodigo`).
  const [spamSalio, setSpamSalio] = useState(false);
  // Ya pidió otro código (haya salido o no): «¿No te llega? Escríbenos por WhatsApp» se queda (página 4, `q-cod-*`).
  const [pidioOtro, setPidioOtro] = useState(false);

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

  // Tras un código equivocado, el foco vuelve al cuadro con los números seleccionados: lo que escriba los reemplaza
  // (`ACodeInput` los quita aunque la selección se pierda). Va en un efecto (corre después del render en el que `busy` vuelve a false): en el render anterior el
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
    onEntrando?.(true);
    setError(null);
    setErrorCode(undefined);
    setErrorOffline(false);
    setSentAgain(false);
    const { error: failed } = await alumnaAuthClient.signIn.emailOtp({ email, otp: value }).catch(offline);
    if (failed) {
      setBusy(false);
      onEntrando?.(false);
      setError(authMessage(failed));
      setErrorCode(failed.code);
      setErrorOffline(!failed.status);
      if (failed.code === 'INVALID_OTP') setRejected(value);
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
    if (!failed || failed.status) setPidioOtro(true);
    if (failed) {
      // Sin internet, el botón (o la liga) que se tocó queda marcado; los demás errores van bajo las casillas.
      if (!failed.status) setResendFailed(true);
      else {
        setError(authMessage(failed));
        setErrorCode(failed.code);
        setErrorOffline(false);
        setFallas((n) => n + 1);
        // El tope del día: casillas vacías en tierra, como un código que no coincide (`q-cod-*`, «llegó al tope»). El que ya tiene sigue sirviendo.
        if (failed.code === CODIGOS_DEL_DIA) {
          setCode('');
          if (!dead) setRefocus((n) => n + 1);
        }
      }
      return;
    }
    setError(null);
    setDead(false);
    setRejected(null);
    setCode('');
    setSentAgain(true);
    // Un código nuevo empieza su propio ciclo: «Te mandamos otro…», luego el correo y Spam a los 15 s.
    setSpamSalio(false);
    setWait(RESEND_SECONDS);
  }

  // A los 15 segundos de mandado (el reloj de «Reenviar» empieza en 30), el renglón cambia a Spam en su lugar (`l-cod`).
  // Espera mientras hay algún número en las casillas o mientras dice «Entrando…»; una vez que salió a la vista, se queda
  // aunque luego escriba o entre (2026-12-16). Al pedir otro código, la marca se reinicia (`resend`).
  const apoyo = apoyoDelCodigo({ otroMandado: sentAgain, segundos: RESEND_SECONDS - wait, conNumeros: code !== '', entrando: busy, yaSalio: spamSalio });
  if (!spamSalio && apoyo === 'spam' && !error) setSpamSalio(true);
  // La entrada de Spam corre solo al cambiar con el renglón a la vista: con un error se apaga, y al quitarlo (el renglón
  // vuelve de `hidden`) no se repite.
  const [apoyoAntes, setApoyoAntes] = useState(apoyo);
  const [entra, setEntra] = useState(false);
  if (apoyoAntes !== apoyo) {
    setApoyoAntes(apoyo);
    setEntra(apoyo === 'spam' && !error);
  }
  if (entra && error) setEntra(false);

  return (
    <>
      {/* Un solo renglón de apoyo en todos los anchos (`e-hoj-cod-390`, `h-tab-cod-768` y `h-cod-1280` de la 4c): a quién se
          mandó o, al pedir otro, que lo busque en Spam; con un error, el error va solo. En celular, a todo el ancho.
          A los 15 segundos, si no ha pedido otro, el renglón dice que lo busque en Spam (primera crítica, C1). */}
      <ASheetHeader
        title="Escribe tu código."
        // Mientras dice «Entrando…», sin ✕, como la hoja de la contraseña mientras guarda (aprobado por texto el 2026-12-15); en
        // su lugar, un hueco de su tamaño (44, 40 en computadora) para que nada se mueva ni vuelva a medir en ningún ancho.
        sinCerrar={busy}
        className={busy ? "after:size-11 after:shrink-0 after:content-[''] lg:after:size-10" : undefined}
        leadAncho
        leadClassName={error ? 'hidden' : undefined}
        lead={
          apoyo === 'otro' ? (
            OTRO_MANDADO
          ) : (
            // `role="status"` desde que abre, vacío, para que el lector diga el cambio a Spam (una región que nace con su texto
            // no siempre se anuncia). El correo va fuera de la región, para que el lector no lo diga de golpe si vuelve; una
            // vez que Spam sale, ya no regresa al correo. Aparece sin mover nada (`gl-ent`); con movimiento reducido, de golpe.
            <span className="block min-w-0">
              {apoyo === 'spam' ? null : <CorreoMandado email={email} />}
              <span role="status" className="block min-w-0">
                {apoyo === 'spam' ? <span className={cn('block truncate', entra && 'motion-safe:animate-[a-viene_.35s_ease-out_both]')}>{NO_LLEGA}</span> : null}
              </span>
            </span>
          )
        }
      />
      <div className="flex flex-col gap-3">
        <div className={BLOQUE_CODIGO}>
          <ACodeInput value={code} onChange={type} onComplete={check} disabled={busy || dead} dim={dead} error={!!error} retry={code !== rejected} shake={shake} errorId={error ? 'codigo-error' : undefined} />
        </div>
        {error ? (
          <ACodeError key={fallas} id="codigo-error" icon={errorOffline ? 'red' : errorCode === 'OTP_EXPIRED' ? 'reloj' : 'info'} centro={errorCode === CODIGOS_DEL_DIA}>
            {error}
          </ACodeError>
        ) : null}
      </div>
      {/* «Te mandamos un código nuevo.»: ya lo dice el renglón de arriba; aquí solo lo oye el lector de pantalla. */}
      <p role="status" className={cn('text-center text-sm text-(--a-txt2) empty:hidden', !busy && sentAgain && 'sr-only')}>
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
          <div className={LIGAS_CODIGO}>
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
      {pidioOtro ? <NoTeLlega wa={waCodigo} /> : null}
      {/* Lo de Spam sale a los 15 segundos o al pedir otro código, en el renglón de arriba. */}
      {/* A3 del C8: al terminar «Reenviar en 0:…» la liga aparece sola; el lector lo dice una vez. Siempre en la página
          (vacío mientras corre la espera) para que el cambio se anuncie; escondido, no cambia cómo se ve. */}
      <p role="status" className="sr-only">
        {wait <= 0 && !dead ? 'Ya puedes pedir otro código.' : ''}
      </p>
    </>
  );
}
