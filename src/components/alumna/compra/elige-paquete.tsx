'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { empezarCompraAccion } from '@/app/alumna/_acciones/compra';
import type { CoachView, DayParts } from '@/lib/alumna/horario';
import type { Plan } from '@/lib/alumna/precios';
import type { BookingRules } from '@/lib/booking/rules';
import type { OpcionCompra } from '@/lib/compra/opciones';
import { EligeCelular } from './elige-paquete-celular';
import { EligeCompu, TuClaseRail } from './elige-paquete-compu';
import { HojaClaseNoEsta } from './hoja-clase-no-esta';
import { conCambios, continuarCompra, selPcVivo, type CambioContinuar } from './elige-reglas';
import { irACompra } from './ir-a-compra';
import { useTopeDeAccion } from './tope-accion';
import { useVentaId } from './use-venta-id';

/*
 * Elige tu paquete (N2, T2; pieza b del dibujo de la compra, versión 1797668936-f6db, `fuente\n-piezas\b-mas.{js,css}`).
 * La página (`/comprar`) lee todo en el servidor; aquí vive lo que cambia al tocar: el paquete marcado (uno en celular y
 * tableta, que abre sin marcar, y otro en computadora, que abre con el recomendado, como Paquetes), «Continuar» y lo que
 * contesta el servidor (`queHacer`). Nada da algo por pagado: «Continuar» solo empieza la compra y la lleva a Pago con
 * carga completa (R2).
 */

/** La clase de la que viene, ya escrita en el servidor (los días y horas de `horario.ts` y `timeLabel`). */
export type ClaseElige = {
  id: string;
  /** El inicio (ISO) que vio: va en el pedido (`vio.startsAt`, spec 3b §5.7). */
  startsAt: string;
  /** «Hoy, lunes 30 · 10:00 AM». */
  cuando: string;
  /** «Con Mary Tere · Reformer 3»; null sin reformer que enseñar. */
  coachCel: string | null;
  /** «Con Mary Tere · 50 minutos». */
  coachPc: string;
  /** «Reformer 3»; null sin reformer. */
  reformerTxt: string | null;
  /** El reformer que se pide (el que eligió, el de su lugar apartado o el que Elegir lugar abre elegido). */
  reformerId: string | null;
  day: DayParts;
  time: string;
  coach: CoachView;
  /** Volvió de Pago con su lugar apartado en esta clase: hasta cuándo (ISO). */
  pagandoHasta: string | null;
};

export type DatosElige = {
  /** Las tarjetas (`loadPlans`), solo las que se venden en línea y en el orden de `opciones`. */
  plans: Plan[];
  opciones: OpcionCompra[];
  clase: ClaseElige | null;
  /** Quien nunca ha venido: la liga de WhatsApp del estudio (D5, `loadEscribenos`); null si no va el renglón. */
  whatsappMuestra: string | null;
  /** «Escribir al estudio» tras muchos intentos (`escribirDePago`); null sin WhatsApp. */
  escribirUrl: string | null;
  /** A dónde regresa la ✕ si no hay pantalla anterior (D-32). */
  madre: { href: string; nombre: string };
  /** La hora del servidor (ISO), para el reloj del lugar apartado. */
  ahora: string;
  reglas: Pick<BookingRules, 'llegaMinutosAntes' | 'cancelarHoras'>;
};

export type Falla = { tipo: 'red' } | { tipo: 'muchos' } | { tipo: 'otro'; mensaje: string };

export type EstadoElige = {
  selCel: string | null;
  selPc: string | null;
  /** Tocó «Continuar» y espera al servidor. */
  ocupado: boolean;
  falla: Falla | null;
  hoja: 'clase_llena' | 'clase_cerrada' | null;
};

export type AccionesElige = {
  elegirCel: (typeId: string) => void;
  elegirPc: (typeId: string) => void;
  continuar: (desde: 'cel' | 'pc') => void;
  cerrarHoja: () => void;
  soloPaquete: () => void;
};

/** La opción de un paquete. */
export const opcionDe = (d: Pick<DatosElige, 'opciones'>, typeId: string | null) => (typeId ? (d.opciones.find((o) => o.typeId === typeId) ?? null) : null);
/** No le deja tomar su clase (`sirveParaClase` en false). Sin clase, ninguno. */
export const noAlcanzaEn = (d: Pick<DatosElige, 'opciones' | 'clase'>) => (typeId: string) => !!d.clase && opcionDe(d, typeId)?.sirveParaClase === false;

type Contexto = { datos: DatosElige; estado: EstadoElige; acciones: AccionesElige };
const Elige = createContext<Contexto | null>(null);
function useElige(): Contexto {
  const c = useContext(Elige);
  if (!c) throw new Error('Esta pieza va dentro de <EligeProveedor>');
  return c;
}

/** El centro: celular y tableta, computadora y la hoja de la clase llena o cerrada. */
export function EligeCuerpo() {
  const { datos, estado, acciones } = useElige();
  return (
    <>
      <EligeCelular datos={datos} estado={estado} acciones={acciones} />
      <EligeCompu datos={datos} estado={estado} acciones={acciones} />
      <HojaClaseNoEsta motivo={estado.hoja} onClose={acciones.cerrarHoja} onSoloPaquete={acciones.soloPaquete} dia={datos.clase?.day.date ?? null} />
    </>
  );
}

/** La columna derecha de computadora: «Tu clase» y «Bueno saber». */
export function EligeRail() {
  const { datos, estado } = useElige();
  return <TuClaseRail datos={datos} estado={estado} />;
}

/** El precio nuevo que trajo `paquete_cambio`, mientras la página no se ha vuelto a leer (respuesta 6: sin hoja). */
type Cambios = { base: OpcionCompra[]; nuevos: Record<string, OpcionCompra> };

/**
 * Lo que cambia al tocar, para el centro (`EligeCuerpo`) y la columna (`EligeRail`): la página la pone alrededor del
 * armazón (`AppColumns`), que se pinta en el servidor.
 */
export function EligeProveedor({ datos, inicial, children }: { datos: DatosElige; inicial: { cel: string | null; pc: string | null }; children: ReactNode }) {
  const router = useRouter();
  const [selCel, setSelCel] = useState(inicial.cel);
  const [selPcPuesto, setSelPc] = useState(inicial.pc);
  const [ocupado, setOcupado] = useState(false);
  const [falla, setFalla] = useState<Falla | null>(null);
  const [hoja, setHoja] = useState<EstadoElige['hoja']>(null);
  const [ultimo, setUltimo] = useState<string | null>(null);
  const [cambios, setCambios] = useState<Cambios | null>(null);
  const candado = useRef(false);
  const conTope = useTopeDeAccion();
  // Con la página ya leída otra vez (`router.refresh`), mandan sus opciones.
  const vivos = cambios && cambios.base === datos.opciones ? cambios.nuevos : {};
  const d = conCambios(datos, vivos);
  const clase = d.clase;
  // Tras recargar (`no_se_vende`) el marcado de computadora puede ya no venderse: el recomendado, para que «Continuar» sirva.
  const selPc = selPcVivo(d, selPcPuesto);
  const venta = { cel: useVentaId({ typeId: selCel ?? '', classId: clase?.id, reformerId: clase?.reformerId ?? undefined }), pc: useVentaId({ typeId: selPc ?? '', classId: clase?.id, reformerId: clase?.reformerId ?? undefined }) };

  // Si con «Atrás» el navegador devuelve esta página tal cual (bfcache), vendría ocupada: mejor cargarla de nuevo
  // (como `sin-sesion.ts`).
  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', alVolver);
    return () => window.removeEventListener('pageshow', alVolver);
  }, []);

  const elegir = (set: (v: string) => void) => (typeId: string) => {
    if (ocupado) return;
    set(typeId);
    setFalla(null);
  };

  const poner = (c: CambioContinuar) => {
    if ('falla' in c) setFalla(c.falla ?? null);
    if (c.ocupado !== undefined) setOcupado(c.ocupado);
    if (c.ultimo !== undefined) setUltimo(c.ultimo);
    if (c.hoja !== undefined) setHoja(c.hoja);
    const nuevo = c.precioNuevo;
    if (nuevo) setCambios({ base: datos.opciones, nuevos: { ...vivos, [nuevo.typeId]: nuevo } });
  };
  const continuar = (desde: 'cel' | 'pc') =>
    continuarCompra(
      { o: opcionDe(d, desde === 'cel' ? selCel : selPc), ventaId: venta[desde], clase, candado },
      { pedir: empezarCompraAccion, conTope, irACompra, replace: (href) => router.replace(href), refresh: () => router.refresh(), poner },
    );

  const acciones: AccionesElige = {
    elegirCel: elegir(setSelCel),
    elegirPc: elegir(setSelPc),
    continuar: (desde) => void continuar(desde),
    cerrarHoja: () => setHoja(null),
    // La misma página sin la clase, con el paquete marcado (`?paquete=`): no es `/compra/*`, va con el router.
    soloPaquete: () => {
      setHoja(null);
      router.replace(ultimo ? `/comprar?paquete=${encodeURIComponent(ultimo)}` : '/comprar');
    },
  };
  return <Elige.Provider value={{ datos: d, estado: { selCel, selPc, ocupado, falla, hoja }, acciones }}>{children}</Elige.Provider>;
}
