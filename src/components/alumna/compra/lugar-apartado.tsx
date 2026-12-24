'use client';

import { Clock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { empezarCompraAccion } from '@/app/alumna/_acciones/compra';
import { AButton } from '@/components/alumna/button';
import { TituloE } from '@/components/alumna/espera/piezas';
import { ET } from '@/components/alumna/et';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { ANotice } from '@/components/alumna/notice';
import { RailCabeza } from '@/components/alumna/reservar/lugar-panel';
import { Datos } from '@/components/alumna/reservar/lugar-sheet';
import { Salon, SalonAviso } from '@/components/alumna/reservar/salon';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import type { Clase } from '@/lib/alumna/clase';
import { LUGAR_APARTADO, type ConFuerte } from '@/lib/alumna/compra-textos';
import { studioInstant, timeLabel } from '@/lib/booking/time';
import type { MiLugarEnPago } from '@/lib/compra/lugar';
import { useDesktop } from '@/lib/use-desktop';
import type { Falla } from './elige-paquete';
import { EscribirEstudio, escribirPor } from './escribir-estudio';
import { FallaBoton } from './falla-boton';
import { irACompra, queHacer, sinRedEsNull } from './ir-a-compra';
import { RelojApartado } from './reloj-apartado';
import { useTopeDeAccion } from './tope-accion';
import { useApartadoAcabo } from './use-apartado';
import { useRecargarAlVolver } from './use-recargar-al-volver';
import { useVentaId } from './use-venta-id';

/*
 * Elegir lugar de la clase donde tiene su lugar apartado mientras paga (N5 de la compra, T8; `gnaapa` de la pieza a,
 * `fuente\n-piezas\a-mas.{js,css}`): su reformer «Tuyo», el reloj y el botón que la regresa a su compra. Marcar otro no
 * cambia nada hasta tocar «Seguir con el lugar N», que vuelve a pedir la compra con el mismo paquete y la misma clase: el
 * servidor pasa el lugar.
 */

/** Lo que cambia al tocar, para la hoja y para la columna. */
export function useLugarApartado(clase: Clase, mio: MiLugarEnPago) {
  const router = useRouter();
  const [marcado, setMarcado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [falla, setFalla] = useState<Falla | null>(null);
  const [tomado, setTomado] = useState(false);
  const candado = useRef(false);
  const conTope = useTopeDeAccion();
  useRecargarAlVolver();
  // El marcado, si sigue libre (la clase se pudo releer); si no, el suyo.
  const otroSeat = marcado !== mio.reformerId ? clase.seats.find((s) => s.id === marcado && s.free) : undefined;
  const chosen = otroSeat?.id ?? mio.reformerId;
  const otro = otroSeat?.number ?? null;
  const ventaId = useVentaId({ typeId: mio.typeId, classId: clase.id, reformerId: chosen });

  const choose = (id: string) => {
    if (candado.current) return;
    setMarcado(id);
    setFalla(null);
    setTomado(false);
  };
  const seguir = async () => {
    if (candado.current) return;
    candado.current = true;
    setFalla(null);
    setTomado(false);
    setOcupado(true);
    if (otro === null) return irACompra(mio.saleId);
    const vio = { priceCents: mio.priceCents, classes: mio.classes, validityDays: mio.validityDays, startsAt: studioInstant(clase.date, clase.time).toISOString() };
    const r = await conTope(sinRedEsNull(empezarCompraAccion({ ventaId: ventaId(), typeId: mio.typeId, vio, classId: clase.id, reformerId: chosen })));
    // No contestó y la página entera ya viene: sigue ocupado.
    if (r === 'recarga') return;
    const q = queHacer(r);
    // A Pago con carga completa (R2): mientras carga, sigue ocupado.
    if ('ir' in q) return irACompra(q.ir);
    // Cambió el precio (menores del plan): Elige tu paquete lo enseña con ese paquete marcado, antes de cobrar.
    if ('precioNuevo' in q) return router.push(`/comprar?clase=${clase.id}&lugar=${chosen}&paquete=${encodeURIComponent(q.precioNuevo.typeId)}`);
    candado.current = false;
    setOcupado(false);
    if ('error' in q) return setFalla(q.error === 'generico' ? { tipo: 'otro', mensaje: q.mensaje } : q.error === 'red' ? { tipo: 'red' } : { tipo: 'muchos' });
    if ('salon' in q) setTomado(true);
    // Su paquete ya no se vende (R36): se dice bajo el botón. Su compra de antes sigue, con el lugar que ya tenía.
    if (r?.ok && !r.data.ok && r.data.motivo === 'no_se_vende') setFalla({ tipo: 'otro', mensaje: LUGAR_APARTADO.noSeVende });
    // La página se relee. Si la clase se llenó o cerró, lo dice ella.
    setMarcado(null);
    router.refresh();
  };
  return { seats: clase.seats, mio, chosen, otro, choose, ocupado, falla, tomado, seguir: () => void seguir() };
}

type Estado = ReturnType<typeof useLugarApartado>;

const Fuerte = ({ t }: { t: ConFuerte }) => (
  <p className="text-sm leading-[1.45] text-(--a-txt2)">
    {t.antes}
    <b className="font-medium text-ink">{t.fuerte}</b>
  </p>
);

/** El salón, la nota (solo en la columna, como hoy) y el botón. Con un error, el error va solo. */
export function LugarApartadoCuerpo({ clase, l, escribirUrl, columna = false }: { clase: Clase; l: Estado; /** «Escribir al estudio» tras muchos intentos (`escribirDePago`). */ escribirUrl: string | null; columna?: boolean }) {
  const fallaId = useId();
  const escribir = escribirPor(l.falla, escribirUrl);
  const aviso = l.tomado ? <SalonAviso lineas={['Alguien tomó ese lugar. Elige otro.']} /> : <Fuerte t={l.otro === null ? LUGAR_APARTADO.apartaste(l.mio.reformer) : LUGAR_APARTADO.cambias(l.otro)} />;
  return (
    <>
      <Salon seats={l.seats} chosen={l.chosen} onChoose={l.choose} disabled={l.ocupado} mine={l.mio.reformerId} mioTexto={LUGAR_APARTADO.tuyo} aviso={aviso} />
      {columna && !l.falla && !l.tomado ? (
        <ANotice icon={Clock}>
          {clase.notaLineas.map((x) => (
            <span key={x} className="block">
              {x}{' '}
            </span>
          ))}
        </ANotice>
      ) : null}
      <div className="flex flex-col items-center gap-2 pt-3 lg:pt-0">
        {escribir ? (
          <EscribirEstudio href={escribir} aria-describedby={fallaId} />
        ) : (
          <AButton block loading={l.ocupado} onClick={l.seguir} failed={!!l.falla} aria-describedby={l.falla ? fallaId : undefined}>
            {l.otro === null ? LUGAR_APARTADO.seguir : LUGAR_APARTADO.seguirConLugar(l.otro)}
          </AButton>
        )}
        {l.falla ? <FallaBoton falla={l.falla} id={fallaId} /> : null}
      </div>
    </>
  );
}

type LugarApartadoProps = { clase: Clase; mio: MiLugarEnPago; ahora: string; escribirUrl: string | null };

/** Celular y tableta: la hoja «Tu lugar está apartado.», con el reloj como único renglón de apoyo. */
export function LugarApartadoSheet({ clase, mio, ahora, escribirUrl }: LugarApartadoProps) {
  const desktop = useDesktop();
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const l = useLugarApartado(clase, mio);
  return (
    <ASheet open={desktop === false} onClose={() => router.push(horarioHref(clase.date, coach))}>
      <ASheetHeader
        key="apartado"
        compact
        step={<p className={ET}>{`${clase.day.short} · ${timeLabel(clase.time)}`}</p>}
        title={<TituloE t={LUGAR_APARTADO.titulo} />}
        lead={<RelojApartado hasta={mio.hasta} ahora={ahora} />}
      />
      <div className="flex flex-wrap gap-3">
        <Datos clase={clase} />
      </div>
      <LugarApartadoCuerpo clase={clase} l={l} escribirUrl={escribirUrl} />
    </ASheet>
  );
}

/** Computadora: la columna «Tu reserva», con el reloj pegado a su título (`.gn-a-tit`, 6 px). */
export function LugarApartadoRail({ clase, mio, ahora, escribirUrl }: LugarApartadoProps) {
  const l = useLugarApartado(clase, mio);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  return (
    <div className="flex flex-col gap-6">
      <RailCabeza clase={clase} />
      <div className="flex flex-col gap-1.5">
        <h2 ref={titulo} tabIndex={-1} className="font-heading text-(length:--a-l-h3) leading-6 tracking-normal outline-none">
          <TituloE t={LUGAR_APARTADO.tituloPc} />
        </h2>
        <RelojApartado hasta={mio.hasta} ahora={ahora} />
      </div>
      <LugarApartadoCuerpo clase={clase} l={l} escribirUrl={escribirUrl} columna />
    </div>
  );
}

/**
 * La ventana de computadora como su dibujo (`.ur-win.ur-fin` con `.circ.s.ur-x`, `n-a-apa-1280-acabo`): la ✕ de 36 en la
 * esquina, a 14 de arriba y de la derecha. La ventana lleva 32 arriba y 36 a los lados (`ofertaFin`) y la ✕ va en el renglón
 * de la cabeza: sube 18 y sale 22. Ese renglón ya no deja aire para la ✕ (`ACABO_CABEZA`): el reloj queda a 36 de arriba
 * (32 y los 4 del ícono). En celular y tableta, la de siempre.
 */
export const ACABO_VENTANA = 'lg:[&_[data-cerrar]]:-top-[18px] lg:[&_[data-cerrar]]:-right-[22px] lg:[&_[data-cerrar]]:size-9';
export const ACABO_CABEZA = 'lg:pt-0';

/**
 * Lo que va encima en la página de la clase: si el tiempo de su lugar se acaba con ella abierta (lo dice el servidor), la
 * hoja «Se acabó el *tiempo.*» de la lista de espera toma su lugar, con ✕ y «Seguir con mi compra» (perder el lugar no
 * cierra la compra). Va en todas las ramas de la página, para que siga puesta cuando la página se relee ya sin su lugar.
 */
export function ApartadoEnClase({ pagando, ahora, date, children }: { pagando: MiLugarEnPago | null; ahora: string; date: string; children: ReactNode }) {
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const [acabo, setAcabo] = useState<string | null>(null);
  const [yendo, setYendo] = useState(false);
  useApartadoAcabo(pagando, ahora, setAcabo);
  useRecargarAlVolver(acabo !== null);
  if (!acabo) return <>{children}</>;
  const t = LUGAR_APARTADO.hojaAcabo;
  return (
    <ASheet open onClose={() => router.push(horarioHref(date, coach))} size="ofertaFin" className={ACABO_VENTANA}>
      <ASheetHeader
        compact
        center
        className={ACABO_CABEZA}
        icon={
          <span aria-hidden className="mt-1 grid size-14 shrink-0 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(44_44_44/0.3)]">
            <Clock className="size-6" strokeWidth={1.6} />
          </span>
        }
        title={<TituloE t={t.titulo} />}
        lead={t.apoyo}
      />
      <div className="flex w-full flex-col gap-2">
        <AButton
          block
          loading={yendo}
          onClick={() => {
            setYendo(true);
            irACompra(acabo);
          }}
        >
          {LUGAR_APARTADO.seguir}
        </AButton>
      </div>
    </ASheet>
  );
}
