'use client';

import { Check, Mail, MessageCircle } from 'lucide-react';
import type { CSSProperties } from 'react';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { horarioHref } from '@/components/alumna/horario/params';
import { Infinito } from '@/components/alumna/paquetes/boleto';
import { useSalidaDelGesto } from '@/components/alumna/regresar-gesto';
import { AppColumns } from '@/components/alumna/shell';
import { PAGO, PAGO_LISTO, textosDeEstado } from '@/lib/alumna/compra-textos';
import { studioTime } from '@/lib/booking/time';
import type { EstadoCompra } from '@/lib/compra/estado';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import type { BoletoCargado, DatosResultado } from '@/lib/compra/resultado';
import { BoletoCompra } from './boleto-compra';
import { salirDeCompra } from './ir-a-compra';
import { QuitaMarca } from './marca-direccion';
import { CabezaPago } from './pago';
import { AccionClase, TarjetaClase } from './resultado-clase';

/*
 * El resultado de la compra pagada (O4; T4 del plan de las pantallas de la compra), con las medidas de `mas-3e-o.css`: «Pago
 * listo» y sus variantes, todo al centro en cualquier ancho (versión 1797668936-f6db). Lo que enseña lo dice el servidor
 * (`vista.estado`): aquí nada se da por pagado, entregado ni reservado. `pagada_con_reserva` es la «Reserva hecha» de la 4c
 * (`ReservaHecha`, con su `recibo`): la pinta la página.
 *
 * Celular y tableta: LÜMA y la ✕, y todo en una columna. Computadora: la columna de 480 al centro del área entre el menú y
 * el riel «Tu compra», donde va lo que pagó con su recibo. La ✕ y todo lo demás salen con carga completa (R2).
 */

export type ResultadoProps = {
  compra: CompraParaAlumna;
  /** El WhatsApp del estudio con el mensaje de «Un pago o mi paquete» (D5), o null si no hay. */
  escribirUrl: string | null;
  /** El boleto de su paquete, su clase en palabras y la fila de su oferta (`datosDelResultado`). */
  datos: DatosResultado;
};

const PINTA: ReadonlySet<EstadoCompra> = new Set(['pagada_sin_clase', 'pagada_clase_pendiente', 'pagada_perdio_lugar', 'pagada_sin_entregar']);

/** La ✕ la deja en el horario (DIBUJO-o, `golisto`). */
const SALIDA = '/';

/**
 * Su paquete ya cargado (`.go-car`): el talón carbón a la izquierda, con su orilla picada, y lo que le queda al centro. El
 * número sube de 0 en 700 ms sin JS (`.a-cuenta`); con «reducir movimiento» sale ya en su valor.
 */
function Cargado({ b }: { b: BoletoCargado }) {
  return (
    <section data-boleto-cargado className="flex min-h-[84px] items-stretch overflow-hidden rounded-[24px] bg-(--a-card) shadow-(--a-card-shadow)">
      <span className="flex w-[92px] shrink-0 flex-col items-center justify-center gap-0.5 bg-ink text-background [mask:radial-gradient(circle_at_100%_6px,transparent_4px,#000_4.5px)_0_0/100%_12px]">
        {b.numero === null ? (
          <Infinito />
        ) : (
          <b
            aria-hidden
            className="a-cuenta font-heading text-[40px] leading-none font-normal tabular-nums"
            style={{ '--a-h': b.numero, '--a-dc': '0s', animationDuration: '0.7s' } as CSSProperties}
          />
        )}
        <i aria-hidden className="text-[10px] font-medium tracking-[.14em] uppercase not-italic">
          {b.unidad}
        </i>
      </span>
      <span className="flex min-w-0 flex-1 flex-col items-center justify-center px-[18px] py-3 text-center">
        <b className="text-(length:--a-l-txt) leading-normal font-medium text-ink">
          {b.numero === null ? null : <span className="sr-only">{b.numero} </span>}
          {b.titulo}
        </b>
        <span className="text-sm leading-[1.45] text-(--a-txt2)">{b.sub}</span>
      </span>
    </section>
  );
}

export function Resultado({ compra, escribirUrl, datos }: ResultadoProps) {
  useSalidaDelGesto(() => salirDeCompra(SALIDA));
  const v = compra.vista;
  const e = v.estado;
  if (!PINTA.has(e)) return null;

  const clase = datos.clase;
  // Con oferta viva pero sin su fila no hay qué tomar: como si su clase ya no tuviera lugar, sin prometerle uno.
  const despues = v.claseDespues === 'tomar_mi_lugar' && !datos.ofertaId ? 'elegir_otra' : v.claseDespues;
  const t = textosDeEstado(e, { precioCents: compra.totalCents, clases: compra.paquete.classes, motivoRechazo: null, claseDespues: despues, hora: clase?.time ?? null, tarda: false })!;
  // Sin su paquete (lo anuló el estudio con la venta en pie) no hay qué nombrar: el otro título de esta pantalla (R24).
  const titulo = (datos.boleto ? t.titulo : null) ?? PAGO_LISTO.pasoTitulo;
  const sinEntregar = e === 'pagada_sin_entregar';
  const pendiente = e === 'pagada_clase_pendiente';
  // Si el estudio canceló o movió su clase, eso va en el lugar del renglón de apoyo (R26); sin entregar, el suyo.
  const lead = clase?.cambio && !sinEntregar ? PAGO_LISTO.cambio[clase.cambio] : t.lead;
  // Su clase, solo si todavía la puede tomar (spec 3b §4).
  const conClase = pendiente && despues !== 'elegir_otra' && clase;
  const guardadaHasta = despues === 'tomar_mi_lugar' && compra.ofertaHasta ? studioTime(new Date(compra.ofertaHasta)) : null;

  const boleto = <BoletoCompra nombre={compra.paquete.name} totalCents={compra.totalCents} vigenciaDias={compra.paquete.validityDays} enFila={false} baja={{ tipo: 'recibo' }} />;
  // Con WhatsApp, «Escribir al estudio»; lo demás lleva al horario, en el día de su clase si la pidió.
  const href = sinEntregar ? escribirUrl : clase ? horarioHref(clase.date, null) : '/';

  return (
    <AppColumns
      railLabel={PAGO.riel}
      railDesktopOnly
      rail={
        <section aria-label={PAGO.riel} className="flex flex-col gap-3">
          <p className={ET}>{PAGO.riel}</p>
          {boleto}
        </section>
      }
    >
      <div data-resultado-compra={e} className="flex flex-col max-lg:px-1">
        <QuitaMarca />
        <CabezaPago pagando={false} soloEquis regresarHref={SALIDA} cerrarHref={SALIDA} />
        <div data-resultado-columna className="mt-6 flex flex-col gap-[18px] min-[600px]:mt-16 min-[600px]:gap-5 lg:mx-auto lg:mt-12 lg:w-full lg:max-w-[480px] lg:gap-[22px]">
          <div className="flex flex-col items-center gap-3 text-center">
            <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-(--sage)">
              <Check className="size-6" strokeWidth={2} />
            </span>
            <div className="flex max-w-full flex-col">
              <p className={`${ET} mb-[18px]`}>{t.etiqueta}</p>
              <h1 className="font-heading text-(length:--a-l-h1) leading-[1.1] tracking-[-0.025em] text-ink [text-wrap:balance] lg:text-[40px]">
                {titulo.antes} <em className="not-italic">{titulo.enfasis}</em>
              </h1>
              {lead ? <p className="mt-6 text-[length:clamp(16px,16px_+_(100vw_-_400px)_*_2_/_30,18px)] leading-[1.625] text-(--a-txt2) [text-wrap:balance]">{lead}</p> : null}
            </div>
          </div>
          {!sinEntregar && datos.boleto ? <Cargado b={datos.boleto} /> : null}
          {conClase ? <TarjetaClase clase={conClase} guardadaHasta={guardadaHasta} /> : null}
          {/* El recibo: en celular y tableta aquí (sin entregar, dentro de lo que pagó); en computadora, en el riel. */}
          {sinEntregar ? (
            <div className="lg:hidden">{boleto}</div>
          ) : (
            <p className="flex items-start justify-center gap-2 text-center text-sm leading-[1.45] text-(--a-txt2) lg:hidden">
              <Mail aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
              <span className="[text-wrap:balance]">{t.recibo}</span>
            </p>
          )}
          <div data-pie-resultado className="flex flex-col items-center gap-1 min-[600px]:mt-1 lg:mt-0">
            {pendiente ? (
              <AccionClase despues={despues} clase={clase} ofertaId={datos.ofertaId} />
            ) : href ? (
              <a href={href} className={aButton({ block: true })} data-boton-resultado>
                {sinEntregar ? <MessageCircle aria-hidden strokeWidth={1.8} className="size-[18px]!" /> : null}
                {t.boton}
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </AppColumns>
  );
}
