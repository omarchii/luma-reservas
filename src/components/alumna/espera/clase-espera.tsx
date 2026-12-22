'use client';

import { Check, Clock, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';
import { anotarmeAction, salirDeListaAction } from '@/app/alumna/_acciones/espera';
import { enVueloDe } from '@/components/alumna/compra/tope-accion';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { Datos } from '@/components/alumna/reservar/lugar-sheet';
import { ASheet, ASheetHeader, PIE_FIJO } from '@/components/alumna/sheet';
import { aTextLink } from '@/components/alumna/text-link';
import { useDesktop } from '@/lib/use-desktop';
import { prefersReducedMotion } from '@/lib/breakpoints';
import type { Clase } from '@/lib/alumna/clase';
import type { Espera } from '@/lib/alumna/espera';
import {
  ERROR_ANOTAR,
  ERROR_SALIR,
  SIN_CLASE_OTRA_VEZ,
  TIEMPO_APOYO,
  TITULO_LLENA,
  TITULO_TIEMPO,
  YA_TOMADO_LISTA,
  claseHref,
  lineasLista,
  lineasLlena,
  tituloLista,
  type MomentoLista,
  type PantallaEspera,
} from '@/lib/alumna/espera-textos';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';
import { Frases, IconoCirculo, Lineas, OtrasClases, SinClaseRenglon, TituloE } from './piezas';

/*
 * La clase de la lista de espera en `/clase/[id]` (grupos A, B y D del dibujo Ph2sLS… v4): «Esta clase está llena»,
 * «Estás en la lista» y «Se acabó el tiempo». La forma es la de «la clase ya no se puede reservar» del 2c: hoja en
 * celular y columna derecha en computadora. «Se liberó tu lugar» es otra pieza (tarea 11).
 */

type Props = { espera: Espera; clase: Clase; pantalla: Exclude<PantallaEspera, 'ofrecida'>; momento: MomentoLista };

/** Anotarse y salir, en la hoja y en la columna (lecturas 16, 21, 25 y 30). */
function useLista(espera: Espera, clase: Clase, coach: string | null) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [accion, setAccion] = useState<'anotar' | 'salir' | null>(null);
  const [error, setError] = useState<{ en: 'anotar' | 'salir'; texto: string } | null>(null);

  function anotar() {
    setError(null);
    setAccion('anotar');
    start(async () => {
      // Sin internet la acción no llega: el texto del dibujo (lectura 30). Si el servidor contestó un error, el suyo.
      const r = await enVueloDe(anotarmeAction({ classId: clase.id })).catch(() => null);
      if (!r) return setError({ en: 'anotar', texto: ERROR_ANOTAR });
      if (!r.ok) return setError({ en: 'anotar', texto: r.message });
      // Con lugar libre, Elegir lugar (lectura 25); si no, «Ya estás en la lista.» (lectura 21). Con su filtro (lectura 33).
      router.replace(claseHref(clase.id, { anotada: r.data.kind === 'anotada', coach }));
    });
  }

  function salir() {
    if (!espera.entryId) return;
    const entryId = espera.entryId;
    setError(null);
    setAccion('salir');
    start(async () => {
      const r = await enVueloDe(salirDeListaAction({ entryId })).catch(() => null);
      if (!r) return setError({ en: 'salir', texto: ERROR_SALIR });
      if (!r.ok) return setError({ en: 'salir', texto: r.message });
      if (r.data.kind === 'ya_tomado') return setError({ en: 'salir', texto: YA_TOMADO_LISTA });
      // Sin preguntar (G7): de regreso a «Esta clase está llena», sin las marcas de la dirección.
      router.replace(claseHref(clase.id, { coach }));
    });
  }

  return { anotar, salir, pending, accion, error };
}

type Partes = { icono: ReactNode; titulo: ReactNode; lead: ReactNode | null; cuerpo: ReactNode; pie: ReactNode };

/**
 * Lo que pinta cada pantalla (`vLlena`, `vEnLista` y `vTiempo` de mas-2e.js). `caja`: en computadora, los renglones van
 * en el recuadro blanco; `otrasCls`, el ajuste de «Otras clases» en la columna (`.pc-rail .e2-o`).
 */
function usePartes({ espera, clase, pantalla, momento }: Props, coach: string | null, caja: boolean, otrasCls?: string): Partes {
  const l = useLista(espera, clase, coach);
  const errorId = useId();
  const horario = horarioHref(clase.date, coach);
  const hoy = clase.day.tag === 'HOY';
  // Junto a la frase de por qué no, la acción de Elegir lugar: «Ver paquetes» o, en pausa, «Quitar la pausa» (2026-12-05).
  const accion = clase.credit.kind === 'sin' ? clase.credit.accion : null;
  // «Se acabó el tiempo» dice «para anotarte otra vez» si no tiene clase; con la pausa, la frase de la pausa (la del servidor).
  const otraVez = clase.credit.kind === 'sin' && clase.credit.reason !== 'pausa';
  const anotando = l.pending && l.accion === 'anotar';
  const saliendo = l.pending && l.accion === 'salir';
  const fallo = (en: 'anotar' | 'salir') => l.error?.en === en;
  // `scroll-mb-6`: al rodar hasta él queda con el aire de abajo de la hoja, como si la hubiera bajado hasta el final.
  const err = (en: 'anotar' | 'salir') => (l.error?.en === en ? <AButtonError id={errorId} className="scroll-mb-6">{l.error.texto}</AButtonError> : null);
  // El aviso de un fallo sale bajo su botón: a 360 × 740 en «Esta clase está llena» quedaba fuera de la pantalla. Al salir,
  // la hoja (o la página) rueda lo justo para que se vea entero; si ya se ve, no se mueve. Con «reducir movimiento», sin animar.
  useEffect(() => {
    if (!l.error) return;
    document.getElementById(errorId)?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [l.error, errorId]);
  const otras = <OtrasClases otras={espera.otras} coaches={espera.coaches} hoy={hoy} coach={coach} className={otrasCls} />;

  if (pantalla === 'en_lista') {
    const t = tituloLista(momento);
    return {
      icono: <IconoCirculo icon={t.palomita ? Check : Users} oscuro={t.palomita} />,
      titulo: <TituloE t={t} />,
      lead: t.lead.length ? <Frases lineas={t.lead} /> : null,
      cuerpo: <Lineas lineas={lineasLista(espera.modo, espera.tiempoOferta, espera.lugar, momento)} caja={caja} />,
      pie: (
        <>
          <Link href="/mis-clases" className={aButton({ block: true })}>
            Ver mis clases
          </Link>
          <AButton variant="outline" block loading={saliendo} failed={fallo('salir')} aria-describedby={fallo('salir') ? errorId : undefined} onClick={l.salir}>
            {saliendo ? 'Saliendo de la lista…' : 'Salir de la lista'}
          </AButton>
          {err('salir')}
        </>
      ),
    };
  }

  if (pantalla === 'tiempo') {
    return {
      icono: <IconoCirculo icon={Clock} />,
      titulo: <TituloE t={TITULO_TIEMPO} />,
      // Un renglón en la hoja (celular y tableta; grupo 5 de la sexta página de la 4c) y también en la columna de computadora
      // (lo pidió el usuario el 2026-12-12, tras comparar la tanda 5 de la 4c).
      lead: <Frases lineas={[TIEMPO_APOYO]} />,
      cuerpo: otras,
      pie:
        espera.noPuedeAnotarse !== null ? (
          <>
            <Link href={horario} className={aButton({ block: true })}>
              Ver el horario
            </Link>
            <SinClaseRenglon texto={otraVez ? SIN_CLASE_OTRA_VEZ : espera.noPuedeAnotarse} accion={accion} />
          </>
        ) : (
          <>
            <AButton block loading={anotando} failed={fallo('anotar')} aria-describedby={fallo('anotar') ? errorId : undefined} onClick={l.anotar}>
              {anotando ? 'Anotándote…' : 'Anotarme otra vez'}
            </AButton>
            {err('anotar')}
            <Link href={horario} aria-disabled={anotando || undefined} tabIndex={anotando ? -1 : undefined} className={cn(aButton({ variant: 'outline', block: true }), anotando && 'pointer-events-none opacity-50')}>
              Ver el horario
            </Link>
          </>
        ),
    };
  }

  // Llena.
  return {
    icono: <IconoCirculo icon={Users} />,
    titulo: <TituloE t={TITULO_LLENA} />,
    lead: null,
    cuerpo: (
      <>
        <Lineas lineas={lineasLlena(espera.modo, espera.tiempoOferta)} caja={caja} />
        {otras}
      </>
    ),
    pie:
      espera.noPuedeAnotarse !== null ? (
        <>
          <AButton block disabled>
            Anotarme en la lista de espera
          </AButton>
          <SinClaseRenglon texto={espera.noPuedeAnotarse} accion={accion} />
        </>
      ) : (
        <>
          <AButton block loading={anotando} failed={fallo('anotar')} aria-describedby={fallo('anotar') ? errorId : undefined} onClick={l.anotar}>
            {anotando ? 'Anotándote…' : 'Anotarme en la lista de espera'}
          </AButton>
          {fallo('anotar') ? err('anotar') : <small className="text-sm leading-[21px] text-(--a-txt2)">Anotarte no usa clases.</small>}
        </>
      ),
  };
}

/** Computadora: la columna derecha (`hoja2e` con `S.pc` de mas-2e.js), como la clase que ya no se puede reservar. */
export function EsperaRail(props: Props) {
  const { clase } = props;
  const [coach] = useHorarioParam('coach');
  const p = usePartes(props, coach, true, '-mt-1');
  // Como Elegir lugar: al abrir (o al pasar de una pantalla a otra), el foco va al título.
  const titulo = useRef<HTMLHeadingElement>(null);
  const conCobro = !!clase.comprar;
  useEffect(() => {
    // Con «Se acabó el tiempo.» encima (N5 de la compra) la columna cambia debajo: el foco se queda en la ventana.
    if (conCobro && document.querySelector('[role="dialog"]')) return;
    titulo.current?.focus();
  }, [props.pantalla, props.momento, conCobro]);
  return (
    // Con el botón apagado la columna se aprieta (`.pc-rail:has(.ap-r)`): 16 px entre piezas, como Elegir lugar.
    <div className="flex flex-col gap-6 has-[.ap-r]:gap-4">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className={ET}>Lista de espera</p>
        <Link href={horarioHref(clase.date, coach)} className={aTextLink}>
          <span>Cerrar</span>
        </Link>
      </div>
      <div className="flex items-center gap-4">
        <CoachAvatar coach={clase.coach} size="l" />
        <span className="flex min-w-0 flex-col gap-[3px]">
          {/* G26 (`mas-2e.js:170, 183`): sin el mes, «MIÉRCOLES 9»; hoy sigue «HOY · LUNES 30». Elegir lugar y cambiar de
              clase se quedan con el mes (decidido el 2026-12-05; van a la pausa de base compartida). */}
          <span className={ET}>{clase.day.eyebrowDia}</span>
          <Hora time={clase.time} />
          <span className="text-sm text-(--a-txt2)">
            Con {clase.coach.short} · {clase.duration} minutos
          </span>
        </span>
      </div>
      {/* `.np-t`: 4 px de más arriba y 8 px arriba y abajo, como en «la clase ya no se puede reservar». */}
      <div className="mt-1 flex flex-col items-center gap-2.5 py-2 text-center">
        {p.icono}
        <h2 ref={titulo} tabIndex={-1} className="font-heading text-(length:--a-l-h3) leading-6 outline-none">
          {p.titulo}
        </h2>
        {p.lead ? <p className="text-(--a-txt2) [text-wrap:balance]">{p.lead}</p> : null}
      </div>
      {p.cuerpo}
      <div className="flex flex-col items-center gap-2">{p.pie}</div>
    </div>
  );
}

/** Celular: la hoja sobre el horario (`hoja2e` de mas-2e.js), con las dos pastillas de la clase. */
export function EsperaHoja(props: Props) {
  const { clase } = props;
  const desktop = useDesktop();
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const p = usePartes(props, coach, false);
  return (
    <ASheet open={desktop === false} onClose={() => router.push(horarioHref(clase.date, coach))}>
      {/* Con otra `key` el encabezado se vuelve a montar y se lleva el foco: al anotarse o salir cambia de pantalla sin cerrar la hoja. */}
      <ASheetHeader
        key={`${props.pantalla}-${props.momento}`}
        compact
        center
        icon={p.icono}
        step={<p className={ET}>{`${clase.day.short} · ${timeLabel(clase.time)}`}</p>}
        title={p.titulo}
        lead={p.lead ?? undefined}
      />
      <div className="flex flex-wrap justify-center gap-3">
        <Datos clase={clase} />
      </div>
      {p.cuerpo}
      {/* Con las otras clases del día la hoja puede llegar a su tope: en celular los botones van fijos abajo, completos, a 16
          de lo que rueda (grupo 5 de la sexta página de la 4c). «Estás en la lista», sin dibujo nuevo, sigue como estaba. */}
      {props.pantalla === 'en_lista' ? (
        <div className="flex flex-col items-center gap-2 pt-3">{p.pie}</div>
      ) : (
        <div data-pie className={cn('flex flex-col items-center gap-2 min-[600px]:pt-3', PIE_FIJO)}>
          {p.pie}
        </div>
      )}
    </ASheet>
  );
}
