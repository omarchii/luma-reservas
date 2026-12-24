'use client';

import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { AButton, aButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { LigaNoLlega, NoTeLlega } from '@/components/alumna/aviso-correos';
import { ACodeError, ACodeInput, BLOQUE_CODIGO, LIGAS_CODIGO } from '@/components/alumna/code-input';
import { CorreoMandado } from '@/components/alumna/correo-mandado';
import { ET } from '@/components/alumna/et';
import { ASheetHeader, useASheetHeading } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import type { ActionResult } from '@/lib/action-result';
import { ALUMNA_NETWORK_ERROR, EMAIL_TAKEN, NO_SALEN_MAS_TARDE, authMessage, esTopeDelDia } from '@/lib/alumna/auth-messages';
import { SESSION_CLOSED } from '@/lib/messages';
import { cn } from '@/lib/utils';

/** Cuánto espera para poder pedir otro código (como Entrar). */
const RESEND_SECONDS = 30;
const VENCIDO = authMessage({ code: 'OTP_EXPIRED' });
/** Con estos, mandar el mismo código otra vez no cambia nada. */
const RECHAZADO = new Set([authMessage({ code: 'INVALID_OTP' }), EMAIL_TAKEN]);
/** Con estos el código ya no sirve: las casillas se apagan y toca pedir otro. */
const MUERTO = new Set([VENCIDO, authMessage({ code: 'TOO_MANY_ATTEMPTS' })]);

export type PasoCodigoProps<T> = {
  /** «Mis datos» o «Tu cuenta». */
  rotulo: string;
  /** El título tal cual el dibujo de cada hoja (Mis datos y Tu cuenta: «Escribe tu código.»). */
  titulo: ReactNode;
  /** A dónde se mandó (el «Lo mandamos a…»). */
  correo: string;
  /** Revisa el código. Si no responde (sin internet), la pieza lo toma como `null`. */
  confirmar: (otp: string) => Promise<ActionResult<T> | null>;
  /** Manda otro código. `null`: no respondió (sin internet). */
  reenviar: () => Promise<ActionResult<unknown> | null>;
  /** El código estuvo bien: recibe lo que devolvió `confirmar`. La pieza se queda en «Revisando…» hasta que quien la usa cambie. */
  onListo: (data: T) => void;
  /** Solo Mis datos: «Escribir otro correo». Sin esto no sale (Tu cuenta, `k-cta`). */
  onOtroCorreo?: () => void;
  /**
   * Solo el código al correo de hoy de Mis datos (caso 15): la liga que va en el lugar de «Escribir otro correo» («Ya no uso
   * ese correo», a WhatsApp). Se queda en todos los estados del paso.
   */
  liga?: ReactNode;
  /**
   * Solo Mis datos: lo que va junto a las ligas tras un código que no sirvió (el «Escríbenos» de un correo tomado). Recibe
   * el mensaje de esa revisión; se va al revisar otra vez o al pedir otro código.
   */
  extra?: (mensaje: string) => ReactNode;
  /**
   * Solo Mis datos: la ventana de computadora (`h-win-cor-1280` del 2f) lleva su propio renglón de apoyo y sus notas de
   * abajo; ahí «Te mandamos un código nuevo.» se ve bajo las casillas. Sin esto
   * (Tu cuenta, `k-con-*`), la ventana es la hoja del celular: el mismo renglón, que se va con un error, y sin notas.
   */
  pc?: { lead: ReactNode; pie: ReactNode };
  /**
   * Cómo empieza: 'enviado' (lo de hoy); 'reenviado' (`j-pas`: «Te mandamos otro. Búscalo en Spam.» y «Reenviar en 0:21»);
   * o `{ falla }` (`j-cod`: sin renglón de apoyo, casillas vacías en tierra con la primera enfocada, el error pegado a
   * las casillas y «Enviarme otro código» ya disponible).
   */
  inicio?: 'enviado' | 'reenviado' | { falla: string };
  /** WhatsApp del estudio con «no me llega el código»: «¿No te llega?», al pedir otro código (página 4, `q-cod-*`). */
  waCodigo?: string | null;
  /** Solo Tu cuenta (`n-con-*` y `q-con-*`): si abre sin código, el aviso lleva «Escribir por WhatsApp». */
  avisoConWhatsApp?: boolean;
};

type Falla = { texto: string; icono: 'info' | 'reloj' | 'red' };

/**
 * «Tu sesión se cerró» (`gks4b` de la página 2 del acceso, versión `1797477945-e3f5`, aprobada el 2026-12-16): la hoja del
 * código de Tu cuenta o de Mis datos se vuelve un aviso corto cuando la acción dice que la sesión ya se cerró (al pedir el
 * código, al escribirlo o al mandar «Tu correo nuevo»). El rótulo de su hoja, el título, la ✕ de la hoja y un solo botón,
 * «Entrar», que lleva a Entrar y de ahí de regreso a donde estaba (`volver`, como la bandeja de avisos). Sin casillas, sin
 * ligas y sin renglón de apoyo; las casillas se van, así que el teclado baja y el foco pasa al título.
 */
export function SesionCerrada({ rotulo }: { rotulo: string }) {
  const pathname = usePathname();
  // Llega con la hoja ya abierta (al escribir el código, al pedir otro o al mandar «Tu correo nuevo»): lo que tenía el foco
  // (las casillas, el botón) se fue, así que el foco va al título, ahora y en el cuadro siguiente (por si la hoja lo
  // reclama al perder lo enfocado).
  const titulo = useASheetHeading();
  useEffect(() => {
    titulo.current?.focus();
    const cuadro = requestAnimationFrame(() => titulo.current?.focus());
    return () => cancelAnimationFrame(cuadro);
  }, [titulo]);
  return (
    <>
      {/* El título como los demás de estas hojas, sin cursiva ni color aparte (`.ln em{font-style:normal}` del dibujo). */}
      <ASheetHeader compact leadAncho step={<p className={ET}>{rotulo}</p>} title="Tu sesión se cerró." />
      <Link href={pathname === '/' ? '/entrar' : `/entrar?volver=${encodeURIComponent(pathname)}`} className={aButton({ block: true })}>
        Entrar
      </Link>
    </>
  );
}

/**
 * El paso del código de las hojas de la alumna que ya entró (el aprobado de la 4c, `gicor`): Mis datos › Cambiar correo y
 * Tu cuenta › Contraseña. Las seis casillas, «Reenviar en 0:30» y «Enviarme otro código», los errores bajo las casillas y,
 * con el código vencido o agotado, el botón «Enviarme otro código».
 */
export function PasoCodigo<T>({ rotulo, titulo, correo, confirmar, reenviar, onListo, onOtroCorreo, liga, extra, pc, inicio = 'enviado', waCodigo = null, avisoConWhatsApp = false }: PasoCodigoProps<T>) {
  const falla = typeof inicio === 'object' ? inicio.falla : null;
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Falla | null>(falla ? { texto: falla, icono: 'info' } : null);
  // El mensaje de la última revisión que no sirvió, para `extra` (al confirmar, alguien ya tenía ese correo: «Escríbenos»).
  const [revisado, setRevisado] = useState<string | null>(null);
  // El código que ya se revisó y no sirvió: el mismo no se vuelve a mandar. Con los demás errores no se supo: pegarlo otra
  // vez sí lo manda (como en Entrar).
  const [rejected, setRejected] = useState<string | null>(null);
  const [dead, setDead] = useState(false);
  const [shake, setShake] = useState(0);
  // `j-cod`: el código no salió, así que no hay nada que esperar: «Enviarme otro código» ya está.
  const [wait, setWait] = useState(falla ? 0 : RESEND_SECONDS);
  const [resending, setResending] = useState(false);
  const [resendFailed, setResendFailed] = useState(false);
  const [sentAgain, setSentAgain] = useState(inicio === 'reenviado');
  // El error de arriba es de un código que no salió (`j-cod`): si al pedir otro tampoco hay internet, el error se cambia
  // ahí mismo en vez de sumar otro bajo las ligas.
  const [envioFallo, setEnvioFallo] = useState(!!falla);
  // Pedir otro volvió a fallar: el aviso se monta de nuevo para que el lector de pantalla lo diga aunque el texto sea el mismo.
  const [fallas, setFallas] = useState(0);
  // Ya pidió otro código, haya salido o no: «¿No te llega?» se queda.
  const [pidioOtro, setPidioOtro] = useState(false);
  // La sesión ya se cerró (al pedirlo, al escribirlo o al pedir otro): la hoja se vuelve «Tu sesión se cerró» (`gks4b`).
  const [sinSesion, setSinSesion] = useState(falla === SESSION_CLOSED);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // Al vencer el código, el foco va al botón que lo reemplaza. Al reenviar bien vuelve a las casillas: eso lo hace
  // `pedirOtro`, en el mismo momento en que quita el botón (ver ahí).
  useEffect(() => {
    if (dead) document.getElementById('otro-codigo')?.focus();
  }, [dead]);

  // Tras un código equivocado, el foco vuelve a las casillas con los números seleccionados: lo que escriba los
  // reemplaza. Va en un efecto, que corre después del render en el que `busy` vuelve a false: antes las casillas siguen
  // deshabilitadas y el foco no se queda (en un aparato lento pasaba; como en Entrar, `code-step.tsx`).
  const [refocus, setRefocus] = useState(0);
  useEffect(() => {
    if (refocus === 0) return;
    const el = document.getElementById('codigo') as HTMLInputElement | null;
    el?.focus();
    el?.select();
  }, [refocus]);

  async function check(value: string) {
    setBusy(true);
    setError(null);
    setRevisado(null);
    setResendFailed(false);
    setSentAgain(false);
    setEnvioFallo(false);
    const result = await confirmar(value).catch(() => null);
    if (result?.ok) {
      // Sigue «Revisando…» hasta que quien la usa cambie de paso o cierre la hoja.
      onListo(result.data);
      return;
    }
    setBusy(false);
    if (result?.message === SESSION_CLOSED) return setSinSesion(true);
    setShake((n) => n + 1);
    if (!result) {
      setError({ texto: ALUMNA_NETWORK_ERROR, icono: 'red' });
      return;
    }
    setError({ texto: result.message, icono: result.message === VENCIDO ? 'reloj' : 'info' });
    setRevisado(result.message);
    if (RECHAZADO.has(result.message)) setRejected(value);
    if (MUERTO.has(result.message)) {
      setDead(true);
      return;
    }
    setRefocus((n) => n + 1);
  }

  function type(value: string) {
    if (error) setError(null);
    setCode(value);
  }

  /** El aviso de Tu cuenta con «Escribir por WhatsApp» (`n-con-*`, `q-con-*`). */
  const llevaWhatsApp = (mensaje: string) => avisoConWhatsApp && !!waCodigo && (mensaje === NO_SALEN_MAS_TARDE || esTopeDelDia(mensaje));

  async function pedirOtro() {
    if (resending) return;
    setResending(true);
    setResendFailed(false);
    const result = await reenviar().catch(() => null);
    setResending(false);
    if (!result) {
      if (envioFallo) return setError({ texto: ALUMNA_NETWORK_ERROR, icono: 'info' });
      return setResendFailed(true);
    }
    if (!result.ok && result.message === SESSION_CLOSED) return setSinSesion(true);
    // Si abrió sin código y el aviso de Tu cuenta sigue ofreciendo WhatsApp, la liga no lo repite.
    if (result.ok || !envioFallo || !llevaWhatsApp(result.message)) setPidioOtro(true);
    if (!result.ok) {
      // El tope de códigos u otro error del servidor: bajo las casillas.
      setError({ texto: result.message, icono: 'info' });
      setFallas((n) => n + 1);
      setRevisado(null);
      // El tope del día: casillas vacías en tierra (`q-cod-*`). El código que ya tiene sigue sirviendo.
      if (esTopeDelDia(result.message)) {
        setCode('');
        if (!dead) setRefocus((n) => n + 1);
      }
      return;
    }
    // El botón que tenía el foco («Enviarme otro código») desaparece al revivir las casillas. Si el foco se quedara sin
    // dueño, la hoja (Base UI) lo recoge un instante después y en celular no se abre el teclado (caso 19b de Fable,
    // 2026-12-05). Por eso se pinta de una vez (`flushSync`) y el foco pasa a las casillas antes de que la hoja lo reclame.
    flushSync(() => {
      setError(null);
      setRevisado(null);
      setDead(false);
      setRejected(null);
      setCode('');
      setSentAgain(true);
      setEnvioFallo(false);
      setWait(RESEND_SECONDS);
    });
    document.getElementById('codigo')?.focus();
  }

  // Con «¿No te llega?» ya a la vista, el aviso va solo.
  const conWhatsApp = !pidioOtro && !!error && llevaWhatsApp(error.texto);

  if (sinSesion) return <SesionCerrada rotulo={rotulo} />;
  const leadCel = sentAgain ? 'Te mandamos otro. Búscalo en Spam.' : <CorreoMandado email={correo} />;
  return (
    <>
      <ASheetHeader
        compact
        leadAncho
        // Con un error, el error va solo, en todos los anchos (página 4: también en la ventana de Cambiar correo).
        leadClassName={error ? 'hidden' : undefined}
        step={<p className={ET}>{rotulo}</p>}
        title={titulo}
        lead={
          pc ? (
            <>
              <span className="block lg:hidden">{leadCel}</span>
              <span className="max-lg:hidden">{pc.lead}</span>
            </>
          ) : (
            <span className="block">{leadCel}</span>
          )
        }
      />
      {/* `.cod-m`: 4 px menos que el aire de la hoja, 12 bajo las casillas. */}
      <div className="flex flex-col gap-3">
        {/* En tableta, las casillas juntas al centro, como en Entrar (A2, D-60). */}
        <div className={BLOQUE_CODIGO}>
          <ACodeInput value={code} onChange={type} onComplete={check} disabled={busy || dead} dim={dead} error={!!error} retry={code !== rejected} shake={shake} errorId={error ? 'codigo-error' : undefined} />
        </div>
        {error ? (
          <ACodeError key={fallas} id="codigo-error" icon={error.icono} centro={conWhatsApp || esTopeDelDia(error.texto)}>
            {error.texto}
            {conWhatsApp ? (
              <>
                {' '}
                <LigaNoLlega wa={waCodigo} />
              </>
            ) : null}
          </ACodeError>
        ) : (
          // «Te mandamos un código nuevo.»: donde el renglón de arriba ya lo dice (celular y tableta; en Tu cuenta, también la
          // ventana), solo lo oye el lector de pantalla.
          <p role="status" className={cn('flex items-center justify-center gap-2 text-center text-sm text-(--a-txt2) empty:hidden', !busy && sentAgain && (pc ? 'max-lg:sr-only' : 'sr-only'))}>
            {busy ? (
              <>
                <Loader2 aria-hidden className="size-4 shrink-0 motion-safe:animate-spin" strokeWidth={1.8} />
                Revisando…
              </>
            ) : sentAgain ? (
              'Te mandamos un código nuevo.'
            ) : null}
          </p>
        )}
      </div>
      {dead ? (
        // `.f2-co .cod-m + .btn`: 2 px de más sobre el gap; el aviso sin internet, a 16 px (10d).
        <div className="mt-0.5 flex flex-col gap-2">
          <AButton id="otro-codigo" block onClick={pedirOtro} loading={resending} failed={resendFailed} aria-describedby={resendFailed ? 'reenvio-falla' : undefined}>
            Enviarme otro código
          </AButton>
          {resendFailed ? <ASinInternet id="reenvio-falla" /> : null}
        </div>
      ) : null}
      {/* `.entre.f2-re`: 14 px arriba, y las ligas juntas al centro. */}
      <div className={cn('mt-3.5 flex flex-col gap-2', BLOQUE_CODIGO)}>
        <div className={LIGAS_CODIGO}>
          {/* Con un código equivocado la cuenta atrás sigue, como en el dibujo (`mal`): pedir otro llega al terminar. */}
          {dead ? null : wait > 0 ? (
            <span className="text-sm leading-[1.45] text-(--a-txt2)">{`Reenviar en 0:${String(wait).padStart(2, '0')}`}</span>
          ) : (
            <ATextLink onClick={pedirOtro} disabled={busy} className={resendFailed ? 'text-em' : undefined} aria-describedby={resendFailed ? 'reenvio-falla' : undefined}>
              Enviarme otro código
            </ATextLink>
          )}
          {onOtroCorreo ? (
            <ATextLink onClick={onOtroCorreo} disabled={busy}>
              Escribir otro correo
            </ATextLink>
          ) : null}
          {liga}
          {revisado && extra ? extra(revisado) : null}
        </div>
        {!dead && resendFailed ? <ASinInternet id="reenvio-falla" /> : null}
      </div>
      {pidioOtro ? <NoTeLlega wa={waCodigo} /> : null}
      {pc ? pc.pie : null}
    </>
  );
}
