'use client';

import { Info } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';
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

/**
 * El error toma el lugar del renglón de apoyo (`.campo-m.gn-c-err`, `c-mas.css:15-16`): el ícono y el texto juntos al centro de
 * la hoja, el texto a la izquierda, pegado al ícono (6 px), en 500 e interlínea 1.4. Las frases van seguidas y cada una sin
 * partirse: a 768 caben en un renglón; si no caben, la segunda baja entera. Una frase más larga que el renglón se parte en
 * vez de salirse. En tableta, `geometricPrecision`: Chromium en Linux redondea cada letra a px enteros y ícono, espacio y frases
 * medían 450 de los 448 de la ventana; sin redondear miden 427, como en el dibujo.
 */
function Fallo({ falla }: { falla: Falla }) {
  const lineas = falla.tipo === 'red' ? SIN_CLASES.sinInternet : falla.tipo === 'muchos' ? [PAGO.muchos.fuerte, PAGO.muchos.resto] : falla.mensaje.split(/(?<=\.) /);
  return (
    <span role="alert" className="flex max-w-full items-start justify-center gap-1.5 text-left text-sm leading-[1.4] font-medium text-em min-[600px]:max-lg:[text-rendering:geometricPrecision]">
      <Info aria-hidden className="mt-px size-4 shrink-0" strokeWidth={1.8} />
      <span>
        {lineas.map((l, i) => (
          <Fragment key={l}>
            {i > 0 ? ' ' : null}
            <i className="inline-block not-italic text-balance">{l}</i>
          </Fragment>
        ))}
      </span>
    </span>
  );
}

/**
 * Las medidas de su dibujo donde no son las de siempre de `ASheet` (`.gn-c-h` y `.gn-c-m` de c-mas.css): en celular, la ✕ a
 * 16 de arriba (`.gn-c-x{top:16px}`; la de siempre va a 20) y la cabeza encima de la franja de la manija, que si no le
 * tapaba sus 4 px de arriba (la raya, de 12 a 16, queda fuera de la cabeza). El relleno de la cabeza deja pasar el toque
 * (solo su renglón lo recibe): la franja sigue arrastrando la hoja en sus 20 px, salvo bajo la ✕; en tableta, 36 de aire arriba y la ✕ a 16 de
 * las orillas; en computadora, a 12 y de 36 (`.modal-x`, `.circ.s`).
 */
const HOJA =
  'max-[600px]:[&_[data-cerrar]]:-top-4 max-[600px]:[&_[data-cabeza]]:z-30 max-[600px]:[&_[data-cabeza]]:pointer-events-none max-[600px]:[&_[data-cabeza]>*]:pointer-events-auto min-[600px]:max-lg:pt-9 min-[600px]:max-lg:[&_[data-cerrar]]:-top-5 min-[600px]:max-lg:[&_[data-cerrar]]:-right-5 lg:pt-9 lg:pb-6 lg:[&_[data-cerrar]]:-top-6 lg:[&_[data-cerrar]]:-right-6 lg:[&_[data-cerrar]]:size-9';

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
    <ASheet open onClose={ocupado ? undefined : onClose} size="ofertaFin" className={HOJA}>
      <ASheetHeader
        center
        compact
        icon={arriba}
        title={<TituloE t={titulo} />}
        lead={falla ? <Fallo falla={falla} /> : apoyo}
        // Del título al renglón, 8 (6 de la cabeza y 2).
        leadClassName="mt-0.5"
        closeLabel={T.cerrar}
        // Su aire de arriba va siempre, con o sin la ✕: al esconderla mientras carga, nada brinca.
        className={cn(arriba ? 'pt-1' : 'pt-3', 'lg:pt-0')}
      />
      <div className="flex w-full flex-col items-center gap-2 lg:mt-1">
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
  /** El de `paquete_cambio` si solo cambió su precio: el botón lo enseña antes de cobrar. */
  const [nuevo, setNuevo] = useState<OpcionCompra | null>(null);
  const candado = useRef(false);
  /** Si el aviso quedó anotado como visto; si no, vuelve a salir al leer la página. */
  const visto = useRef<Promise<boolean> | null>(null);
  const conTope = useTopeDeAccion();
  const igual = v.igual && nuevo ? nuevo : v.igual;
  const ventaId = useVentaId({ typeId: igual?.typeId ?? '', classId: clase.id, reformerId: clase.reformerId ?? undefined });
  useRecargarAlVolver();
  useEffect(() => {
    visto.current = markNoClassesNoticeAction().then(
      (r) => r.ok,
      () => false,
    );
    // La pestaña dice lo que se ve, como la de siempre.
    document.title = 'Sin clases · LÜMA Pilates';
  }, []);
  const alHorario = () => {
    setAbierta(false);
    // replace, no push: «Atrás» no debe volver a enseñar el aviso.
    router.replace(horarioHref(dia, coach));
  };
  const suelta = () => {
    candado.current = false;
    setOcupado(false);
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
        // Al salón (`lugar_tomado`): sigue ocupado mientras llega, salvo que el aviso no se haya anotado y salga otra vez.
        replace: (href) => {
          router.replace(href);
          void visto.current?.then((ok) => {
            if (!ok) suelta();
          });
        },
        refresh: () => {
          if (!cambio) router.refresh();
        },
        poner: (c) => {
          if (c.ocupado !== undefined) setOcupado(c.ocupado);
          if ('falla' in c) setFalla(c.falla ?? null);
          if (c.hoja) setHoja(c.hoja);
          const n = c.precioNuevo;
          if (!n || !igual) return;
          cambio = true;
          if (n.classes === igual.classes && n.validityDays === igual.validityDays && n.sirveParaClase !== false) return setNuevo(n);
          // Ya no es otro igual: Elige tu paquete lo enseña con ese marcado, antes de cobrar (como en Paquetes). Sigue ocupado.
          candado.current = true;
          setOcupado(true);
          router.replace(`/comprar?clase=${clase.id}&paquete=${encodeURIComponent(n.typeId)}`);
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
