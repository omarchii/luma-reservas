'use client';

import { Info } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { empezarCompraAccion } from '@/app/alumna/_acciones/compra';
import { markNoClassesNoticeAction } from '@/app/alumna/_acciones/horario';
import { AButton, aButton } from '@/components/alumna/button';
import { TituloE } from '@/components/alumna/espera/piezas';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { Aro, Palomitas } from '@/components/alumna/reservar/sin-clases';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { PAGO, SIN_CLASES } from '@/lib/alumna/compra-textos';
import type { VistaSinClases } from '@/lib/alumna/sin-clases';
import type { OpcionCompra } from '@/lib/compra/opciones';
import { useDesktop } from '@/lib/use-desktop';
import { cn } from '@/lib/utils';
import { CONTORNO_CARBON } from './contorno';
import type { ClaseElige, Falla } from './elige-paquete';
import { continuarCompra } from './elige-reglas';
import { EscribirEstudio, escribirPor } from './escribir-estudio';
import { HojaClaseNoEsta } from './hoja-clase-no-esta';
import { irACompra } from './ir-a-compra';
import { useTopeDeAccion } from './tope-accion';
import { useRecargarAlVolver } from './use-recargar-al-volver';
import { useVentaId } from './use-venta-id';

/*
 * «Uy, se acabaron tus clases.» y «Tu paquete venció.» con «Cobrar en línea» encendido (N3 de la compra, T8; `gncfin` de la
 * pieza c, `fuente\n-piezas\c-mas.{js,css}`): hoja en celular, ventana de 520 en tableta y de 440 en computadora. Con el
 * cobro apagado sale la de siempre (`SinClasesAviso`).
 */

/** El error toma el lugar del renglón de apoyo (`.gn-c-err`): al centro, cada frase entera en su renglón. */
function Fallo({ falla }: { falla: Falla }) {
  const lineas = falla.tipo === 'red' ? SIN_CLASES.sinInternet : falla.tipo === 'muchos' ? [PAGO.muchos.fuerte, PAGO.muchos.resto] : falla.mensaje.split(/(?<=\.) /);
  return (
    <span role="alert" className="inline-flex max-w-full items-start justify-center gap-1.5 text-sm leading-[1.45] text-em">
      <Info aria-hidden className="mt-px size-4 shrink-0" strokeWidth={1.8} />
      <span>
        {lineas.map((l) => (
          <span key={l} className="block text-balance">
            {l}{' '}
          </span>
        ))}
      </span>
    </span>
  );
}

type HojaProps = {
  v: VistaSinClases;
  /** Computadora: las palomitas en lugar del aro y «¿Vamos por otra ronda?». */
  desktop: boolean;
  paquetesHref: string;
  ocupado: boolean;
  falla: Falla | null;
  /** «Escribir al estudio» tras muchos intentos (`escribirDePago`). */
  escribirUrl: string | null;
  onIgual: () => void;
  onClose: () => void;
};

/** Lo que se ve. */
export function SinClasesHoja({ v, desktop, paquetesHref, ocupado, falla, escribirUrl, onIgual, onClose }: HojaProps) {
  const escribir = escribirPor(falla, escribirUrl);
  const T = SIN_CLASES;
  const titulo = v.vencioEl ? T.titulo.vencio : desktop ? T.titulo.terminoPc : T.titulo.terminoCel;
  const apoyo = v.vencioEl ? T.vencio(v.clases, v.vencioEl) : desktop ? null : T.termino(v.clases);
  const arriba = v.vencioEl ? null : desktop && v.palomitas ? <Palomitas {...v.palomitas} className="flex" /> : <Aro />;
  return (
    // Mientras carga Pago la ✕ se esconde: la compra ya está naciendo.
    <ASheet open onClose={ocupado ? undefined : onClose} size="ofertaFin" className="lg:pt-9 lg:pb-6">
      <ASheetHeader center compact icon={arriba} title={<TituloE t={titulo} />} lead={falla ? <Fallo falla={falla} /> : apoyo} closeLabel={T.cerrar} />
      <div className="flex w-full flex-col items-center gap-2">
        {escribir ? (
          <EscribirEstudio href={escribir} />
        ) : v.igual ? (
          <AButton block loading={ocupado} onClick={onIgual}>
            {T.otroIgual(v.igual.priceCents)}
          </AButton>
        ) : null}
        {ocupado ? (
          <AButton block variant="outline" disabled>
            {T.verPaquetes}
          </AButton>
        ) : (
          // Con carga completa: `<a>`.
          <a href={paquetesHref} className={v.igual ? cn(aButton({ variant: 'outline', block: true }), CONTORNO_CARBON) : aButton({ block: true })}>
            {T.verPaquetes}
          </a>
        )}
      </div>
    </ASheet>
  );
}

/** Sale una vez cada vez que se le acaban, al tocar una clase. `clase`: la que tocó, con el reformer que Elegir lugar abre elegido. */
export function SinClasesCompra({ v, clase, dia, escribirUrl }: { v: VistaSinClases; clase: Pick<ClaseElige, 'id' | 'startsAt' | 'reformerId'>; dia: string; escribirUrl: string | null }) {
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const desktop = useDesktop();
  const [abierta, setAbierta] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [falla, setFalla] = useState<Falla | null>(null);
  const [hoja, setHoja] = useState<'clase_llena' | 'clase_cerrada' | null>(null);
  /** El precio nuevo de `paquete_cambio`: el botón lo enseña antes de cobrar. */
  const [nuevo, setNuevo] = useState<OpcionCompra | null>(null);
  const candado = useRef(false);
  const conTope = useTopeDeAccion();
  const igual = v.igual && nuevo ? nuevo : v.igual;
  const ventaId = useVentaId({ typeId: igual?.typeId ?? '', classId: clase.id, reformerId: clase.reformerId ?? undefined });
  useRecargarAlVolver();
  useEffect(() => {
    void markNoClassesNoticeAction().catch(() => undefined);
    // La pestaña dice lo que se ve, como la de siempre.
    document.title = 'Sin clases · LÜMA Pilates';
  }, []);
  const alHorario = () => {
    setAbierta(false);
    // replace, no push: «Atrás» no debe volver a enseñar el aviso.
    router.replace(horarioHref(dia, coach));
  };
  const comprar = () => {
    // Con el precio nuevo a la vista no se relee la página: el aviso ya se anotó como visto y se iría.
    let cambio = false;
    return continuarCompra(
      { o: igual, ventaId, clase, candado },
      {
        pedir: empezarCompraAccion,
        conTope,
        irACompra,
        replace: (href) => router.replace(href),
        refresh: () => {
          if (!cambio) router.refresh();
        },
        poner: (c) => {
          if (c.ocupado !== undefined) setOcupado(c.ocupado);
          if ('falla' in c) setFalla(c.falla ?? null);
          if (c.hoja) setHoja(c.hoja);
          if (c.precioNuevo) {
            cambio = true;
            setNuevo(c.precioNuevo);
          }
        },
      },
    );
  };
  if (!abierta) return null;
  if (hoja) {
    const paquete = igual ? `/comprar?paquete=${encodeURIComponent(igual.typeId)}` : '/comprar';
    return <HojaClaseNoEsta motivo={hoja} onClose={alHorario} onSoloPaquete={() => router.replace(paquete)} dia={dia} />;
  }
  return <SinClasesHoja v={{ ...v, igual }} desktop={desktop === true} paquetesHref={`/comprar?clase=${clase.id}`} ocupado={ocupado} falla={falla} escribirUrl={escribirUrl} onIgual={() => void comprar()} onClose={alHorario} />;
}
