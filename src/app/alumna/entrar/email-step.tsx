'use client';

import { useState, type FormEvent } from 'react';
import { AButton } from '@/components/alumna/button';
import { CirclePause } from 'lucide-react';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { AField } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { ASheetHeader } from '@/components/alumna/sheet';
import { APARTE } from '@/components/alumna/se-abre';
import { aInlineLink } from '@/components/alumna/text-link';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { ACCOUNT_PAUSED, ACCOUNT_PAUSED_CODE, ALUMNA_NETWORK_ERROR, GOOGLE_FAILED, authMessage, type AuthError, type GoogleError } from '@/lib/alumna/auth-messages';
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';
import type { InApp } from '@/lib/alumna/in-app';

/**
 * La cabeza de la hoja en pantallas de menos de 375 px: el renglón (título y ✕) se parte, el título se centra con la ✕ y el
 * apoyo (con `order-3` y `basis-full` en `leadClassName`) baja a todo el ancho, a 16 px del renglón (`.gh-360-ent .hoja-c`,
 * que hereda el `gap:16px` de `.hoja-c`). Con las piezas de `ASheetHeader` tal cual:
 * sus dos columnas se vuelven `contents`.
 */
const MENOS_DE_375 =
  'max-[374.98px]:flex-wrap max-[374.98px]:gap-y-4 max-[374.98px]:[&>div]:contents max-[374.98px]:[&>div>div]:contents max-[374.98px]:[&_h2]:min-w-0 max-[374.98px]:[&_h2]:flex-1 max-[374.98px]:[&_h2]:self-center';

/** Sin respuesta del servidor (sin internet): un error sin `status`. */
const offline = (): { error: AuthError } => ({ error: {} });

function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}

type Props = {
  google: boolean;
  inApp: InApp;
  email: string;
  onEmail: (value: string) => void;
  /** Ya salió el código a ese correo. */
  onSent: (email: string) => void;
  /** A dónde va al terminar: Google regresa a /entrar con este destino. */
  next: string;
  /** Regresó de Google con un error: su cuenta está en pausa o Google falló. */
  googleError: GoogleError;
  /** Los dígitos del WhatsApp del estudio, para la liga de la cuenta en pausa. */
  whatsapp: string | null;
};

/**
 * Entrar (renglón 2 de computadora, con `ELECCIONES-V7.md`): una sola bienvenida para quien ya tiene cuenta y para
 * quien llega por primera vez. Primero el correo y después Google. Sin foto. Los Términos se aceptan
 * con la casilla de Tus datos (D-62), también si entra con Google.
 */
export function EmailStep({ google, inApp, email, onEmail, onSent, next, googleError, whatsapp }: Props) {
  const [busy, setBusy] = useState<'correo' | 'google' | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  // Arriba del campo: la cuenta en pausa o un error del servidor al pedir el código.
  const [notice, setNotice] = useState<{ text: string; paused?: boolean } | null>(googleError === 'pausa' ? { text: ACCOUNT_PAUSED, paused: true } : null);
  // El botón que falló y su aviso justo abajo (sin internet, o Google que no pudo).
  const [failed, setFailed] = useState<{ button: 'correo' | 'google'; text: string } | null>(googleError === 'fallo' ? { button: 'google', text: GOOGLE_FAILED } : null);

  async function send(e: FormEvent) {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    setNotice(null);
    setFailed(null);
    if (!correoCompleto(value)) {
      setFieldError(CORREO_INCOMPLETO);
      return;
    }
    setFieldError(null);
    setBusy('correo');
    const { error } = await alumnaAuthClient.emailOtp.sendVerificationOtp({ email: value, type: 'sign-in' }).catch(offline);
    setBusy(null);
    if (!error) return onSent(value);
    if (!error.status) setFailed({ button: 'correo', text: ALUMNA_NETWORK_ERROR });
    else setNotice({ text: authMessage(error), paused: error.code === ACCOUNT_PAUSED_CODE });
  }

  async function withGoogle() {
    setNotice(null);
    setFailed(null);
    setBusy('google');
    const { error } = await alumnaAuthClient.signIn.social({ provider: 'google', callbackURL: `/entrar?volver=${encodeURIComponent(next)}`, errorCallbackURL: `/entrar?volver=${encodeURIComponent(next)}` }).catch(offline);
    // Si salió bien, el navegador ya va camino a Google: el botón se queda «cargando».
    if (error) {
      setBusy(null);
      setFailed({ button: 'google', text: error.status ? GOOGLE_FAILED : ALUMNA_NETWORK_ERROR });
    }
  }

  return (
    <>
      {/* Un renglón de apoyo, el corto, en todos los anchos (`e-hoj-ent-390`, `h-tab-ent-768` y `h-ent-1280` de la 4c). Con
          un error (el correo incompleto, sin internet, Google o el aviso de arriba) el renglón se va: el error va solo (D-54).
          En pantallas de menos de 375 px (`h-360-ent-360`) baja a todo el ancho de la hoja, bajo el título y la ✕, para que
          quepa en uno: el renglón de la cabeza se parte y el título se centra con la ✕. */}
      <ASheetHeader
        title="Qué gusto verte."
        className={MENOS_DE_375}
        leadClassName="max-[374.98px]:order-3 max-[374.98px]:basis-full"
        lead={fieldError || failed || notice ? undefined : 'Entra o crea tu cuenta con tu correo.'}
      />
      {notice ? (
        <ANotice tone="error" icon={notice.paused ? CirclePause : undefined}>
          {notice.text}
          {notice.paused && whatsapp ? (
            <>
              {' '}
              <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer" className={aInlineLink}>
                Escribir por WhatsApp
                {APARTE}
              </a>
            </>
          ) : null}
        </ANotice>
      ) : null}
      <form onSubmit={send} noValidate className="flex flex-col gap-4">
        <AField
          id="correo"
          label="Tu correo"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="nombre@correo.com"
          value={email}
          onChange={(e) => onEmail(e.target.value)}
          error={fieldError ?? undefined}
        />
        <div className="flex flex-col gap-2">
          <AButton type="submit" block loading={busy === 'correo'} disabled={busy === 'google'} failed={failed?.button === 'correo'} aria-describedby={failed?.button === 'correo' ? 'correo-falla' : undefined}>
            Enviarme un código
          </AButton>
          {/* Sin internet, el círculo con «i», como el resto de la app (decidido por el usuario el 2026-12-12; antes, el wifi tachado). */}
          {failed?.button === 'correo' ? <ASinInternet id="correo-falla" /> : null}
        </div>
      </form>
      {google && !inApp ? (
        <>
          <p className="text-center text-sm text-(--a-txt2)">o</p>
          <div className="flex flex-col gap-2">
            <AButton variant="outline" block loading={busy === 'google'} disabled={busy === 'correo'} onClick={withGoogle} failed={failed?.button === 'google'} aria-describedby={failed?.button === 'google' ? 'google-falla' : undefined}>
              <GoogleMark />
              Continuar con Google
            </AButton>
            {failed?.button === 'google' ? (
              failed.text === ALUMNA_NETWORK_ERROR ? (
                <ASinInternet id="google-falla" />
              ) : (
                <AButtonError id="google-falla">{failed.text}</AButtonError>
              )
            ) : null}
          </div>
        </>
      ) : null}
    </>
  );
}
