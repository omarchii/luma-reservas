'use client';

import { Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { confirmEmailChangeAction, requestEmailChangeAction } from '@/app/alumna/_acciones/correo';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { ACodeError, ACodeInput, BLOQUE_CODIGO, LIGAS_CODIGO } from '@/components/alumna/code-input';
import { ET } from '@/components/alumna/et';
import { AField } from '@/components/alumna/field';
import { CorreoEntero } from '@/components/alumna/correo-entero';
import { CorreoMandado } from '@/components/alumna/correo-mandado';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { EN_WHATSAPP } from '@/components/alumna/se-abre';
import { ATextLink, aTextLink } from '@/components/alumna/text-link';
import { ALUMNA_NETWORK_ERROR, CODE_NOT_ARRIVED, EMAIL_TAKEN, authMessage } from '@/lib/alumna/auth-messages';
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';
import { cn } from '@/lib/utils';

/** Cuánto espera para poder pedir otro código (como Entrar). */
const RESEND_SECONDS = 30;
const VENCIDO = authMessage({ code: 'OTP_EXPIRED' });
/** Con estos, mandar el mismo código otra vez no cambia nada. */
const RECHAZADO = new Set([authMessage({ code: 'INVALID_OTP' }), EMAIL_TAKEN]);
/** Con estos el código ya no sirve: las casillas se apagan y toca pedir otro. */
const MUERTO = new Set([VENCIDO, authMessage({ code: 'TOO_MANY_ATTEMPTS' })]);

type Props = {
  open: boolean;
  /** El correo con el que entra hoy: «Mientras, sigues entrando con…». */
  actual: string;
  /** El WhatsApp del estudio con el mensaje escrito, para «Escríbenos» junto a «Ese correo ya tiene una cuenta…». */
  waTomado: string | null;
  onClose: () => void;
  /** Ya cambió: la página cierra la hoja, se vuelve a leer y enseña el aviso con el correo nuevo. */
  onListo: (nuevo: string) => void;
};

/**
 * Mis datos › «Cambiar correo» (pantalla B, `.f2-ed.f2-co`): dos pasos en la misma hoja. En celular y tableta (`i-cor-*` de la
 * 4c), un renglón de apoyo por paso, a todo el ancho de la hoja en celular; con un error, el error va solo; sin las notas de
 * abajo, y el código como en Entrar. En la ventana de computadora (`h-win-cor-1280`), como el 2f.
 */
export function HojaCorreo({ open, actual, waTomado, onClose, onListo }: Props) {
  // El contenido se queda puesto mientras la hoja se va (Base UI la deja 500 ms): así no se vacía al bajar. `vez` sube
  // cada vez que se abre, para que empiece de cero en el primer paso.
  const [previo, setPrevio] = useState(open);
  const [vez, setVez] = useState(0);
  if (open !== previo) {
    setPrevio(open);
    if (open) setVez(vez + 1);
  }
  return (
    // 520 en computadora, con su ✕ («Tu correo nuevo», `h-win-*` de la 4c: la ventana normal).
    <ASheet open={open} onClose={onClose} size="dato">
      <CuerpoCorreo key={vez} actual={actual} waTomado={waTomado} onListo={onListo} />
    </ASheet>
  );
}

function Mientras({ actual, className }: { actual: string; className?: string }) {
  return (
    <p className={className}>
      Mientras, sigues entrando con <CorreoEntero correo={actual} fin="." className="font-medium text-ink" />
    </p>
  );
}

function CuerpoCorreo({ actual, waTomado, onListo }: Pick<Props, 'actual' | 'waTomado' | 'onListo'>) {
  const [paso, setPaso] = useState<'correo' | 'codigo'>('correo');
  const [nuevo, setNuevo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sinRed, setSinRed] = useState(false);

  async function pedir(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const valor = nuevo.trim().toLowerCase();
    setError(null);
    setSinRed(false);
    if (!correoCompleto(valor)) {
      setError(CORREO_INCOMPLETO);
      return;
    }
    setEnviando(true);
    const result = await requestEmailChangeAction({ newEmail: valor }).catch(() => null);
    setEnviando(false);
    if (!result) return setSinRed(true);
    if (!result.ok) return setError(result.message);
    setNuevo(valor);
    setPaso('codigo');
  }

  if (paso === 'codigo') return <PasoCodigo nuevo={nuevo} actual={actual} waTomado={waTomado} onOtroCorreo={() => setPaso('correo')} onListo={onListo} />;
  return (
    <>
      <ASheetHeader
        compact
        leadAncho
        leadClassName={error || sinRed ? 'max-lg:hidden' : undefined}
        step={<p className={ET}>Mis datos</p>}
        title="Tu correo nuevo"
        lead={
          <>
            <span className="lg:hidden">Te mandamos un código para confirmarlo.</span>
            <span className="max-lg:hidden">Te mandamos un código a ese correo para confirmar que es tuyo.</span>
          </>
        }
      />
      {/* `.f2-edc`: 4 arriba y 8 abajo. */}
      <form id="correo-form" onSubmit={pedir} noValidate className="flex flex-col gap-3.5 pt-1 pb-2">
        <AField id="correo-nuevo" label="Tu correo nuevo" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="nombre@correo.com" maxLength={254} value={nuevo} onChange={(e) => setNuevo(e.target.value)} error={error ?? undefined} />
      </form>
      <ASheetFooter>
        <AButton type="submit" form="correo-form" block loading={enviando} failed={sinRed} aria-describedby={sinRed ? 'correo-falla' : undefined}>
          {enviando ? 'Enviando…' : 'Enviarme un código'}
        </AButton>
        {/* `.e2-err`: a todo el ancho y a la izquierda; «Mientras…» sigue al centro. */}
        {sinRed ? <ASinInternet id="correo-falla" className="w-full text-left" /> : null}
        {/* `.f2-mi`: al centro, 8 px más abajo. Solo en la ventana de computadora. */}
        <Mientras actual={actual} className="mt-2 text-center text-sm leading-[1.45] text-(--a-txt2) max-lg:hidden" />
      </ASheetFooter>
    </>
  );
}

type Falla = { texto: string; icono: 'info' | 'reloj' | 'red' };

function PasoCodigo({ nuevo, actual, waTomado, onOtroCorreo, onListo }: { nuevo: string; actual: string; waTomado: string | null; onOtroCorreo: () => void; onListo: (nuevo: string) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Falla | null>(null);
  // Al confirmar, alguien ya tenía ese correo: junto al error va «Escríbenos».
  const [tomado, setTomado] = useState(false);
  // El código que ya se revisó y no sirvió: el mismo no se vuelve a mandar. Con los demás errores no se supo: pegarlo otra
  // vez sí lo manda (como en Entrar).
  const [rejected, setRejected] = useState<string | null>(null);
  const [dead, setDead] = useState(false);
  const [shake, setShake] = useState(0);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);
  const [resendFailed, setResendFailed] = useState(false);
  const [sentAgain, setSentAgain] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // Al vencer el código, el foco va al botón que lo reemplaza. Al reenviar bien vuelve a las casillas: eso lo hace
  // `reenviar`, en el mismo momento en que quita el botón (ver ahí).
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
    setTomado(false);
    setResendFailed(false);
    setSentAgain(false);
    const result = await confirmEmailChangeAction({ newEmail: nuevo, otp: value }).catch(() => null);
    if (result?.ok) {
      // Sigue «Revisando…» hasta que la página cierre la hoja.
      onListo(result.data.email);
      return;
    }
    setBusy(false);
    setShake((n) => n + 1);
    if (!result) {
      setError({ texto: ALUMNA_NETWORK_ERROR, icono: 'red' });
      return;
    }
    setError({ texto: result.message, icono: result.message === VENCIDO ? 'reloj' : 'info' });
    setTomado(result.message === EMAIL_TAKEN);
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

  async function reenviar() {
    if (resending) return;
    setResending(true);
    setResendFailed(false);
    const result = await requestEmailChangeAction({ newEmail: nuevo }).catch(() => null);
    setResending(false);
    if (!result) return setResendFailed(true);
    if (!result.ok) {
      // El tope de códigos u otro error del servidor: bajo las casillas.
      setError({ texto: result.message, icono: 'info' });
      setTomado(false);
      return;
    }
    // El botón que tenía el foco («Enviarme otro código») desaparece al revivir las casillas. Si el foco se quedara sin
    // dueño, la hoja (Base UI) lo recoge un instante después y en celular no se abre el teclado (caso 19b de Fable,
    // 2026-12-05). Por eso se pinta de una vez (`flushSync`) y el foco pasa a las casillas antes de que la hoja lo reclame.
    flushSync(() => {
      setError(null);
      setTomado(false);
      setDead(false);
      setRejected(null);
      setCode('');
      setSentAgain(true);
      setWait(RESEND_SECONDS);
    });
    document.getElementById('codigo')?.focus();
  }

  return (
    <>
      <ASheetHeader
        compact
        leadAncho
        leadClassName={error ? 'max-lg:hidden' : undefined}
        step={<p className={ET}>Mis datos</p>}
        title="Escribe tu código."
        lead={
          <>
            <span className="block lg:hidden">{sentAgain ? 'Te mandamos otro. Búscalo en Spam.' : <CorreoMandado email={nuevo} />}</span>
            <span className="max-lg:hidden">
              Lo mandamos a <CorreoEntero correo={nuevo} fin="." /> Se confirma solo al sexto número.
            </span>
          </>
        }
      />
      {/* `.cod-m`: 4 px menos que el aire de la hoja, 12 bajo las casillas. */}
      <div className="flex flex-col gap-3">
        {/* En tableta, las casillas juntas al centro, como en Entrar (A2, D-60). */}
        <div className={BLOQUE_CODIGO}>
          <ACodeInput value={code} onChange={type} onComplete={check} disabled={busy || dead} dim={dead} error={!!error} retry={code !== rejected} shake={shake} errorId={error ? 'codigo-error' : undefined} />
        </div>
        {error ? (
          <ACodeError id="codigo-error" icon={error.icono}>
            {error.texto}
          </ACodeError>
        ) : (
          // «Te mandamos un código nuevo.»: en celular y tableta ya lo dice el renglón de arriba; ahí solo lo oye el lector de pantalla.
          <p role="status" className={cn('flex items-center justify-center gap-2 text-center text-sm text-(--a-txt2) empty:hidden', !busy && sentAgain && 'max-lg:sr-only')}>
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
          <AButton id="otro-codigo" block onClick={reenviar} loading={resending} failed={resendFailed} aria-describedby={resendFailed ? 'reenvio-falla' : undefined}>
            Enviarme otro código
          </AButton>
          {resendFailed ? <ASinInternet id="reenvio-falla" /> : null}
        </div>
      ) : null}
      {/* `.entre.f2-re`: 14 px arriba, y las dos ligas juntas al centro. */}
      <div className={cn('mt-3.5 flex flex-col gap-2', BLOQUE_CODIGO)}>
        <div className={LIGAS_CODIGO}>
          {/* Con un código equivocado la cuenta atrás sigue, como en el dibujo (`mal`): pedir otro llega al terminar. */}
          {dead ? null : wait > 0 ? (
            <span className="text-sm leading-[1.45] text-(--a-txt2)">{`Reenviar en 0:${String(wait).padStart(2, '0')}`}</span>
          ) : (
            <ATextLink onClick={reenviar} disabled={busy} className={resendFailed ? 'text-em' : undefined} aria-describedby={resendFailed ? 'reenvio-falla' : undefined}>
              Enviarme otro código
            </ATextLink>
          )}
          <ATextLink onClick={onOtroCorreo} disabled={busy}>
            Escribir otro correo
          </ATextLink>
          {tomado && waTomado ? (
            <a href={waTomado} target="_blank" rel="noreferrer" className={aTextLink}>
              {/* El texto escondido va dentro del `span`: `.a-lnk > span` lo volvería parte del renglón (A1 del C8). */}
              <span>
                Escríbenos{EN_WHATSAPP}
              </span>
            </a>
          ) : null}
        </div>
        {!dead && resendFailed ? <ASinInternet id="reenvio-falla" /> : null}
      </div>
      {/* `.f2-no`: línea fina arriba, 16 px de margen, 14 de relleno y 6 entre renglones, al centro. Solo en la ventana de
          computadora: en celular y tableta se quitaron (`i-cor-*`). */}
      <div className="mt-4 flex flex-col gap-1.5 border-t border-(--a-hair) pt-3.5 text-center text-sm leading-[1.45] text-(--a-txt2) max-lg:hidden">
        <Mientras actual={actual} />
        <p>{CODE_NOT_ARRIVED}</p>
      </div>
    </>
  );
}
