import { Calendar, ChevronRight, Layers2, Menu } from 'lucide-react';
import Link from 'next/link';
import { Copo } from '@/components/alumna/copo';
import { ANotice } from '@/components/alumna/notice';
import type { TuPaqueteVista } from '@/lib/alumna/tu-paquete';
import { cn } from '@/lib/utils';

/** El ∞ del diseño (`INF` de mas-comp.js). */
export function Infinito({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 24" aria-hidden className={cn('h-5 w-10 fill-none stroke-current [stroke-width:2.2]', className)}>
      <path d="M24 12c-3.5-5-6.5-7.5-10.5-7.5a7.5 7.5 0 0 0 0 15c4 0 7-2.5 10.5-7.5zm0 0c3.5 5 6.5 7.5 10.5 7.5a7.5 7.5 0 0 0 0-15c-4 0-7 2.5-10.5 7.5z" />
    </svg>
  );
}

/**
 * Tu paquete (`tuPaq` de mas-2c.js): el boleto con el talón carbón, los paquetes si son varios (cada uno con su estado en
 * su renglón, B2), con uno solo el estado de la pausa en palabras (lleva a Mis clases, H3), el que espera en fila
 * («Después: …», `d2-sig` de mas-2d.js), el pie con «Ver movimientos» y, abajo, el aviso del paquete que empieza otro día.
 * Solo pinta: los textos salen de `tuPaqueteVista`.
 */
export function TuPaqueteBoleto({ vista }: { vista: TuPaqueteVista }) {
  const v = vista;
  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-[20px] bg-(--a-card) shadow-(--a-card-shadow)">
        {/* Las muescas (`.pase.mue::before/::after`): la de abajo solo sin pie. */}
        <i aria-hidden className="absolute z-[1] top-[-8px] left-[88px] size-4 rounded-full bg-background" />
        {v.pie.length === 0 ? <i aria-hidden className="absolute z-[1] bottom-[-8px] left-[88px] size-4 rounded-full bg-background" /> : null}
        {/* role="img": un grupo con todos sus hijos ocultos lo saltan algunos lectores; la imagen se lee entera con su etiqueta. */}
        <div aria-label={v.aria} role="img" className="flex items-stretch gap-3.5">
          <span
            aria-hidden
            className={cn(
              "relative flex w-24 shrink-0 flex-col items-center justify-center gap-0.5 bg-ink px-2.5 py-3 text-background after:absolute after:inset-y-2 after:-right-px after:border-r-2 after:border-dashed after:border-(--a-card) after:content-['']",
              v.apagado && '[&>b]:opacity-45',
            )}
          >
            {v.big === null ? <Infinito /> : <b className="font-heading text-[44px] leading-none font-normal tabular-nums">{v.big}</b>}
            <i className="text-[10px] font-semibold tracking-[.15em] uppercase not-italic opacity-75">{v.unidad}</i>
          </span>
          <span aria-hidden className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 py-5 pr-5 text-(length:--a-l-txt) leading-[1.3]">
            <b className="font-medium">{v.titulo}</b>
            <span className="flex flex-wrap items-center gap-[5px] text-sm text-(--a-txt2)">
              {v.sub}
              {v.acento ? <b className="font-medium text-em">{v.acento}</b> : null}
            </span>
          </span>
        </div>
        {v.renglones.length > 0 ? (
          <>
            <ul className="flex flex-col px-5 pt-0.5">
              {v.renglones.map((r, i) => (
                <li key={`${i}-${r.titulo}-${r.sub}`} className={cn('flex flex-wrap justify-between gap-x-3 border-t border-(--a-hair) py-2.5', r.copo ? 'items-center' : 'items-baseline')}>
                  <b className="inline-flex items-center gap-2 font-medium">
                    {r.titulo}
                    {/* B2: en pausa o en revisión, el copo junto a «2 de 8 clases»; cuándo sigue, a la derecha. */}
                    {r.copo ? (
                      <span role="img" aria-label={r.copo} className="inline-flex shrink-0 motion-safe:animate-[a-copo-entra_0.25s_var(--a-ease)_0.1s_both]">
                        <Copo aria-hidden className="size-4 text-(--a-copo)" strokeWidth={1.6} />
                      </span>
                    ) : null}
                  </b>
                  <span className="text-sm whitespace-nowrap text-(--a-txt2)">{r.sub}</span>
                </li>
              ))}
            </ul>
            {v.nota ? <p className="px-5 pb-3.5 text-sm text-(--a-txt2)">{v.nota}</p> : null}
          </>
        ) : null}
        {v.estado ? (
          // H3: el estado de la pausa en palabras; «Congelar» y «Quitar la pausa» viven en Mis clases.
          <Link
            href={v.estado.href}
            data-estado
            className="flex min-h-12 items-center gap-2 border-t border-(--a-hair) px-5 text-sm font-medium outline-none hover:bg-background focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink"
          >
            <Copo aria-hidden className={cn('size-[18px] shrink-0 text-(--a-copo)', v.estado.detalle && 'self-start mt-[13px]')} strokeWidth={1.5} />
            <span className="flex flex-1 flex-col gap-0.5 py-3">
              {v.estado.texto}
              {v.estado.detalle ? <span className="font-normal text-(--a-txt2)">{v.estado.detalle}</span> : null}
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-(--a-txt2)" strokeWidth={1.7} />
          </Link>
        ) : null}
        {v.despues ? (
          <p data-despues className="flex items-center gap-3 border-t border-(--a-hair) px-5 py-3">
            <Layers2 aria-hidden className="size-5 shrink-0" strokeWidth={1.6} />
            <b className="font-medium">{v.despues}</b>
          </p>
        ) : null}
        {v.pie.length > 0 ? (
          <div className="flex border-t border-(--a-hair)">
            {v.pie.map((a) => (
              <Link key={a.id} href={a.href} className="flex min-h-12 flex-1 items-center justify-center gap-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink not-first:border-l not-first:border-(--a-hair) hover:bg-background focus-visible:bg-background">
                <Menu aria-hidden className="size-4" strokeWidth={1.7} />
                {a.label}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
      {v.aviso ? (
        <ANotice icon={Calendar} className="-mt-1">
          {v.aviso.texto}
        </ANotice>
      ) : null}
    </div>
  );
}
