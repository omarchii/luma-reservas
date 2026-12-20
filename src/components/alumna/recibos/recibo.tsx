import { Download, Info, Undo2 } from 'lucide-react';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { RECIBO } from '@/lib/alumna/compra-textos';
import type { ReciboParaAlumna } from '@/lib/compra/recibos';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';
import { cn } from '@/lib/utils';
import { conCentavos, fechaYHora } from './formato';

/*
 * P3 · El recibo (T5). Valores de `mas-3e-p.css` (`.gp-rc` y lo suyo). Se pinta con lo que guardó el recibo ese día
 * (`snapshot`, la hora de emisión y la vigencia de la copia del paquete), nunca con datos de hoy. «Descargar» es una liga
 * normal al PDF, sin estado propio de carga ni de error (respuesta 1 del usuario: ese estado está apartado sin dibujo).
 */

/** `.fu`: lo que se lee primero. */
const FU = 'text-(length:--a-l-txt) leading-normal font-medium';
/** `.ch.p`: 14 en gris. */
const CH = 'text-sm leading-[1.45] text-(--a-txt2)';

/** «Tarjeta terminada en 4242», si el recibo guardó sus últimos 4. Otras formas no tienen texto en el dibujo: no se escriben. */
function comoPago(s: ReciboSnapshot): string | null {
  const tarjeta = s.pagos.find((p) => p.ultimos4);
  return tarjeta?.ultimos4 ? RECIBO.tarjeta(tarjeta.ultimos4) : null;
}

/** `.gp-dl`: renglones con su línea arriba, 9 arriba y abajo; la etiqueta en gris a la izquierda y el dato a la derecha. */
function Renglones({ filas }: { filas: [string, string | null][] }) {
  return (
    <dl className="m-0 flex flex-col">
      {filas
        .filter((f): f is [string, string] => f[1] !== null)
        .map(([dt, dd]) => (
          <div key={dt} className="flex items-baseline justify-between gap-4 border-t border-(--a-hair) py-[9px]">
            <dt className={cn(CH, 'shrink-0')}>{dt}</dt>
            <dd className={cn(FU, 'm-0 min-w-0 text-right')}>{dd}</dd>
          </div>
        ))}
    </dl>
  );
}

/**
 * El cuerpo del recibo. `factura`: la liga al WhatsApp del estudio con el folio (D5); sin WhatsApp en Datos del estudio,
 * null y no sale «Pedir factura».
 */
export function ReciboVista({ r, factura }: { r: ReciboParaAlumna; factura: string | null }) {
  const s = r.snapshot;
  // Cancelado (o rehecho a nombre de otra persona): lo dice y nada más; queda la ✕ (DIBUJO-p, punto 11).
  if (r.estado !== 'vigente' || !s) return <p className="m-0 text-lg leading-[1.45]">{RECIBO.cancelado}</p>;
  const R = RECIBO.renglones;
  const paquete = s.renglones.map((x) => x.nombre).join(', ');
  return (
    <>
      {/* `.gp-rc`: 14 entre piezas y 20 · 20 · 18 de aire; en computadora, 16 y 28 · 28 · 24. */}
      <section aria-label={`${R.recibo} ${s.folio}`} className="flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) px-5 pt-5 pb-[18px] shadow-(--a-card-shadow) lg:gap-4 lg:px-7 lg:pt-7 lg:pb-6">
        <div className="flex items-end justify-between gap-4">
          <span aria-hidden className="font-heading text-[26px] leading-none tracking-[.01em]">
            LÜMA
          </span>
          <span className="flex flex-col items-end text-right">
            <span className={ET}>{R.recibo}</span>
            <b className={cn(FU, 'tabular-nums')}>{s.folio}</b>
          </span>
        </div>
        {r.reemplazaA ? (
          <p className="m-0 flex items-center gap-1.5 text-sm leading-[1.45] text-em">
            <Info aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            <span>{RECIBO.reemplaza(r.reemplazaA)}</span>
          </p>
        ) : null}
        <Renglones
          filas={[
            [R.fecha, fechaYHora(r.emitido)],
            [R.paquete, paquete],
            [R.vigencia, r.vigenciaDias === null ? null : RECIBO.vigencia(r.vigenciaDias)],
            [R.pagaste, comoPago(s)],
          ]}
        />
        {/* `.gp-tot`: sobre una línea de carbón, 14 arriba; el total de 30 con «MXN» chico a 6. */}
        <div className="flex items-baseline justify-between gap-4 border-t border-ink pt-3.5">
          <span className={ET}>{R.total}</span>
          <b className="font-heading text-[30px] leading-none font-normal whitespace-nowrap">
            {conCentavos(s.totalCents)}
            <small className="ml-1.5 font-sans text-sm font-medium tracking-[.06em] text-(--a-txt2)">{R.moneda}</small>
          </b>
        </div>
        {r.devoluciones.map((d, i) => (
          // `.gp-dev`: dentro del recibo, bajo el total; «Devolución» con su ícono en tierra.
          <div key={d.folio} className="flex flex-col gap-1.5 pt-2.5">
            <p className={cn(ET, 'm-0 flex items-center gap-1.5 text-em')}>
              <Undo2 aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
              {RECIBO.devolucion.titulo}
            </p>
            <Renglones
              filas={[
                [RECIBO.devolucion.folio, d.folio],
                [RECIBO.devolucion.fecha, r.devolucionesEmitido[i] ? fechaYHora(r.devolucionesEmitido[i]) : null],
                [RECIBO.devolucion.devolvimos, `${conCentavos(d.totalCents)} ${R.moneda}`],
                [RECIBO.devolucion.regreso, comoPago(d)],
              ]}
            />
          </div>
        ))}
        {/* `.gp-std`: los datos del estudio al pie, tras una punteada; razón social y RFC solo si el ajuste los tenía. */}
        <div className="flex flex-col gap-px border-t border-dashed border-[rgba(44,44,44,.22)] pt-3.5">
          <b className={FU}>{s.estudio.nombre}</b>
          {s.estudio.razonSocial || s.estudio.rfc ? <span className={CH}>{[s.estudio.razonSocial, s.estudio.rfc].filter(Boolean).join(' · ')}</span> : null}
          {s.estudio.direccion ? <span className={CH}>{s.estudio.direccion}</span> : null}
        </div>
      </section>
      {/* `.gp-bs`: en columna con 10 entre los dos; en computadora, lado a lado y del mismo ancho. */}
      <div className="flex flex-col gap-2.5 lg:flex-row">
        <a href={`/api/alumna/recibos/${encodeURIComponent(r.saleId)}`} download className={cn(aButton({ variant: 'primary', block: true }), 'lg:flex-1 [&_svg]:size-[18px]')}>
          <Download aria-hidden strokeWidth={1.8} />
          {RECIBO.botones.descargar}
        </a>
        {factura ? (
          <a href={factura} target="_blank" rel="noopener noreferrer" className={cn(aButton({ variant: 'outline', block: true }), 'lg:flex-1')}>
            {RECIBO.botones.factura}
          </a>
        ) : null}
      </div>
    </>
  );
}
