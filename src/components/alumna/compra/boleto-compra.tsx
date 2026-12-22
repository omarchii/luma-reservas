'use client';

import { ArrowLeftRight, Info, Mail, Ticket } from 'lucide-react';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Spinner } from '@/components/publish/spinner';
import { PAGO, PAGO_LISTO, perdioTexto } from '@/lib/alumna/compra-textos';
import type { MotivoPerdioVisible } from '@/lib/compra/estado';
import { formatMXN } from '@/lib/formato-dinero';
import type { CoachView } from '@/lib/alumna/horario';
import { cn } from '@/lib/utils';
import { RelojApartado } from './reloj-apartado';

/*
 * El boleto de Pago con lo que compra (`.go-bol` de `mas-3e-o.css`): arriba el paquete y su total, y en su renglón
 * «Vigencia 30 días · no es reembolsable» (sale siempre, salvo el pago de más: `llevaVigencia`); bajo la línea punteada,
 * su clase con la foto de la coach, el reformer y el tiempo. Lo mismo en el riel «Tu compra» de computadora.
 */

/** La parte de abajo del boleto, ya decidida por la página. */
export type BajaBoleto =
  | { tipo: 'nada' }
  | { tipo: 'perdio'; motivo: MotivoPerdioVisible }
  /** Ya pagada (O4): «El recibo va en camino a tu correo.», al centro. */
  | { tipo: 'recibo' }
  | {
      tipo: 'clase';
      cuando: string;
      coach: Pick<CoachView, 'short' | 'photo'> | null;
      coachNombre: string | null;
      reformer: number | null;
      /** Si el estudio le cambió el reformer: el que tenía (salió de uso) o el que tiene ahora (se lo cedió a otra, R36). */
      reformerCambio?: { antes: number } | { ahora: number } | null;
      /** El renglón del tiempo, o ninguno (en «Confirmando»). */
      tiempo: { tipo: 'reloj'; hasta: Date | string; ahora: string } | { tipo: 'revisando' } | { tipo: 'oferta'; hora: string } | null;
    };

const RENGLON = 'flex items-start gap-2 text-sm leading-[1.45] text-ink';

export function BoletoCompra({
  nombre,
  totalCents,
  vigenciaDias,
  enFila,
  baja,
  fondo = 'bg-background',
}: {
  nombre: string;
  totalCents: number;
  /** Con null no va el renglón de la vigencia (el pago de más). */
  vigenciaDias: number | null;
  enFila: boolean;
  baja: BajaBoleto;
  /** El color de las muescas: el del fondo donde está. */
  fondo?: string;
}) {
  return (
    <section aria-label={PAGO.boletoAria} data-boleto-compra className="relative rounded-[24px] bg-(--a-card) shadow-(--a-card-shadow)">
      <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 px-[18px] py-3.5">
        <b className="font-heading text-[20px] leading-[1.25] font-normal text-ink">{nombre}</b>
        <b className="pt-px font-heading text-[24px] leading-[1.1] font-normal whitespace-nowrap text-ink tabular-nums">{formatMXN(totalCents)}</b>
        {vigenciaDias !== null ? <span className="col-span-full text-sm leading-[1.45] text-(--a-txt2)">{PAGO.vigencia(vigenciaDias)}</span> : null}
        {enFila ? <span className="col-span-full text-sm leading-[1.45] text-(--a-txt2)">{PAGO.enFila}</span> : null}
      </div>
      {baja.tipo === 'nada' ? null : (
        <div className="relative flex flex-col gap-2 border-t-[1.5px] border-dashed border-[rgba(44,44,44,.2)] px-[18px] py-3">
          <i aria-hidden className={cn('absolute -top-2 -left-2 size-3.5 rounded-full', fondo)} />
          <i aria-hidden className={cn('absolute -top-2 -right-2 size-3.5 rounded-full', fondo)} />
          {baja.tipo === 'recibo' ? (
            <p className={cn(RENGLON, 'justify-center text-center text-(--a-txt2)')}>
              <Mail aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
              <span className="[text-wrap:balance]">{PAGO_LISTO.recibo}</span>
            </p>
          ) : baja.tipo === 'perdio' ? (
            <p role="status" className={RENGLON}>
              <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-em-photo" strokeWidth={1.8} />
              <span className="[text-wrap:balance]">{perdioTexto(baja.motivo)}</span>
            </p>
          ) : (
            <>
              <div className="flex items-center gap-3">
                {baja.coach ? <CoachAvatar coach={baja.coach} size="s" /> : null}
                <span className="flex min-w-0 flex-col">
                  <b className="text-(length:--a-l-txt) leading-[1.35] font-medium text-ink">{baja.cuando}</b>
                  {baja.coachNombre && baja.reformer !== null ? <span className="text-sm leading-[1.45] text-(--a-txt2)">{PAGO.conCoach(baja.coachNombre, baja.reformer)}</span> : null}
                </span>
              </div>
              {/* `.go-ln` de `mas-3e-o.css` (DIBUJO-o, decisión 6): bajo la clase y antes del tiempo. */}
              {baja.reformerCambio ? (
                <p role="status" data-reformer-cambio className={RENGLON}>
                  <ArrowLeftRight aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
                  <span className="[text-wrap:balance]">{'antes' in baja.reformerCambio ? PAGO.reformerCambio(baja.reformerCambio.antes) : PAGO.reformerCedido(baja.reformerCambio.ahora)}</span>
                </p>
              ) : null}
              {baja.tiempo?.tipo === 'reloj' ? <RelojApartado variante="boleto" hasta={baja.tiempo.hasta} ahora={baja.tiempo.ahora} /> : null}
              {baja.tiempo?.tipo === 'revisando' ? (
                <p role="status" className={cn(RENGLON, 'items-center')}>
                  <Spinner className="m-px size-3.5 border-2 border-current border-r-transparent [animation-duration:.8s] motion-reduce:[animation-duration:2.4s]!" />
                  <span>{PAGO.revisandoLugar}</span>
                </p>
              ) : null}
              {baja.tiempo?.tipo === 'oferta' ? (
                <p className={cn(RENGLON, 'items-center')}>
                  <Ticket aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
                  <span>{PAGO.guardamos(baja.tiempo.hora)}</span>
                </p>
              ) : null}
            </>
          )}
        </div>
      )}
    </section>
  );
}
