'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { CirclePause, Clock } from 'lucide-react';
import { AButton } from '@/components/alumna/button';
import { AvisoConWhatsApp } from '@/components/alumna/aviso-correos';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { CampoContrasena } from '@/components/alumna/campo-contrasena';
import { AFieldError, AField } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { ASheetHeader } from '@/components/alumna/sheet';
import { APARTE } from '@/components/alumna/se-abre';
import { aInlineLink, aTextLink } from '@/components/alumna/text-link';
import { Spinner } from '@/components/publish/spinner';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';
import { ACCOUNT_PAUSED, ACCOUNT_PAUSED_CODE, ALUMNA_NETWORK_ERROR, GOOGLE_FAILED, authMessage, esTopeDelDia, type AuthError, type GoogleError } from '@/lib/alumna/auth-messages';
import { ENVIANDO_CODIGO, LIMITE_CREAR, NO_COINCIDEN, SIN_CONTRASENA, SIN_CORREO_PARA_CODIGO, VARIOS_INTENTOS } from '@/lib/alumna/contrasena-textos';
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';
import type { InApp } from '@/lib/alumna/in-app';
import { CORREOS_NO_SALEN, HOY_NO_SALEN, SERVER_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';

/** Sin respuesta del servidor (sin internet): un error sin `status`. */
export const offline = (): { error: AuthError } => ({ error: {} });

/**
 * La cabeza de Entrar y de los dos pasos de «Crea tu cuenta»: en pantallas de menos de 375 px (`.gh-360-ent .hoja-c` en
 * rejilla, en `j-ent-360-*` y `j-cta-360-*`), el título se centra con la ✕, con y sin teclado; a 390 va arriba, a su altura.
 */
export const CABEZA_ENTRAR = 'max-[374.98px]:items-center';

/** `.girando` del dibujo: un arco abierto, sin pista, que da la vuelta en 0.8 s (2.4 s con «reducir movimiento»). */
export const GIRANDO = 'border-2 border-current border-r-transparent [animation-duration:.8s] motion-reduce:[animation-duration:2.4s]!';

/**
 * Lo de abajo del título de Entrar y de «Crea tu cuenta» (`gj-rueda`): sin teclado, 12 entre piezas, como la hoja; con él, 8,
 * la liga del código a -10 y lo que no cabe se esconde por arriba, con 4 px de más a los lados y abajo para que el aro del
 * foco no se corte. Entra suave al abrir o al cambiar de paso (`gj-abre`: 260 ms, sube 6 px; quieto con movimiento reducido).
 */
export const RUEDA =
  'flex flex-col gap-3 transition-[opacity,translate] duration-[260ms] ease-[cubic-bezier(.2,.7,.2,1)] starting:translate-y-1.5 starting:opacity-0 motion-reduce:transition-none group-data-[teclado]/hoja:-mx-1 group-data-[teclado]/hoja:-mb-1 group-data-[teclado]/hoja:min-h-0 group-data-[teclado]/hoja:shrink group-data-[teclado]/hoja:justify-end group-data-[teclado]/hoja:gap-2 group-data-[teclado]/hoja:overflow-hidden group-data-[teclado]/hoja:px-1 group-data-[teclado]/hoja:pb-1 [&>*]:shrink-0';

export function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}

/** Una liga de la hoja (`.gj-liga .lnk`): 14 px en 44 de alto; la parte en cursiva va sin cursiva, en 400 y gris. */
export function Liga({ pregunta, children, ...props }: { pregunta: string; children: ReactNode } & React.ComponentProps<'button'>) {
  return (
    <button type="button" className={aTextLink} {...props}>
      <span>
        <i className="font-normal text-(--a-txt2) not-italic">{pregunta}</i> {children}
      </span>
    </button>
  );
}

/**
 * La nota de la cuenta en pausa (`notaJ('pausa', …)` del dibujo, `j-ent-*-pausa` y `j-cta-*-pausa`): gris, con su ícono y sus
 * dos rayas finas, arriba del correo. «Escribir por WhatsApp» no se parte (en el dibujo es una liga en un solo renglón).
 */
export function NotaPausa({ whatsapp, alerta = false }: { whatsapp: string | null; /** Llega con la hoja ya cambiada (del paso 2 al 1 de «Crea tu cuenta»): una región `status` que nace llena no siempre se anuncia; `alert` sí, como el aviso que antes iba bajo el botón. */ alerta?: boolean }) {
  const nota = (
    <ANotice live={!alerta} icon={CirclePause}>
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
  );
  // La envoltura no cambia cómo se ve: la nota no lleva margen y la envoltura toma su lugar en la columna.
  return alerta ? <div role="alert">{nota}</div> : nota;
}

type Props = {
  google: boolean;
  inApp: InApp;
  email: string;
  onEmail: (value: string) => void;
  /** Ya salió el código a ese correo. */
  onSent: (email: string) => void;
  /** Entró con su contraseña: `EntrarFlow` pregunta qué sigue. */
  onEntered: () => void;
  /** «Crea tu cuenta», con lo que lleve escrito en el correo. */
  onCrear: (email: string) => void;
  /** A dónde va al terminar: Google regresa a /entrar con este destino. */
  next: string;
  /** Regresó de Google con un error: su cuenta está en pausa o Google falló. */
  googleError: GoogleError;
  /** Los dígitos del WhatsApp del estudio, para la liga de la cuenta en pausa. */
  whatsapp: string | null;
  /** WhatsApp con «no me llega el código», para cuando los correos no están saliendo. */
  waCodigo: string | null;
};

type Ocupado = 'entrar' | 'codigo' | 'google' | null;
type CampoError = { campo: 'correo' | 'contrasena'; texto: string } | null;
/** Bajo el renglón de «Entrar» y Google: el botón que falló y su aviso (sin internet, el servidor o Google). */
type Falla = { boton: 'entrar' | 'google'; texto: string } | null;

/**
 * Entrar (acceso de la alumna, página 1 `j-ent-*`, `PINTA.gjent` de `mas-3e-j.js`; vigente `1797334543-26db`): el título
 * con ✕, sin renglón de apoyo y sin «o»; el correo; la contraseña con su ojo; la liga «¿Sin contraseña? Entra con un
 * código», pegada a la contraseña; «Entrar» con la pastilla de Google al lado (sin Google, «Entrar» toma el renglón,
 * `j-sgo-*`); al final, «¿Primera vez? Crea tu cuenta». 12 px entre piezas (`.gj-ent .hoja{gap:12px}`: la `ASheet` de
 * `EntrarFlow` lleva `gap-3`).
 *
 * Con el teclado del celular (`data-teclado` de la hoja), lo de abajo del título es un rollo (`gj-rueda`): 8 px entre
 * piezas, la liga de abajo se va y, si no cabe (360 × 740), lo de arriba se esconde bajo el título.
 */
export function EmailStep({ google, inApp, email, onEmail, onSent, onEntered, onCrear, next, googleError, whatsapp, waCodigo }: Props) {
  const [contrasena, setContrasena] = useState('');
  const [ve, setVe] = useState(false);
  const [ocupado, setOcupado] = useState<Ocupado>(null);
  const [campoError, setCampoError] = useState<CampoError>(null);
  // «No coinciden»: los dos campos en tierra y el texto bajo la contraseña, pegado a la liga (`j-ent-*-mal`).
  const [noCoinciden, setNoCoinciden] = useState(false);
  // «Van varios intentos…» (Decidido en el plan 10): «Entrar» y Google apagados hasta que cambie el correo; la liga, viva.
  const [intentos, setIntentos] = useState(false);
  // Arriba del correo, la nota de la cuenta en pausa.
  const [pausa, setPausa] = useState(googleError === 'pausa');
  const [falla, setFalla] = useState<Falla>(googleError === 'fallo' ? { boton: 'google', texto: GOOGLE_FAILED } : null);
  // El código de la liga no salió (`j-lcod-*`): el error pegado a la liga, entre ella y el renglón de «Entrar».
  const [ligaError, setLigaError] = useState<string | null>(null);

  // Los correos no están saliendo (`n-ent-*`): el aviso toma el lugar de la liga del código hasta cerrar la hoja. Mientras, ningún
  // mensaje ofrece el código (página 4, `q-e1-*`): sin contraseña, el campo en tierra y el aviso solo; con muchos intentos, la nota sola.
  const [noSalen, setNoSalen] = useState(false);
  // Tocó «Entrar» sin contraseña con el aviso puesto: se monta de nuevo para que el lector de pantalla lo diga otra vez.
  const [sinClave, setSinClave] = useState(0);

  const conGoogle = google && !inApp;
  const quieto = ocupado !== null;
  const apagados = quieto || intentos;

  function limpiar() {
    setCampoError(null);
    setNoCoinciden(false);
    setPausa(false);
    setFalla(null);
    setLigaError(null);
  }

  function cambiaCorreo(value: string) {
    onEmail(value);
    setIntentos(false);
    setLigaError(null);
  }

  async function entrar(e: FormEvent) {
    e.preventDefault();
    if (apagados) return;
    const value = email.trim().toLowerCase();
    limpiar();
    // Decidido en el plan 9: si faltan las dos cosas, primero el correo.
    if (!correoCompleto(value)) return setCampoError({ campo: 'correo', texto: CORREO_INCOMPLETO });
    if (!contrasena) {
      setSinClave((n) => n + 1);
      return setCampoError({ campo: 'contrasena', texto: SIN_CONTRASENA });
    }
    setOcupado('entrar');
    const { error } = await alumnaAuthClient.signIn.email({ email: value, password: contrasena }).catch(offline);
    // Entró: «Entrando…» se queda mientras `EntrarFlow` pregunta qué sigue.
    if (!error) return onEntered();
    setOcupado(null);
    if (error.code === 'INVALID_EMAIL_OR_PASSWORD' || error.status === 401) setNoCoinciden(true);
    else if (error.status === 429) setIntentos(true);
    else if (error.code === ACCOUNT_PAUSED_CODE) setPausa(true);
    // Sin internet o el servidor: bajo el renglón de «Entrar», en tierra (comparación de Fable, aprobado por texto el
    // 2026-12-15; antes el del servidor iba como nota arriba del correo).
    else setFalla({ boton: 'entrar', texto: error.status ? SERVER_ERROR : ALUMNA_NETWORK_ERROR });
  }

  async function pedirCodigo() {
    if (quieto) return;
    // El teclado baja y, si el envío falla, no vuelve a subir (`j-lcod`).
    (document.activeElement as HTMLElement | null)?.blur();
    const value = email.trim().toLowerCase();
    limpiar();
    if (!value) return setCampoError({ campo: 'correo', texto: SIN_CORREO_PARA_CODIGO });
    if (!correoCompleto(value)) return setCampoError({ campo: 'correo', texto: CORREO_INCOMPLETO });
    setOcupado('codigo');
    const { error } = await alumnaAuthClient.emailOtp.sendVerificationOtp({ email: value, type: 'sign-in' }).catch(offline);
    setOcupado(null);
    if (!error) return onSent(value);
    if (error.code === ACCOUNT_PAUSED_CODE) setPausa(true);
    else if (error.code === CORREOS_NO_SALEN) setNoSalen(true);
    else setLigaError(authMessage(error));
  }

  async function withGoogle() {
    if (apagados) return;
    limpiar();
    setOcupado('google');
    const { error } = await alumnaAuthClient.signIn.social({ provider: 'google', callbackURL: `/entrar?volver=${encodeURIComponent(next)}`, errorCallbackURL: `/entrar?volver=${encodeURIComponent(next)}` }).catch(offline);
    // Si salió bien, el navegador ya va camino a Google: la pastilla se queda girando.
    if (error) {
      setOcupado(null);
      setFalla({ boton: 'google', texto: error.status ? GOOGLE_FAILED : ALUMNA_NETWORK_ERROR });
    }
  }

  const correoMal = noCoinciden || campoError?.campo === 'correo';
  const faltaContrasena = campoError?.campo === 'contrasena';
  const contrasenaError = noCoinciden ? NO_COINCIDEN : faltaContrasena && !noSalen ? campoError.texto : undefined;

  return (
    <>
      {/* El título sin cursiva: así sale en el dibujo (`j-ent-*`), aunque su fuente traiga `<em>`. */}
      <ASheetHeader title="Qué gusto verte." className={CABEZA_ENTRAR} />
      {/* `gj-rueda`: sin teclado no cuenta (12 entre piezas, como la hoja); con él, 8 entre piezas, la liga del código a -10
          y lo que no cabe se esconde por arriba, con 4 px de más a los lados y abajo para que el aro del foco no se corte.
          Lo de dentro entra suave al abrir (`gj-abre`: 260 ms, sube 6 px; quieto con movimiento reducido). */}
      <form
        onSubmit={entrar}
        noValidate
        className={RUEDA}
      >
        {pausa ? <NotaPausa whatsapp={whatsapp} /> : null}
        <AField
          id="correo"
          label="Tu correo"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="nombre@correo.com"
          value={email}
          onChange={(e) => cambiaCorreo(e.target.value)}
          readOnly={quieto}
          error={campoError?.campo === 'correo' ? campoError.texto : undefined}
          aria-invalid={correoMal || undefined}
          aria-describedby={noCoinciden ? 'contrasena-error' : campoError?.campo === 'correo' ? 'correo-error' : undefined}
        />
        <CampoContrasena
          id="contrasena"
          label="Tu contraseña"
          value={contrasena}
          onChange={setContrasena}
          autoComplete="current-password"
          ve={ve}
          onVe={() => setVe((v) => !v)}
          error={contrasenaError}
          malPor={faltaContrasena && noSalen ? 'correos-no-salen' : undefined}
          readOnly={quieto}
        />
        {/* La liga del código, pegada a la contraseña (`.gj-ent .gj-liga-i{margin-block:-12px}`: 44 de alto para el dedo sin
            sumar aire; con el teclado, -10). Mientras manda el código, «Enviando tu código…» en su lugar (`gj-env`). */}
        {noSalen ? (
          intentos ? null : (
            <AvisoConWhatsApp key={sinClave} id="correos-no-salen" wa={waCodigo}>
              {HOY_NO_SALEN} {conGoogle ? 'Entra con tu contraseña o con Google.' : 'Entra con tu contraseña.'}
            </AvisoConWhatsApp>
          )
        ) : (
          <div className="-my-3 flex justify-start group-data-[teclado]/hoja:-my-2.5">
            {ocupado === 'codigo' ? (
              <span role="status" className="inline-flex min-h-11 items-center gap-2 text-sm text-(--a-txt2)">
                <Spinner className={cn('size-3.5', GIRANDO)} />
                {ENVIANDO_CODIGO}
              </span>
            ) : (
              <Liga pregunta="¿Sin contraseña?" onClick={pedirCodigo} aria-describedby={ligaError ? 'liga-falla' : undefined}>
                Entra con un código
              </Liga>
            )}
          </div>
        )}
        {/* El código no salió: pegado a la liga; empieza donde acaba su área de toque y deja 12 hasta «Entrar». */}
        {ligaError && esTopeDelDia(ligaError) ? (
          <AvisoConWhatsApp id="liga-falla" wa={waCodigo}>
            {ligaError}
          </AvisoConWhatsApp>
        ) : ligaError ? (
          <AFieldError id="liga-falla">{ligaError}</AFieldError>
        ) : null}
        {/* El renglón (`.gj-fila`): «Entrar» toma lo que sobra; Google, la pastilla de 111 × 49 a su lado. Sin Google
            (apagado, o dentro de Instagram, Facebook o WhatsApp), «Entrar» toma todo el renglón. */}
        <div className="flex items-stretch gap-3">
          <AButton
            type="submit"
            className="min-w-0 flex-1 basis-0 px-4"
            loading={ocupado === 'entrar'}
            disabled={ocupado === 'codigo' || ocupado === 'google' || intentos}
            failed={falla?.boton === 'entrar'}
            aria-describedby={falla?.boton === 'entrar' ? 'entrar-falla' : undefined}
          >
            {ocupado === 'entrar' ? 'Entrando…' : 'Entrar'}
          </AButton>
          {conGoogle ? (
            // Camino a Google: el logo pasa a un giro de 18 y la pastilla se queda como ocupada (`.btn.ocup`, no apagada).
            <AButton
              variant="outline"
              className="shrink-0 gap-2 px-[18px]"
              aria-label="Entrar con Google"
              onClick={withGoogle}
              disabled={ocupado === 'entrar' || ocupado === 'codigo' || intentos}
              aria-busy={ocupado === 'google' || undefined}
              aria-disabled={ocupado === 'google' || undefined}
              failed={falla?.boton === 'google'}
              aria-describedby={falla?.boton === 'google' ? 'google-falla' : undefined}
            >
              {ocupado === 'google' ? <Spinner className={cn('size-[18px]', GIRANDO)} /> : <GoogleMark />}
              <span>Google</span>
            </AButton>
          ) : null}
        </div>
        {/* Bajo el renglón, a 8 px (`.gj-fila+.campo-m{margin-top:-4px}`): «Entrar» (sin internet o el servidor) o Google que
            falló. Lo describe el botón que falló. */}
        {falla ? (
          falla.texto === ALUMNA_NETWORK_ERROR ? (
            <ASinInternet id={`${falla.boton}-falla`} className="my-0 -mt-1" />
          ) : (
            <AButtonError id={`${falla.boton}-falla`} className="my-0 -mt-1">
              {falla.texto}
            </AButtonError>
          )
        ) : null}
        {intentos ? (
          <ANotice live icon={Clock}>
            {noSalen ? LIMITE_CREAR : VARIOS_INTENTOS}
          </ANotice>
        ) : null}
        {/* Al final y al centro (`.gj-otra{margin-top:-10px;margin-bottom:-12px}`); con el teclado se va. */}
        <div className="-mt-2.5 -mb-3 flex justify-center in-data-[teclado]:hidden">
          <Liga pregunta="¿Primera vez?" onClick={() => onCrear(email.trim())}>
            Crea tu cuenta
          </Liga>
        </div>
      </form>
    </>
  );
}
