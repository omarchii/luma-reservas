'use client';

import { CalendarX, ChevronRight, CircleX, WifiOff } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { alumnaDeLaClaseAction, diaAction } from '@/app/panel/clases/actions';
import { CancelarReserva } from '@/app/panel/clases/cancelar-reserva';
import { Contexto, type ContextoDeClases } from '@/app/panel/clases/contexto';
import { BoletoDeCancelar, CancelarClase } from '@/app/panel/clases/hoja-cancelar-clase';
import { Avatar } from '@/components/kit/avatar';
import { Forma, Hueso } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, Tropiezo } from '@/components/panel/hoja-d33';
import { DiaConFlechas } from '@/components/panel/hoja-reservar';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { timeLabel } from '@/lib/booking/time';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import {
  CANCELAR_TODA,
  CARGANDO_CLASES,
  NO_CARGARON,
  OTRO_DIA,
  REVISA_INTERNET,
  TITULO_QUE_CLASE,
  bajoTituloQuien,
  clasesParaCancelar,
  sinClasesTitulo,
  tituloQuien,
  vozDeClase,
} from '@/lib/panel/inicio-cancelar';
import { tomadosDe } from '@/lib/panel/lugares';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';

type Paso =
  | { tipo: 'clase' }
  | { tipo: 'quien'; clase: ClaseEquipo }
  | { tipo: 'reserva'; clase: ClaseEquipo; reserva: ReservaEquipo }
  | { tipo: 'toda'; clase: ClaseEquipo };

/** Entre piezas, 14 (`.d-hoja.c1b-ch`, c1-b.css:121). */
const CUERPO = 'gap-3.5';
/**
 * La tarjeta de renglones (`.c1b-li`, c1-b.css:127): blanca, radio y sombra de tarjeta, relleno 4 14; entra subiendo 8 en .3 s
 * (`c1b-en`, c1-b.css:11 y 140); sin movimiento, aparece sin más (c1-b.css:141).
 */
const TARJETA = 'flex flex-col divide-y divide-line rounded-card bg-surface px-3.5 py-1 shadow-card motion-safe:animate-[luma-entra_300ms_var(--e-ui)_both]';
/**
 * Un renglón (`.c1b-re`, c1-b.css:129-139): 56 de alto, 10 entre piezas, a la izquierda; en computadora el título en tierra al
 * pasar; al apretar, la foto o el círculo a .92 en .16 s.
 */
const RENGLON =
  'group flex min-h-14 w-full items-center gap-2.5 text-left text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';
/** Lo que se aprieta: la foto de 40 o el círculo del ícono. */
const APRIETA = 'motion-safe:transition-transform motion-safe:duration-[160ms] motion-safe:ease-ui motion-safe:group-active:scale-[.92]';
/** Los textos: el título 17/500 y su detalle 15 secundario en el mismo renglón si caben, a 8. */
const TEXTOS = 'flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2';
const TITULO = 'text-[1.0625rem] leading-[1.3] font-medium transition-colors duration-200 lg:group-hover:text-em';
const DETALLE = 'text-[0.9375rem] text-muted-ink not-italic';
const FLECHA = <ChevronRight aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} />;

/**
 * Las preguntas de Clases leen su contexto: `ahora` (lo que falta para la clase) y `ocupar` (`useGuardando`). Fuera de Clases
 * no hay pantalla que se vuelva a leer sola ni a dónde moverse: lo demás se queda quieto. Vive aquí para no tocar
 * `clases/contexto.ts`.
 */
function contextoDelInicio(permisos: ReadonlySet<PermissionKey>, hoy: string, ahora: Date): ContextoDeClases {
  const nada = () => {};
  return {
    permisos,
    ventana: { hoy, desde: hoy, vistaHasta: hoy, abiertosAntes: [], armadoHasta: hoy, descansa: [], descansosConClase: [], listaAbreMinutos: 0 },
    dia: hoy,
    titulo: 'Clases',
    ir: nada,
    abrirClase: nada,
    cerrarClase: nada,
    yendo: false,
    yendoA: null,
    yendoAClase: null,
    ahora,
    ocupar: () => nada,
  };
}

/**
 * «Cancelar» desde el Inicio (crítica 1, F9; spec §10; `c1bCan`, c1-b.js:322-372): una sola hoja con tres pasos, sin salir
 * del Inicio. «¿Qué clase?» y «¿A quién le cancelas?», sin ícono, al centro y con ✕ («Regresar» lleva la ✕ además, D-69);
 * las dos preguntas de Clases, reusadas, con su «No, dejarla» que regresa al paso 2 y sin ✕. Cada apertura nace de nuevo
 * (`key`, hacer-algo.tsx): empieza en hoy y en el paso 1.
 */
export function HojaCancelar({
  open,
  onOpenChange,
  hoy,
  dias,
  permisos,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  hoy: string;
  /** Los días con flechas: los mismos de «Reservar» (los que ve la alumna). */
  dias: string[];
  permisos: ReadonlySet<PermissionKey>;
}) {
  const [dia, setDia] = useState(hoy);
  const [paso, setPaso] = useState<Paso>({ tipo: 'clase' });
  const [ahora] = useState(() => new Date());
  // Uno por apertura (la hoja nace de nuevo con cada una): `permisos` llega como un `Set` nuevo en cada pintado del Inicio.
  const [contexto] = useState(() => contextoDelInicio(permisos, hoy, ahora));
  const cerrar = () => onOpenChange(false);
  const aQuien = (clase: ClaseEquipo) => setPaso({ tipo: 'quien', clase });
  let cuerpo: ReactNode;
  if (paso.tipo === 'clase') {
    cuerpo = <QueClase dia={dia} dias={dias} hoy={hoy} ahora={ahora} permisos={permisos} alDia={setDia} alElegir={aQuien} />;
  } else if (paso.tipo === 'quien') {
    const c = paso.clase;
    cuerpo = (
      <AQuien
        clase={c}
        hoy={hoy}
        permisos={permisos}
        alReserva={(reserva) => setPaso({ tipo: 'reserva', clase: c, reserva })}
        alToda={() => setPaso({ tipo: 'toda', clase: c })}
        alRegresar={() => setPaso({ tipo: 'clase' })}
      />
    );
  } else if (paso.tipo === 'toda') {
    // Solo si aún no empieza, aunque la hoja se abriera antes: lo frena el servidor (decisión del usuario, 2026-12-16).
    cuerpo = <CancelarClase clase={paso.clase} hoy={hoy} volver={() => aQuien(paso.clase)} cerrar={cerrar} soloSinEmpezar />;
  } else {
    cuerpo = <ReservaPorCancelar clase={paso.clase} reserva={paso.reserva} hoy={hoy} volver={() => aQuien(paso.clase)} cerrar={cerrar} />;
  }
  return (
    <Contexto value={contexto}>
      <HojaD33 open={open} onOpenChange={onOpenChange} icono={null} centrado titulo={TITULO_QUE_CLASE} sinSalida botones={null}>
        {cuerpo}
      </HojaD33>
    </Contexto>
  );
}

/**
 * Paso 1, «¿Qué clase?»: el día con sus flechas y sus clases (lee con `diaAction`). Las que ya empezaron no salen: cuentan
 * desde que se abrió la hoja (la acción del servidor vuelve a revisar al cancelar).
 */
function QueClase({
  dia,
  dias,
  hoy,
  ahora,
  permisos,
  alDia,
  alElegir,
}: {
  dia: string;
  dias: string[];
  hoy: string;
  ahora: Date;
  permisos: ReadonlySet<PermissionKey>;
  alDia: (d: string) => void;
  alElegir: (c: ClaseEquipo) => void;
}) {
  const [intento, setIntento] = useState(0);
  const clave = `${dia}#${intento}`;
  const leida = useLectura(clave, () => diaAction(dia));
  // «Intentar de nuevo» da vuelta mientras vuelve a pedir (el error se queda); al cambiar de día, los huesos.
  const [reintentoDe, setReintentoDe] = useState<string | null>(null);
  const reintentando = (!leida || leida.tipo === 'cargando') && reintentoDe === clave;
  const reintentar = () => {
    setReintentoDe(`${dia}#${intento + 1}`);
    setIntento(intento + 1);
  };
  let lista: ReactNode;
  if (reintentando || leida?.tipo === 'error') {
    lista = (
      <div className="flex flex-col items-center">
        <Tropiezo icono={<WifiOff />} titulo={NO_CARGARON} texto={REVISA_INTERNET} />
        <Button variant="secondary" className="mt-2" loading={reintentando} onClick={reintentar}>
          Intentar de nuevo
        </Button>
      </div>
    );
  } else if (!leida || leida.tipo === 'cargando') {
    // `.c1b-li[aria-busy]` (c1-b.css:128): 14 16 de relleno y 10 entre piezas; «Cargando las clases…» 13 secundaria (`.c-car`).
    lista = (
      <div aria-busy="true" className="flex flex-col gap-2.5 rounded-card bg-surface px-4 py-3.5 shadow-card">
        <p className="text-[0.8125rem] text-muted-ink">{CARGANDO_CLASES}</p>
        <Hueso alto={44} />
        <Hueso alto={44} />
        <Hueso alto={44} />
      </div>
    );
  } else {
    const clases = clasesParaCancelar(leida.datos, { todaLaClase: permisos.has('clases.cancelar') }, ahora);
    lista =
      clases.length === 0 ? (
        <Tropiezo icono={<CalendarX />} titulo={sinClasesTitulo(dia, hoy)} texto={OTRO_DIA} />
      ) : (
        <ul className={TARJETA}>
          {clases.map((c) => (
            <li key={c.id}>
              <button type="button" aria-label={vozDeClase(c, hoy)} onClick={() => alElegir(c)} className={RENGLON}>
                <Avatar name={c.coach.first} src={c.coach.photo} className={cn('size-10 text-[0.9375rem]', APRIETA)} />
                <span className={TEXTOS}>
                  <b className={TITULO}>{timeLabel(c.time)}</b>
                  <em className={DETALLE}>con {c.coach.short}</em>
                </span>
                <i className="shrink-0 text-[0.9375rem] text-muted-ink not-italic">
                  {tomadosDe(c)} de {c.lugares.length}
                </i>
                {FLECHA}
              </button>
            </li>
          ))}
        </ul>
      );
  }
  return (
    <CuerpoHojaD33 className={CUERPO} botones={null}>
      {/* `.c1b-dd` (c1-b.css:123-126): el día 16/500 al centro, flechas de 44 apagadas a .35 en la orilla. */}
      <DiaConFlechas dias={dias} valor={dia} hoy={hoy} alCambiar={alDia} className="text-base [&_button[aria-disabled=true]]:opacity-35! [&_button:disabled]:opacity-35!" />
      {lista}
    </CuerpoHojaD33>
  );
}

/** Paso 2, «¿A quién le cancelas?»: sus alumnas (con `reservas.alumnas`) y, aparte, toda la clase (con `clases.cancelar`). */
function AQuien({
  clase: c,
  hoy,
  permisos,
  alReserva,
  alToda,
  alRegresar,
}: {
  clase: ClaseEquipo;
  hoy: string;
  permisos: ReadonlySet<PermissionKey>;
  alReserva: (r: ReservaEquipo) => void;
  alToda: () => void;
  alRegresar: () => void;
}) {
  const conLugar = c.lugares.flatMap((l) => (l.reserva ? [l.reserva] : []));
  const alumnas = permisos.has('reservas.alumnas') ? conLugar : [];
  return (
    <>
      <CambiaEncabezado icono={null} centrado titulo={tituloQuien(conLugar.length)} bajoTitulo={bajoTituloQuien(c, hoy)} sinSalida />
      <CuerpoHojaD33
        className={CUERPO}
        botones={
          <BotonesHoja
            principal={
              <Button variant="outline" onClick={alRegresar}>
                Regresar
              </Button>
            }
          />
        }
      >
        {alumnas.length > 0 ? (
          <ul className={TARJETA}>
            {alumnas.map((r) => {
              const nombre = `${r.alumna.name} ${r.alumna.lastName}`.trim();
              return (
                <li key={r.id}>
                  <button type="button" aria-label={`Cancelar la reserva de ${nombre}`} onClick={() => alReserva(r)} className={RENGLON}>
                    <Avatar name={r.alumna.name} className={cn('size-10 text-[0.9375rem]', APRIETA)} />
                    <span className={TEXTOS}>
                      <b className={TITULO}>{nombre}</b>
                    </span>
                    {FLECHA}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {c.acceso.cancelar ? (
          // `.c1b-to`: su propia tarjeta; el ícono en el círculo de 40 de `.d-ci` (libre-d.css:20-21).
          <div className={TARJETA}>
            <button type="button" onClick={alToda} className={RENGLON}>
              <span
                aria-hidden
                className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-background inset-ring inset-ring-line [&>svg]:size-5 [&>svg]:stroke-[1.8]', APRIETA, 'motion-safe:group-active:bg-arena')}
              >
                <CalendarX />
              </span>
              <span className={TEXTOS}>
                <b className={TITULO}>{CANCELAR_TODA}</b>
              </span>
              {FLECHA}
            </button>
          </div>
        ) : null}
      </CuerpoHojaD33>
    </>
  );
}

/**
 * Paso 3 de una reserva: lo de la alumna se lee al llegar (si cancela a tiempo o tarde lo decide el servidor) y luego va la
 * pregunta de Clases con el boleto de la clase. Mientras se lee, el título de la pregunta, el boleto y dos huesos; si no se
 * pudo, el error con «Intentar de nuevo» y su «No, dejarla» (plan, «Decisiones al juntar», 8).
 */
function ReservaPorCancelar({ clase, reserva, hoy, volver, cerrar }: { clase: ClaseEquipo; reserva: ReservaEquipo; hoy: string; volver: () => void; cerrar: () => void }) {
  const [intento, setIntento] = useState(0);
  const leida = useLectura(`${reserva.id}#${intento}`, () => alumnaDeLaClaseAction({ classId: clase.id, bookingId: reserva.id }));
  const boleto = <BoletoDeCancelar clase={clase} hoy={hoy} />;
  if (leida?.tipo === 'lista') return <CancelarReserva clase={clase} reserva={reserva} alumna={leida.datos} volver={volver} cerrar={cerrar} boleto={boleto} />;
  return (
    <>
      <CambiaEncabezado icono={<CircleX />} titulo={`¿Cancelar la reserva de ${reserva.alumna.name}?`} sinSalida={false} />
      {leida?.tipo === 'error' ? (
        <NoSeLeyo mensaje={leida.mensaje} alReintentar={() => setIntento((n) => n + 1)} salir="No, dejarla" alSalir={volver} />
      ) : (
        <CuerpoHojaD33 boleto={boleto} botones={null}>
          <Forma alto={56} renglones={2} />
        </CuerpoHojaD33>
      )}
    </>
  );
}
