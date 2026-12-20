import { Check } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { Carrusel } from '@/components/alumna/horario/carrusel';
import { Sello } from '@/components/alumna/paquetes/planes-lista';
import { InvitaEntrar } from '@/components/alumna/sin-entrar';
import { aInlineLink } from '@/components/alumna/text-link';
import { hastaAntes } from '@/lib/alumna/mis-clases-textos';
import type { Plan } from '@/lib/alumna/precios';
import { cn } from '@/lib/utils';


/**
 * Las tarjetas de precio (`tiraW` de computadora y `tarjeta` del carrusel de celular). En celular van de lado a lado;
 * en computadora, en tira de seis: al pasar el cursor una crece y las demás se apagan. No se tocan: comprar es del 3.
 * El recomendado lleva su sello tierra y no va en carbón, en toda la app (`CORRECCIONES-CODIGO.md`, sección D).
 * En celular (menos de 600), la tarjeta mide 54 % de la página, se detiene al centro y abre con el recomendado al centro;
 * las de los lados, más chicas y claras (crítica 1, C6). Desde 600 (tableta), como estaba: de 232, se detienen al
 * principio y abren en la primera (aprobado el 2026-12-15).
 */
export function PlanCards({ plans, className }: { plans: Plan[]; className?: string }) {
  return (
    <Carrusel alCentro aria-label="Los paquetes" className={cn('a-crece flex rounded-[24px] outline-none focus-visible:ring-2 focus-visible:ring-ink snap-x snap-mandatory gap-3 overflow-x-auto px-6 pt-4 pb-2 [scrollbar-width:none] max-[600px]:px-[23cqw] min-[600px]:scroll-px-6', className)}>
      {plans.map((p) => (
        <li
          key={p.id}
          data-recomendado={p.recommended ? '' : undefined}
          className="a-plan relative flex w-[232px] shrink-0 snap-start flex-col rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow) max-[600px]:w-[54cqw] max-[600px]:snap-center lg:w-auto lg:rounded-[20px] lg:px-[calc(16px*var(--ge,1))] lg:pt-[22px] lg:pb-[18px]"
        >
          {p.recommended ? <Sello className="left-1/2 -translate-x-1/2" /> : null}
          {/* Celular: `.carr .plan` (12 px, con 16 y 24 de aire). Computadora: `.pc-tw .plan` (11 px, con 12 y 16). */}
          <p className="mb-4 truncate text-xs leading-normal font-semibold tracking-[.15em] text-(--a-txt2) uppercase lg:mb-3 lg:text-[11px] lg:tracking-[.12em]">{p.name}</p>
          <span className="font-heading text-(length:--a-l-precio) leading-8 lg:text-[26px]">{p.price}</span>
          <p className="mt-1 mb-6 text-xs leading-[1.4] text-(--a-txt2) lg:mt-0.5 lg:mb-4">{p.mi}</p>
          {p.lines.length > 0 ? <div aria-hidden className="mb-6 h-px bg-(--a-hair) lg:mb-4" /> : null}
          {p.lines.length > 0 ? (
            <ul className="flex flex-col gap-2.5 lg:gap-2">
              {p.lines.map((l) => (
                <li key={l} className="flex items-center gap-2.5 text-sm leading-normal text-(--a-txt2) lg:items-start lg:gap-2 lg:text-[13px] lg:leading-[1.35]">
                  <i aria-hidden className="grid size-4 shrink-0 place-items-center rounded-full bg-em-photo/10 text-em-photo lg:mt-px">
                    <Check className="size-2.5" strokeWidth={3} />
                  </i>
                  {l}
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </Carrusel>
  );
}

/** «Antes de venir», «Si no puedes ir» y «Si viajas» (`.pc-3n`), con los valores de las reglas. */
export function TresNotas({ llega, cancelar, pausa, className }: { llega: number; cancelar: number; pausa: number; className?: string }) {
  const notas = [
    ['Antes de venir', `Llega ${llega} minutos antes y trae calcetas antiderrapantes y agua.`],
    ['Si no puedes ir', `Cancela o cambia tu clase sin costo ${hastaAntes(cancelar)}.`],
    ['Si viajas', `Puedes congelar tu paquete hasta ${pausa} días.`],
  ];
  return (
    <div className={cn('grid gap-6 lg:grid-cols-3 lg:gap-8', className)}>
      {notas.map(([t, p]) => (
        <div key={t} className="flex flex-col gap-1">
          <b className="font-medium">{t}</b>
          <p className="text-sm text-(--a-txt2)">{p}</p>
        </div>
      ))}
    </div>
  );
}

type Props = { plans: Plan[]; trial: string | null; lugar: string; minutos: number; notas: { llega: number; cancelar: number; pausa: number } };

/** Abajo del horario sin cuenta (`pubPc`, abajo «como la cerrada», y el carrusel de celular). */
export function Precios({ plans, trial, lugar, minutos, notas }: Props) {
  return (
    <section aria-labelledby="precios" className="flex flex-col gap-4 pb-10 max-[600px]:@container lg:gap-7 lg:px-10 lg:pt-10 lg:pb-[88px]">
      {trial ? (
        <div className="hidden items-center justify-between gap-6 rounded-[24px] bg-ink px-7 py-[22px] lg:flex">
          <div className="flex flex-col gap-1">
            <p className="font-heading text-xl leading-6 text-background">¿Primera vez en LÜMA?</p>
            <p className="text-background/78">Tu clase muestra cuesta {trial} y dura {minutos} minutos.</p>
          </div>
          <Link href="/entrar" className={cn(aButton(), 'border-transparent bg-background text-ink not-disabled:hover:bg-em not-disabled:hover:text-background')}>
            Registrarme y reservar
          </Link>
        </div>
      ) : null}
      <div className="flex flex-col gap-3 px-6 lg:gap-2 lg:px-0">
        <p className={ET}>
          <span className="lg:hidden">Precios</span>
          <span className="hidden lg:inline">Sin contratos, sin permanencia</span>
        </p>
        <h2 id="precios" className="font-heading text-(length:--a-l-h2) leading-[1.1] tracking-normal lg:text-[28px]">
          <span className="lg:hidden">Elige tu plan</span>
          <span className="hidden lg:inline">Precios</span>
        </h2>
        <p className="text-(--a-txt2) lg:hidden">Paquetes flexibles que se adaptan a tu ritmo. Sin contratos, sin permanencia.</p>
      </div>
      {/* El 3 hace que se toquen y lleven a elegir plan (renglón 1 de computadora, `precioToca`). */}
      <PlanCards plans={plans} className="lg:grid lg:grid-cols-6 lg:gap-[calc(12px*var(--ge,1))] lg:overflow-visible lg:px-0 lg:pt-3.5 lg:pb-0" />
      <TresNotas {...notas} className="hidden lg:grid" />
      <div className="hidden justify-between gap-6 border-t border-ink/12 pt-5 text-sm text-(--a-txt2) lg:flex">
        <span>{lugar}</span>
        <InvitaEntrar>
          <span>
            ¿Ya eres alumna?{' '}
            <Link href="/entrar" className={aInlineLink}>
              Entra a tu cuenta
            </Link>
          </span>
        </InvitaEntrar>
      </div>
    </section>
  );
}
