'use client';

import { useState, type FormEvent } from 'react';
import { CirclePause, Clock } from 'lucide-react';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { CampoContrasena } from '@/components/alumna/campo-contrasena';
import { AFieldError, AInput, ALabel } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { ASheetHeader } from '@/components/alumna/sheet';
import { APARTE } from '@/components/alumna/se-abre';
import { aInlineLink, aTextLink } from '@/components/alumna/text-link';
import { Spinner } from '@/components/publish/spinner';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { ACCOUNT_PAUSED, ALUMNA_NETWORK_ERROR, GOOGLE_FAILED, authMessage, type AuthError } from '@/lib/alumna/auth-messages';
import { EJEMPLO_CONTRASENA, LIMITE_CREAR, MUY_CORTA, NO_SON_IGUALES, YA_TIENE_CUENTA } from '@/lib/alumna/contrasena-textos';
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';
import type { InApp } from '@/lib/alumna/in-app';
import { SERVER_ERROR } from '@/lib/messages';
import { passwordRules } from '@/lib/password-rules';
import { cn } from '@/lib/utils';
import { revisarContrasenaNuevaAction, revisarCorreoNuevoAction } from '../_acciones/contrasena';
import { CABEZA_ENTRAR, GIRANDO, GoogleMark, Liga } from './email-step';

/** Sin respuesta del servidor (sin internet): un error sin `status`. */
const offline = (): { error: AuthError } => ({ error: {} });

/**
 * Lo de abajo del título, como en Entrar (`gj-rueda`): sin teclado, 12 entre piezas; con él, 8, y lo que no cabe se esconde
 * por arriba, con 4 px de más a los lados y abajo para que el aro del foco no se corte. Entra suave al cambiar de paso
 * (`gj-abre`: 260 ms, sube 6 px; quieto con movimiento reducido).
 */
const RUEDA =
  'flex flex-col gap-3 transition-[opacity,translate] duration-[260ms] ease-[cubic-bezier(.2,.7,.2,1)] starting:translate-y-1.5 starting:opacity-0 motion-reduce:transition-none group-data-[teclado]/hoja:-mx-1 group-data-[teclado]/hoja:-mb-1 group-data-[teclado]/hoja:min-h-0 group-data-[teclado]/hoja:shrink group-data-[teclado]/hoja:justify-end group-data-[teclado]/hoja:gap-2 group-data-[teclado]/hoja:overflow-hidden group-data-[teclado]/hoja:px-1 group-data-[teclado]/hoja:pb-1 [&>*]:shrink-0';

/** Lo que dijo la revisión del correo (paso 1). */
type Aviso =
  | { cual: 'pausa' }
  | { cual: 'servidor' }
  | { cual: 'yaTiene' }
  | { cual: 'correo' }
  | { cual: 'limite' }
  | { cual: 'sinRed' }
  | { cual: 'google'; texto: string }
  | null;

type Props = {
  google: boolean;
  inApp: InApp;
  next: string;
  whatsapp: string | null;
  /** El correo con el que llega (el que llevaba escrito en Entrar, o el suyo al regresar del código). */
  email: string;
  /** Regresó del código con la ✕: el paso 2 con la contraseña que había escrito. */
  inicial?: { paso: 2; password: string };
  /** «¿Ya tienes cuenta? Entra» y el «Entrar» de «Ese correo ya tiene cuenta.»: a Entrar con el correo puesto. */
  onEntrar: (email: string) => void;
  /** Ya salió el código: `EntrarFlow` guarda la contraseña en su referencia y pasa al código. */
  onSent: (email: string, password: string) => void;
  /** «Cambiar»: regresa al paso 1 y la contraseña escrita se olvida (Decidido 11). */
  onCambiar: () => void;
};

/**
 * Crea tu cuenta, en dos pasos en la misma hoja (página 1 del acceso, `j-cta-*`, `PINTA.gjcta` y `PINTA.gjlim` de
 * `mas-3e-j.js`; `j-lim-*` y `j-sgo-*` de «Faltaban»). La `ASheet` es la de Entrar (`teclado`, 12 entre piezas con `[--a-hueco:12px]`).
 *
 * Paso 1: el correo; «Continuar» con la pastilla de Google al lado (sin Google, «Continuar» toma el renglón) y al final
 * «¿Ya tienes cuenta? Entra». Con el teclado, la liga de abajo se queda (cabe).
 *
 * Paso 2: la contraseña dos veces (el ojo del primero enseña las dos); «Crear mi cuenta» a todo lo ancho; al final su
 * correo en gris y «Cambiar». Con el teclado, la liga de abajo se va.
 *
 * Los títulos sin cursiva: así salen en el dibujo (`j-cta-*`), aunque su fuente traiga `<em>` (como Entrar).
 */
export function CrearCuentaStep({ google, inApp, next, whatsapp, email: alLlegar, inicial, onEntrar, onSent, onCambiar }: Props) {
  const [paso, setPaso] = useState<1 | 2>(inicial?.paso ?? 1);
  const [email, setEmail] = useState(alLlegar);
  // El correo ya revisado (el del paso 2, en minúsculas y sin espacios).
  const [revisado, setRevisado] = useState(alLlegar.trim().toLowerCase());
  // Regresó con «Cambiar»: el correo llega enfocado.
  const [vuelve, setVuelve] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [p1, setP1] = useState(inicial?.password ?? '');
  const [p2, setP2] = useState(inicial?.password ?? '');
  const [ve, setVe] = useState(false);
  const [campoError, setCampoError] = useState<{ campo: 'p1' | 'p2'; texto: string } | null>(null);
  // Bajo «Crear mi cuenta»: el código no salió (Decidido en el plan 8).
  const [falla, setFalla] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<'revisa' | 'google' | 'envia' | null>(null);

  const conGoogle = google && !inApp;
  const limite = aviso?.cual === 'limite';

  function cambiaCorreo(value: string) {
    setEmail(value);
    // La nota del límite se quita si cambia el correo.
    if (limite) setAviso(null);
  }

  async function continuar(e: FormEvent) {
    e.preventDefault();
    if (ocupado || limite) return;
    const value = email.trim().toLowerCase();
    setAviso(null);
    if (!correoCompleto(value)) return setAviso({ cual: 'correo' });
    setOcupado('revisa');
    const r = await revisarCorreoNuevoAction({ email: value }).catch(() => null);
    setOcupado(null);
    if (!r) return setAviso({ cual: 'sinRed' });
    if (!r.ok) return setAviso(r.field === 'email' ? { cual: 'correo' } : { cual: 'servidor' });
    if (r.data === 'tiene-cuenta') return setAviso({ cual: 'yaTiene' });
    if (r.data === 'en-pausa') return setAviso({ cual: 'pausa' });
    if (r.data === 'demasiadas') return setAviso({ cual: 'limite' });
    setRevisado(value);
    setVuelve(false);
    setPaso(2);
  }

  async function withGoogle() {
    if (ocupado || limite) return;
    setAviso(null);
    setOcupado('google');
    const { error } = await alumnaAuthClient.signIn.social({ provider: 'google', callbackURL: `/entrar?volver=${encodeURIComponent(next)}`, errorCallbackURL: `/entrar?volver=${encodeURIComponent(next)}` }).catch(offline);
    // Si salió bien, el navegador ya va camino a Google: la pastilla se queda girando.
    if (error) {
      setOcupado(null);
      setAviso({ cual: 'google', texto: error.status ? GOOGLE_FAILED : ALUMNA_NETWORK_ERROR });
    }
  }

  async function crear(e: FormEvent) {
    e.preventDefault();
    if (ocupado) return;
    setCampoError(null);
    setFalla(null);
    if (!passwordRules(p1).ok) return setCampoError({ campo: 'p1', texto: MUY_CORTA });
    if (p1 !== p2) return setCampoError({ campo: 'p2', texto: NO_SON_IGUALES });
    setOcupado('envia');
    // Muy conocida: bajo el primero. Cualquier otra respuesta (el límite, el servidor, sin internet) sigue a mandar el
    // código; `guardarContrasena` revisa otra vez (Decidido en el plan 5).
    const r = await revisarContrasenaNuevaAction({ password: p1 }).catch(() => null);
    if (r && !r.ok && r.field === 'password') {
      setOcupado(null);
      return setCampoError({ campo: 'p1', texto: r.message });
    }
    const { error } = await alumnaAuthClient.emailOtp.sendVerificationOtp({ email: revisado, type: 'sign-in' }).catch(offline);
    // Salió: «Enviando tu código…» se queda hasta que la hoja pase al código.
    if (!error) return onSent(revisado, p1);
    setOcupado(null);
    // Bajo el botón, también la pausa (Decidido en el plan 8: el paso 2 no tiene lugar dibujado para la nota).
    setFalla(error.status ? authMessage(error) : ALUMNA_NETWORK_ERROR);
  }

  function cambiar() {
    if (ocupado) return;
    setP1('');
    setP2('');
    setVe(false);
    setCampoError(null);
    setFalla(null);
    setAviso(null);
    setVuelve(true);
    setPaso(1);
    onCambiar();
  }

  if (paso === 2) {
    return (
      <>
        <ASheetHeader key="p2" title="Crea tu contraseña." className={CABEZA_ENTRAR} />
        <form key="f2" onSubmit={crear} noValidate className={RUEDA}>
          {/* Para el gestor de contraseñas: guarda la pareja correo y contraseña. */}
          <input type="email" name="username" autoComplete="username" value={revisado} readOnly hidden />
          <CampoContrasena
            id="contrasena-nueva"
            label="Tu contraseña"
            value={p1}
            onChange={setP1}
            autoComplete="new-password"
            placeholder={EJEMPLO_CONTRASENA}
            ve={ve}
            onVe={() => setVe((v) => !v)}
            error={campoError?.campo === 'p1' ? campoError.texto : undefined}
            readOnly={ocupado === 'envia'}
          />
          <CampoContrasena
            id="contrasena-otra"
            label="Escríbela otra vez"
            value={p2}
            onChange={setP2}
            autoComplete="new-password"
            ve={ve}
            error={campoError?.campo === 'p2' ? campoError.texto : undefined}
            readOnly={ocupado === 'envia'}
          />
          <AButton type="submit" block loading={ocupado === 'envia'} failed={!!falla} aria-describedby={falla ? 'crear-falla' : undefined}>
            {ocupado === 'envia' ? 'Enviando tu código…' : 'Crear mi cuenta'}
          </AButton>
          {/* A 6 px del botón (`.btn.falla+.campo-m{margin-top:-6px}` sobre los 12 de la hoja). */}
          {falla ? (
            falla === ALUMNA_NETWORK_ERROR ? (
              <ASinInternet id="crear-falla" className="my-0 -mt-1.5" />
            ) : (
              <AButtonError id="crear-falla" className="my-0 -mt-1.5">
                {falla}
              </AButtonError>
            )
          ) : null}
          {/* Al final y al centro (`.gj-otra.gj-cambia`): su correo en gris, cortado con puntos si no cabe, y «Cambiar». Con
              el teclado se va. */}
          <div className="-mt-2.5 -mb-3 flex justify-center in-data-[teclado]:hidden">
            <button type="button" className={cn(aTextLink, 'max-w-full')} onClick={cambiar} disabled={ocupado === 'envia'}>
              {/* `flex!`: `.a-lnk > span` (alumna.css, sin capa) lo deja en `inline-block` y se pierden los 6 px. */}
              <span className="flex! max-w-full min-w-0 gap-1.5">
                <i className="min-w-0 truncate font-normal text-(--a-txt2) not-italic">{revisado}</i>
                <span className="shrink-0">Cambiar</span>
              </span>
            </button>
          </div>
        </form>
      </>
    );
  }

  const correoMal = aviso?.cual === 'yaTiene' || aviso?.cual === 'correo';
  const fallaFila = aviso?.cual === 'sinRed' || aviso?.cual === 'google';
  return (
    <>
      <ASheetHeader key="p1" title="Crea tu cuenta." className={CABEZA_ENTRAR} />
      <form key="f1" onSubmit={continuar} noValidate className={RUEDA}>
        {aviso?.cual === 'pausa' ? (
          // La nota de pausa de Entrar: gris, con su ícono y sus dos rayas finas.
          <ANotice live icon={CirclePause}>
            {ACCOUNT_PAUSED}
            {whatsapp ? (
              <>
                {' '}
                <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer" className={cn(aInlineLink, 'whitespace-nowrap')}>
                  Escribir por WhatsApp
                  {APARTE}
                </a>
              </>
            ) : null}
          </ANotice>
        ) : null}
        {aviso?.cual === 'servidor' ? <ANotice tone="error">{SERVER_ERROR}</ANotice> : null}
        {/* El campo del correo de Entrar (`AField`), con su error armado aquí: «Ese correo ya tiene cuenta.» lleva la liga
            «Entrar» en carbón (`.campo-m .lnk.en`). */}
        <div className="flex min-w-0 flex-col gap-2">
          <ALabel htmlFor="correo">Tu correo</ALabel>
          <AInput
            id="correo"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="nombre@correo.com"
            value={email}
            onChange={(e) => cambiaCorreo(e.target.value)}
            readOnly={ocupado !== null}
            autoFocus={vuelve}
            aria-invalid={correoMal || undefined}
            aria-describedby={correoMal ? 'correo-error' : undefined}
          />
          {aviso?.cual === 'correo' ? <AFieldError id="correo-error">{CORREO_INCOMPLETO}</AFieldError> : null}
          {aviso?.cual === 'yaTiene' ? (
            <AFieldError id="correo-error">
              {YA_TIENE_CUENTA}{' '}
              <button type="button" className={aInlineLink} onClick={() => onEntrar(email.trim())}>
                Entrar
              </button>
            </AFieldError>
          ) : null}
        </div>
        {/* El renglón (`.gj-fila`): «Continuar» toma lo que sobra; Google, la pastilla de 111 × 49 a su lado. Sin Google,
            «Continuar» toma todo el renglón (`j-sgo-*`). */}
        <div className="flex items-stretch gap-3">
          <AButton
            type="submit"
            className="min-w-0 flex-1 basis-0 px-4"
            loading={ocupado === 'revisa'}
            disabled={ocupado === 'google' || limite}
            failed={aviso?.cual === 'sinRed'}
            aria-describedby={fallaFila ? 'continuar-falla' : undefined}
          >
            {ocupado === 'revisa' ? 'Revisando…' : 'Continuar'}
          </AButton>
          {conGoogle ? (
            <AButton
              variant="outline"
              className="shrink-0 gap-2 px-[18px]"
              aria-label="Crear mi cuenta con Google"
              onClick={withGoogle}
              disabled={ocupado === 'revisa' || limite}
              aria-busy={ocupado === 'google' || undefined}
              aria-disabled={ocupado === 'google' || undefined}
              failed={aviso?.cual === 'google'}
            >
              {ocupado === 'google' ? <Spinner className={cn('size-[18px]', GIRANDO)} /> : <GoogleMark />}
              <span>Google</span>
            </AButton>
          ) : null}
        </div>
        {/* Bajo el renglón, a 8 px (`.gj-fila+.campo-m{margin-top:-4px}`). */}
        {aviso?.cual === 'sinRed' ? <ASinInternet id="continuar-falla" className="my-0 -mt-1" /> : null}
        {aviso?.cual === 'google' ? (
          aviso.texto === ALUMNA_NETWORK_ERROR ? (
            <ASinInternet id="continuar-falla" className="my-0 -mt-1" />
          ) : (
            <AButtonError id="continuar-falla" className="my-0 -mt-1">
              {aviso.texto}
            </AButtonError>
          )
        ) : null}
        {/* El límite (`j-lim-*`): la nota con reloj, entre el renglón y la liga; el correo no se pinta de tierra. */}
        {limite ? (
          <ANotice live icon={Clock}>
            {LIMITE_CREAR}
          </ANotice>
        ) : null}
        {/* Al final y al centro (`.gj-otra`); con el teclado se queda (cabe). */}
        <div className="-mt-2.5 -mb-3 flex justify-center">
          <Liga pregunta="¿Ya tienes cuenta?" onClick={() => onEntrar(email.trim())}>
            Entra
          </Liga>
        </div>
      </form>
    </>
  );
}
