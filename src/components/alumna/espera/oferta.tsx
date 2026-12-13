'use client';

import { Check, Clock, Info, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { anotarmeAction, salirDeListaAction, tomarLugarAction } from '@/app/alumna/_acciones/espera';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { useDesktop } from '@/components/alumna/use-desktop';
import type { OfertaVista } from '@/lib/alumna/espera';
import { laOLasEtiqueta } from '@/lib/alumna/fechas';
import {
  ERROR_ANOTAR,
  ERROR_SALIR,
  ERROR_TOMAR,
  FUERA_DE_USO,
  SIN_CLASE_AL_TOMAR,
  SIN_CLASE_OTRA_VEZ,
  TIEMPO_APOYO,
  TIEMPO_TEXTO,
  TITULO_NO_SE_PUDO,
  TITULO_OFERTA,
  TITULO_TIEMPO,
  VER_PAQUETES,
  YA_TOMADO,
  claseHref,
  frases,
  segundosRestantes,
} from '@/lib/alumna/espera-textos';
import { timeLabel } from '@/lib/booking/time';
import { Frases, SinClaseLinea, SinClaseRenglon, TituloE } from './piezas';
import { Reloj } from './reloj';

/** Cómo terminó: lo guarda quien contiene la ventana, para que no se pierda al volver a pintar la página (lectura 22). */
export type FinalOferta = 'tiempo' | 'sin_clase' | 'fuera_de_uso';

type Props = {
  o: OfertaVista;
  /** La hora del servidor (`useHoraServidor`). */
  servidor: number;
  /** Con dos a la vez: la que sigue (G10). */
  siguiente: OfertaVista | null;
  total: number;
  final: FinalOferta | null;
  setFinal: (f: FinalOferta) => void;
  /** La ✕, Esc o tocar fuera: no suelta nada. */
  onCerrar: () => void;
  /** Esc en un final (no tiene ✕): solo se quita el final, sin ir a otro lado. */
  onEsc: () => void;
  /**
   * Se va por una liga de la ventana: «Ver paquetes» junto a «Ya no te quedan clases» (G17: compra y vuelve dentro de su
   * tiempo, desde el aviso del horario, Mis clases o la campana) o «Ver el horario» y «Ver paquetes» de los finales. La liga ya lleva a
   * donde va: aquí solo se quita la ventana (y, sin final, se recuerda como la ✕).
   */
  onSale: () => void;
  /** Soltó el lugar con «No lo quiero». */
  onSuelta: () => void;
  /**
   * Ya no hay oferta que enseñar: se anotó otra vez y va a la clase (`navega`: se va a otra página), `tiempo` al tomar, o
   * el reloj llegó a cero con «Ya tomaste este lugar» (en esos dos la página se vuelve a pedir y se queda). Solo se
   * suelta; quien la contiene decide a dónde va el foco.
   */
  onListo: (como?: { navega: boolean }) => void;
  /** Tomó el lugar y va camino a la reserva hecha: quien la contiene la sigue enseñando, cargando (C10). */
  onYendo: () => void;
  /**
   * «No lo quiero» de un lugar que ya tomó en otro aparato (G24): la acción vuelve a pintar la página sin esta oferta.
   * Quien la contiene puede dejarla fija con el renglón (el aviso al abrir la app); si no, se va con la página.
   */
  onYaTomado?: () => void;
  /** Quien la contiene la tiene fija con «Ya tomaste este lugar»: el renglón sigue aunque falle otra acción. */
  yaTomado?: boolean;
};

/** «Se liberó tu lugar» con su reloj, y sus finales (`ofertaWin` y `ofertaNo` de mas-2e.js; `ur-fin` de mas-comp2.js). */
export function OfertaVentana({ o, servidor, siguiente, total, final, setFinal, onCerrar, onEsc, onSale, onSuelta, onListo, onYendo, onYaTomado, yaTomado: fijaYaTomado = false }: Props) {
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const seg = segundosRestantes(o.oferta.expiresAt, servidor);
  const [pending, start] = useTransition();
  const [accion, setAccion] = useState<'tomar' | 'soltar' | 'anotar' | null>(null);
  const [yendo, setYendo] = useState(false);
  const [error, setError] = useState<{ en: 'tomar' | 'soltar' | 'anotar'; texto: string } | null>(null);
  // G24: «No lo quiero» después de tomarlo en otro aparato no es un error: un aviso con palomita, sin tierra. Si quien la
  // contiene la dejó fija (el aviso al abrir la app), manda lo suyo: otra acción que falle no quita el renglón ni hace
  // que el reloj en cero diga «Se acabó el tiempo» de un lugar que ya es suyo. Si no (la página de la clase), lo de aquí.
  const [yaTomadoAqui, setYaTomado] = useState(false);
  const yaTomado = fijaYaTomado || yaTomadoAqui;
  const errorId = useId();
  const sinId = useId();
  const horario = horarioHref(o.date, coach);
  const desktop = useDesktop();

  // Lectura 24: al llegar a cero con la ventana abierta, su final, y el servidor vence la oferta. Con «Ya tomaste este
  // lugar» el lugar ya es suyo: no dice «Se acabó el tiempo», se cierra sola y la página se vuelve a pedir (2026-12-05).
  // Una sola vez: quien la contiene tarda una pintura en quitarla.
  const cerro = useRef(false);

  // D-56: al pasar a «Ya tomaste», «No lo quiero» (que tenía el foco) ya no existe: el foco va a «Ver en Mis clases». La
  // hoja devuelve el foco a sí misma al perder el botón: se reafirma en el cuadro siguiente (como `LugarCuerpo`).
  const verMisClases = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (!yaTomado || final) return;
    verMisClases.current?.focus();
    const frame = requestAnimationFrame(() => verMisClases.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [yaTomado, final]);
  useEffect(() => {
    if (seg !== 0 || final || pending || yendo || cerro.current) return;
    if (yaTomado) {
      cerro.current = true;
      onListo();
      router.refresh();
      return;
    }
    setFinal('tiempo');
    router.refresh();
  }, [seg, final, pending, yendo, yaTomado, setFinal, onListo, router]);

  function tomar() {
    setError(null);
    setYaTomado(false);
    setAccion('tomar');
    start(async () => {
      const r = await tomarLugarAction({ entryId: o.entryId }).catch(() => null);
      if (!r) return setError({ en: 'tomar', texto: ERROR_TOMAR });
      if (!r.ok) return setError({ en: 'tomar', texto: r.message });
      if (r.data.kind === 'hecha') {
        setYendo(true);
        onYendo();
        router.push(`/clase/${r.data.classId}/hecha`);
        return;
      }
      if (r.data.kind === 'sin_clase' || r.data.kind === 'fuera_de_uso') return setFinal(r.data.kind);
      // `tiempo` (lectura 19): puede no ser el tiempo; se cierra y la página se vuelve a pedir.
      onListo();
      router.refresh();
    });
  }

  function soltar() {
    setError(null);
    setYaTomado(false);
    setAccion('soltar');
    start(async () => {
      const r = await salirDeListaAction({ entryId: o.entryId }).catch(() => null);
      if (!r) return setError({ en: 'soltar', texto: ERROR_SALIR });
      if (!r.ok) return setError({ en: 'soltar', texto: r.message });
      if (r.data.kind === 'ya_tomado') {
        setYaTomado(true);
        onYaTomado?.();
        return;
      }
      onSuelta();
    });
  }

  function anotar() {
    setError(null);
    setYaTomado(false);
    setAccion('anotar');
    start(async () => {
      const r = await anotarmeAction({ classId: o.classId }).catch(() => null);
      if (!r) return setError({ en: 'anotar', texto: ERROR_ANOTAR });
      if (!r.ok) return setError({ en: 'anotar', texto: r.message });
      onListo({ navega: true });
      // Con lugar libre, Elegir lugar; si no, «Ya estás en la lista.» (lecturas 21 y 25).
      router.push(claseHref(o.classId, { anotada: r.data.kind === 'anotada', coach }));
    });
  }

  const fallo = (en: 'tomar' | 'soltar' | 'anotar') => (error?.en === en ? <AButtonError id={errorId}>{error.texto}</AButtonError> : null);
  const ocupado = (en: 'tomar' | 'soltar' | 'anotar') => (pending || yendo) && accion === en;
  const verHorario = (variant: 'primary' | 'outline') => (
    <Link href={horario} onClick={onSale} className={aButton({ variant, block: true })}>
      Ver el horario
    </Link>
  );

  if (final) {
    // Los finales: «Se acabó el tiempo» (G12, G19), «ya no tenía clase» (G9) y «el reformer salió de uso» (G18).
    // Otra `key`: el foco pasa al título nuevo (el botón que lo tenía ya no existe). Como el dibujo (`.ur-fin`), sin ✕:
    // se sale por sus botones. El ícono va en el círculo de línea fina (`.e-ico`), no en el blanco de la clase.
    const tiempo = final === 'tiempo';
    // En computadora, «Se acabó el tiempo» lleva un renglón, como la hoja de celular de la lista (lo pidió el usuario el
    // 2026-12-12, tras comparar la tanda 5 de la 4c); en celular y tableta sigue con los dos de antes.
    const lineas = tiempo ? (desktop ? [TIEMPO_APOYO] : frases(TIEMPO_TEXTO)) : frases(final === 'sin_clase' ? SIN_CLASE_AL_TOMAR : FUERA_DE_USO);
    const Icono = tiempo ? Clock : Info;
    return (
      <ASheet key={`final-${final}`} open onEsc={onEsc} size="ofertaFin">
        <ASheetHeader
          compact
          center
          icon={
            <span aria-hidden className="mt-1 grid size-14 shrink-0 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(44_44_44/0.3)]">
              <Icono className="size-6" strokeWidth={1.6} />
            </span>
          }
          title={<TituloE t={tiempo ? TITULO_TIEMPO : TITULO_NO_SE_PUDO} />}
          lead={<Frases lineas={lineas} />}
        />
        <div className="flex w-full flex-col gap-2">
          {tiempo && o.oferta.sinClase ? (
            <>
              {verHorario('primary')}
              <SinClaseRenglon texto={SIN_CLASE_OTRA_VEZ} accion={o.oferta.paquetes ? VER_PAQUETES : null} onAccion={onSale} />
            </>
          ) : tiempo ? (
            <>
              <AButton block loading={ocupado('anotar')} failed={error?.en === 'anotar'} aria-describedby={error?.en === 'anotar' ? errorId : undefined} onClick={anotar}>
                {ocupado('anotar') ? 'Anotándote…' : 'Anotarme otra vez'}
              </AButton>
              {fallo('anotar')}
              {verHorario('outline')}
            </>
          ) : final === 'sin_clase' ? (
            <>
              <Link href="/paquetes" onClick={onSale} className={aButton({ block: true })}>
                Ver paquetes
              </Link>
              {verHorario('outline')}
            </>
          ) : (
            verHorario('primary')
          )}
        </div>
      </ASheet>
    );
  }

  const tomando = ocupado('tomar');
  const soltando = ocupado('soltar');
  const reloj = <Reloj seg={seg} total={o.oferta.totalSeg} />;
  // A5: «Tomar mi lugar» apagado (sin clase para ese día) se alcanza con Tab y nombra su porqué, como el error.
  const describeTomar = [error?.en === 'tomar' ? errorId : null, o.oferta.sinClase ? sinId : null].filter(Boolean).join(' ') || undefined;
  return (
    <ASheet key="oferta" open onClose={onCerrar} size="oferta">
      {/* Computadora: el reloj arriba del título (`ur-cen`); celular: debajo, con «para tomarlo» (`.ur3-rj`). */}
      {/* D-56 (J2): con «Ya tomaste este lugar» va sin reloj; el lugar ya es suyo. */}
      {yaTomado ? null : <div className="hidden justify-center lg:flex">{reloj}</div>}
      {/* D-31 (`e5.js`, `VOZ`): con el lugar ya tomado no queda nada que decidir y la ✕ solo se llama «Cerrar». */}
      <ASheetHeader compact centerLg closeLabel={yaTomado ? 'Cerrar' : 'Cerrar y decidir después'} step={<p className={ET}>{total > 1 ? `Lista de espera · 1 de ${total}` : 'Lista de espera'}</p>} title={<TituloE t={TITULO_OFERTA} />} />
      {yaTomado ? null : (
        <div className="flex flex-col items-center gap-2 lg:hidden">
          {reloj}
          <span className="text-sm leading-[1.45] text-(--a-txt2)">para tomarlo</span>
        </div>
      )}
      {/* La clase (`.ur-c`), en su tarjeta blanca. */}
      <div className="flex w-full items-center gap-4 rounded-[20px] bg-(--a-card) p-3.5 text-left shadow-(--a-card-shadow)">
        <CoachAvatar coach={o.coach} size="l" />
        <span className="flex min-w-0 flex-col gap-1">
          <span className={ET}>{o.day.title}</span>
          <Hora time={o.time} />
          <span className="text-(--a-txt2)">
            con {o.coach.short} · {o.duration} min
          </span>
        </span>
      </div>
      {/* `.ur-d`: en celular a todo el ancho; en computadora, al centro como grupo (`.ur-cen .ur-d`). */}
      {/* Con «Ya tomaste» no va: el plazo y qué clase usa hablan de tomarlo, y ya lo tomó (D-56, sin reloj). */}
      {yaTomado ? null : (
        <ul className="flex w-full max-w-full flex-col gap-2 text-left lg:mx-auto lg:w-fit">
          <li className="flex items-start gap-2.5 text-sm leading-[1.4] text-(--a-txt2)">
            <Clock aria-hidden className="mt-px size-[18px] shrink-0 text-ink" strokeWidth={1.6} />
            <span>
              Te lo guardamos hasta {laOLasEtiqueta(o.oferta.hasta)} <b className="font-medium text-ink">{o.oferta.hasta}</b>
            </span>
          </li>
          {o.oferta.sinClase ? (
            // G17: sin clase para ese día, la frase del motivo en tierra y «Ver paquetes».
            <SinClaseLinea como="li" id={sinId} usa={o.oferta.usa} paquetes={o.oferta.paquetes} onVerPaquetes={onSale} />
          ) : (
            <li className="flex items-start gap-2.5 text-sm leading-[1.4] text-(--a-txt2)">
              <Ticket aria-hidden className="mt-px size-[18px] shrink-0 text-ink" strokeWidth={1.6} />
              <span>{o.oferta.usa}</span>
            </li>
          )}
        </ul>
      )}
      {/* G24 y D-60 (`.gc-ya-c`): en un renglón, al centro y arriba del botón; palomita de 16 a 6 px del texto, 14 px con peso
          500 y carbón al 70 % (5.03:1 sobre el marfil de la ventana). Se anuncia sin interrumpir: la región `status` está
          siempre para que el lector lea el renglón al aparecer. Vacía va `sr-only` (absoluta: no ocupa lugar ni suma el
          `gap` de la ventana), sin `display:contents`, que Safari no siempre expone. Aparece como el dibujo (`gc-aparece`:
          0.25 s, subiendo 4 px), sin su retraso: sale con la ventana ya abierta. Sin animarse con «reducir movimiento». */}
      <p
        role="status"
        className={
          yaTomado
            ? 'flex max-w-full items-start gap-1.5 self-center text-left text-sm leading-[1.4] font-medium text-ink/70 motion-safe:animate-[a-ya-aparece_0.25s_ease-out_both]'
            : 'sr-only'
        }
      >
        {yaTomado ? (
          <>
            <Check aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
            <span className="min-w-0">{YA_TOMADO}</span>
          </>
        ) : null}
      </p>
      <div className="flex w-full flex-col gap-2">
        {yaTomado ? (
          // D-56 (J2): ya no queda nada que decidir; un solo botón a Mis clases. La ✕ («Cerrar») también la quita.
          <Link ref={verMisClases} href="/mis-clases" onClick={onSale} className={aButton({ block: true })}>
            Ver en Mis clases
          </Link>
        ) : (
          <>
            <AButton block loading={tomando} apagado={o.oferta.sinClase} disabled={soltando} failed={error?.en === 'tomar'} aria-describedby={describeTomar} onClick={tomar}>
              {tomando ? 'Tomando tu lugar…' : 'Tomar mi lugar'}
            </AButton>
            {fallo('tomar')}
            <AButton variant="outline" block loading={soltando} disabled={tomando} failed={error?.en === 'soltar'} aria-describedby={error?.en === 'soltar' ? errorId : undefined} onClick={soltar}>
              {soltando ? 'Saliendo de la lista…' : 'No lo quiero'}
            </AButton>
            {fallo('soltar')}
          </>
        )}
      </div>
      {siguiente ? (
        <p className="w-full border-t border-(--a-hair) pt-3 text-center text-sm text-(--a-txt2) [text-wrap:balance]">
          También se liberó tu lugar {siguiente.day.tag === 'HOY' ? 'de hoy' : `del ${siguiente.day.title.toLowerCase()}`} a las {timeLabel(siguiente.time)}. Te lo enseñamos enseguida.
        </p>
      ) : null}
    </ASheet>
  );
}
