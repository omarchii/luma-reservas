'use client';

import { ArrowRightLeft, CircleX, FileText, Heart, MessageCircle, Phone } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { alumnaDeLaClaseAction } from '@/app/panel/clases/actions';
import { Forma } from '@/components/panel/forma';
import { FotoHoja, HojaD33 } from '@/components/panel/hoja-d33';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { dayMonth } from '@/lib/booking/time';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import { textoDeSalud } from '@/lib/panel/clases/clase';
import { ENTRADAS_ALUMNAS, type EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';
import type { EstadoLectura } from '@/lib/panel/lectura';
import { ligasDeTelefono } from '@/lib/panel/telefono';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { displayPhone } from '@/lib/phone';
import { cn } from '@/lib/utils';

/*
 * La alumna desde la clase (spec 6.2; hojaAlumna y detalle, p1-linea.js:79-90). Lee `alumnaDeLaClaseAction`, que ya
 * filtra por quien mira: el teléfono solo con «Ver alumnas» (la coach no lo ve), la salud solo con su permiso. Aquí se
 * pinta lo que llega y nada más: la salud no va a `console` ni a un error.
 */

export type CtxCancelar = { alumna: AlumnaDeLaClase; volver: () => void; cerrar: () => void };
export type Accion = 'cambiar' | 'ficha' | 'cancelar';

/**
 * Los círculos que salen, en el orden del dibujo. A una alumna marcada «Llegó» no se le cancela ni se le cambia.
 * «Cambiarla», solo a tiempo (`puede.cancelar === 'a_tiempo'`: la regla de horas del servidor, la misma de la ficha de
 * Alumnas; cambio aceptado 26). La usan esta hoja y la lista de computadora (B8).
 */
export function accionesDeAlumna(p: { datos: AlumnaDeLaClase; attendance: ReservaEquipo['attendance']; hayCancelar: boolean; puedeCambiar: boolean; entradas: EntradasDeAlumnas }): Accion[] {
  const llego = p.attendance === 'llego';
  const r: Accion[] = [];
  if (p.entradas.Cambiarla && p.puedeCambiar && !llego && p.datos.puede.cancelar === 'a_tiempo') r.push('cambiar');
  if (p.entradas.suFicha && p.datos.puede.ficha) r.push('ficha');
  if (p.hayCancelar && !llego && p.datos.puede.cancelar !== null) r.push('cancelar');
  return r;
}

/** Qué reserva se pidió al abrir (`ids`) y cuántas veces (`vez`: cada apertura e «Intentar de nuevo»). */
type Pedida = { open: boolean; ids: string | null; vez: number };

/** Se lee al abrir, no antes, y otra vez si cambia la reserva con la hoja abierta. Al cerrar no cambia. Sin cambios, la misma. */
export function seguirPedida(antes: Pedida, open: boolean, ids: string): Pedida {
  if (open) return antes.open && antes.ids === ids ? antes : { open, ids, vez: antes.vez + 1 };
  return antes.open ? { ...antes, open } : antes;
}

/** La clave de `useLectura`. Si lo pedido ya no es esta reserva, ninguna: no se enseña lo de otra alumna bajo este nombre. */
export const claveDePedida = (p: Pedida, ids: string) => (p.ids === ids ? `${ids}|${p.vez}` : null);

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clase: ClaseEquipo;
  /** Mientras la hoja baja sigue pintando la que recibe: quien la usa la conserva hasta abrir otra. */
  reserva: ReservaEquipo;
  permisos: ReadonlySet<PermissionKey>;
  /** El paso de cancelar su reserva (B8), dentro de esta misma hoja. Sin esto, no sale «Cancelar reserva». */
  cancelar?: (ctx: CtxCancelar) => ReactNode;
  /** Solo el muestrario (A9, cambio 20): unas entradas de prueba en lugar de `ENTRADAS_ALUMNAS`. */
  entradas?: EntradasDeAlumnas;
};

export function HojaAlumnaClase({ open, onOpenChange, clase, reserva, permisos, cancelar, entradas = ENTRADAS_ALUMNAS }: Props) {
  const [paso, setPaso] = useState<'ver' | Exclude<Accion, 'ficha'>>('ver');
  const [pedida, setPedida] = useState<Pedida>({ open: false, ids: null, vez: 0 });
  const ids = `${clase.id}|${reserva.id}`;
  // Vuelve a «ver» al abrir y al cambiar de reserva; no al cerrar: mientras la hoja baja se queda lo que había.
  const ahora = seguirPedida(pedida, open, ids);
  if (ahora !== pedida) {
    setPedida(ahora);
    if (ahora.vez !== pedida.vez) setPaso('ver');
  }
  const lectura = useLectura(claveDePedida(ahora, ids), () => alumnaDeLaClaseAction({ classId: clase.id, bookingId: reserva.id })) ?? { tipo: 'cargando' };
  const datos = lectura.tipo === 'lista' ? lectura.datos : null;
  const cerrar = () => onOpenChange(false);
  const volver = () => setPaso('ver');
  const { Cambiarla } = entradas;
  const otroPaso =
    datos && paso === 'cancelar' && cancelar ? (
      cancelar({ alumna: datos, volver, cerrar })
    ) : datos && paso === 'cambiar' && Cambiarla ? (
      <Cambiarla clase={clase} reserva={reserva} alumna={datos} volver={volver} cerrar={cerrar} />
    ) : null;
  const acciones = datos
    ? accionesDeAlumna({ datos, attendance: reserva.attendance, hayCancelar: !!cancelar, puedeCambiar: clase.acceso.reservar && permisos.has('reservas.alumnas'), entradas })
    : [];
  // Su lugar ya viene en la clase: sale desde que abre y el título no brinca al llegar lo demás. Con error, el error va solo.
  const lugar = datos?.reserva.reformer.number ?? clase.lugares.find((l) => l.reserva?.id === reserva.id)?.reformer.number;
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      sinSalida // sin «Cerrar» abajo: se sale con la ✕, como hoy (D-66 no la revisó: por decidir con el usuario)
      icono={<FotoHoja nombre={reserva.alumna.name} src={datos?.alumna.image} />}
      titulo={`${reserva.alumna.name} ${reserva.alumna.lastName}`.trim()}
      bajoTitulo={lugar !== undefined && lectura.tipo !== 'error' ? `Lugar ${lugar}` : undefined}
      // Se cierra con la ✕: sin «Cerrar» abajo (decisión del usuario, 2026-12-11).
      botones={null}
      // Un apellido de una sola palabra muy larga se parte en lugar de salirse del título.
      className="[&_h2]:wrap-anywhere"
    >
      {otroPaso ?? (
        <CuerpoAlumnaClase
          lectura={lectura}
          pila={reserva.alumna.name}
          acciones={acciones}
          entradas={entradas}
          alTocar={(a) => {
            if (a !== 'ficha') setPaso(a);
          }}
          alReintentar={() => setPedida((p) => ({ ...p, vez: p.vez + 1 }))}
        />
      )}
    </HojaD33>
  );
}

type CirculosProps = { acciones: Accion[]; alumnaId: string; entradas: EntradasDeAlumnas; alTocar: (a: Accion) => void };

/** Lo de adentro según la lectura (se prueba sin navegador). */
export function CuerpoAlumnaClase({ lectura, pila, alReintentar, ...circulos }: { lectura: EstadoLectura<AlumnaDeLaClase>; pila: string; alReintentar: () => void } & Omit<CirculosProps, 'alumnaId'>) {
  if (lectura.tipo === 'cargando') return <Forma renglones={2} alto={72} />;
  if (lectura.tipo === 'error') return <NoSeLeyo mensaje={lectura.mensaje} alReintentar={alReintentar} />;
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-[1.5rem] bg-surface px-[1.125rem] py-4 shadow-card">
        <DetalleAlumnaClase datos={lectura.datos} pila={pila} />
      </div>
      <Circulos alumnaId={lectura.datos.alumna.id} {...circulos} />
    </div>
  );
}

/** «Le quedan 6 de 8 clases»; el Ilimitado, su nombre. */
function textoDelPaquete({ name, classes, quedan }: AlumnaDeLaClase['paquete']): string {
  if (classes === null) return name;
  const q = quedan ?? 0;
  return `${q === 1 ? 'Le queda' : 'Le quedan'} ${q} de ${classes} ${classes === 1 ? 'clase' : 'clases'}`;
}

/**
 * Su paquete, su salud y su teléfono (b1-fi, p1-linea.css:143-157). En computadora va en la columna de la clase (B8), que
 * con `className` le pone la letra 14 solo en la lista (p1-linea.css:165); la hoja se queda en 15.
 */
export function DetalleAlumnaClase({ datos, pila, className }: { datos: AlumnaDeLaClase; pila: string; className?: string }) {
  const p = datos.paquete;
  const s = datos.salud;
  // Escrita como en la lista de la clase y en su ficha: «Rodilla derecha · Embarazo».
  const cuidar = textoDeSalud(s);
  // Puede venir solo el nombre o solo el teléfono (`saludDe`).
  const llamarA = s?.emergencia;
  return (
    <div className={cn('flex flex-col gap-3 text-[0.9375rem] leading-[1.4] wrap-anywhere', className)}>
      <div>
        <p className="flex items-baseline justify-between gap-2.5">
          <b className="min-w-0 font-medium">{textoDelPaquete(p)}</b>
          <span className="text-[0.8125rem] whitespace-nowrap text-muted-ink">
            {p.vencido ? 'Venció' : 'Vence'} el {dayMonth(p.expiresOn)}
          </span>
        </p>
        {p.classes ? (
          <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-[6px] bg-arena">
            <span className="block h-full rounded-[6px] bg-ink" style={{ width: `${Math.round(Math.min(1, Math.max(0, (p.quedan ?? 0) / p.classes)) * 100)}%` }} />
          </span>
        ) : null}
      </div>
      {cuidar ? (
        <p className="flex items-start gap-2">
          <Heart className="mt-0.5 size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} aria-hidden />
          <span className="min-w-0">
            <b className="font-medium">Algo que cuidar.</b> {cuidar}
          </span>
        </p>
      ) : null}
      {llamarA ? (
        <p className="text-[0.875rem] text-muted-ink">
          {`Si pasa algo: ${llamarA.nombre}${llamarA.nombre && llamarA.telefono ? ' · ' : ''}`}
          {llamarA.telefono ? <span className="whitespace-nowrap">{displayPhone(llamarA.telefono)}</span> : null}
        </p>
      ) : null}
      {datos.telefono ? <TelefonoConLigas telefono={datos.telefono} nombre={pila} /> : null}
    </div>
  );
}

// 40 a la vista con línea fina (p1-linea.css:157) y 44 para el dedo (el ::after crece 2 por lado).
const REDONDO =
  "relative grid size-10 place-items-center rounded-full bg-surface text-ink shadow-[inset_0_0_0_1px_var(--line)] outline-none after:absolute after:-inset-0.5 after:content-[''] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:duration-[160ms] motion-safe:ease-ui motion-safe:active:scale-[.94] lg:hover:text-em";

/**
 * El teléfono con llamar y WhatsApp, como una sola pieza (la usan también las tareas 11 y 12 del Inicio). Sin ligas
 * posibles, nada. Sin lugar (angosto o con la letra «Más grande»), primero se quita el ícono; luego el número baja de
 * renglón: no se corta.
 */
export function TelefonoConLigas({ telefono, nombre }: { telefono: string; nombre: string }) {
  const ligas = ligasDeTelefono(telefono);
  if (!ligas) return null;
  return (
    <div className="@container w-full border-t border-line pt-2.5">
      <p className="flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-2">
          <Phone className="hidden size-[1.125rem] shrink-0 text-muted-ink @min-[16rem]:block" strokeWidth={1.8} aria-hidden />
          <span className="min-w-0">{ligas.texto}</span>
        </span>
        <span className="inline-flex shrink-0 gap-2">
          <a href={ligas.llamar} aria-label={`Llamarle a ${nombre}`} className={REDONDO}>
            <Phone className="size-5" strokeWidth={1.8} aria-hidden />
          </a>
          {ligas.whatsapp ? (
            <a href={ligas.whatsapp} target="_blank" rel="noreferrer" aria-label={`Escribirle a ${nombre} por WhatsApp`} className={REDONDO}>
              <MessageCircle className="size-5" strokeWidth={1.8} aria-hidden />
            </a>
          ) : null}
        </span>
      </p>
    </div>
  );
}

const CIRCULO = {
  cambiar: { icono: <ArrowRightLeft />, texto: 'Cambiarla' },
  ficha: { icono: <FileText />, texto: 'Su ficha' },
  cancelar: { icono: <CircleX />, texto: 'Cancelar reserva' },
} as const;

/**
 * Lo que se hace con ella, en círculos (b1-cir, p1-linea.css:158-161; d-cir, libre-d.css:287-293). Al apretar se hunde el
 * círculo y se pinta de arena (libre-d.css:537-538); en computadora se pinta también al pasar el ratón. Con dos (a menos de 6
 * horas no sale «Cambiarla»), juntos al centro con la separación de tres: cada uno ocupa un tercio (`.k-ci.juntos`, dibujo de
 * lo apartado de Alumnas, parte 2, tarjeta 3, aprobado el 2026-12-12; lo mismo que la ficha con dos acciones).
 */
export function Circulos({ acciones, alumnaId, entradas, alTocar }: CirculosProps) {
  if (acciones.length === 0) return null;
  const columnas = acciones.length === 2 ? 'repeat(2, calc((100% - 0.5rem) / 3))' : `repeat(${acciones.length}, minmax(0, 1fr))`;
  return (
    <div className="grid justify-center gap-1" style={{ gridTemplateColumns: columnas }}>
      {acciones.map((a) => {
        const { icono, texto } = CIRCULO[a];
        const clases = cn('group flex min-h-[5.25rem] flex-col items-center gap-2 rounded-[1.25rem] py-0.5 text-center outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ink', a === 'cancelar' && 'text-irreversible');
        const dentro = (
          <>
            <span
              aria-hidden
              className="grid size-14 place-items-center rounded-full bg-surface shadow-card group-active:bg-arena motion-safe:transition-[scale,background-color] motion-safe:duration-[160ms] motion-safe:ease-ui motion-safe:group-active:scale-[.92] lg:bg-background lg:shadow-[inset_0_0_0_1px_var(--line)] lg:group-hover:bg-arena lg:group-active:bg-arena [&_svg]:size-5 [&_svg]:stroke-[1.8]"
            >
              {icono}
            </span>
            <b className="text-[0.8125rem] leading-[1.25] font-medium">{texto}</b>
          </>
        );
        return a === 'ficha' && entradas.suFicha ? (
          <Link key={a} href={entradas.suFicha(alumnaId)} className={clases}>
            {dentro}
          </Link>
        ) : (
          <button key={a} type="button" onClick={() => alTocar(a)} className={clases}>
            {dentro}
          </button>
        );
      })}
    </div>
  );
}
