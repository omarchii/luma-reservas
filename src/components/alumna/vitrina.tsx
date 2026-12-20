/* eslint-disable @next/next/no-img-element -- la foto ya sale recortada y comprimida en public/reservas (scripts/fotos-alumna.ts) */
import { Clock, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { aButton } from '@/components/alumna/button';
import { Marca } from '@/components/alumna/marca';
import { InvitaEntrar } from '@/components/alumna/sin-entrar';
import { cn } from '@/lib/utils';

/** Una pastilla blanca de dato (`.dato` de linea.css). */
function Dato({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm leading-5 font-medium whitespace-nowrap">
      <Icon aria-hidden className="size-4" strokeWidth={1.6} />
      {children}
    </span>
  );
}

/**
 * El horario sin cuenta (renglón 1 de computadora, `pubPc` en el diseño; `compu-1-horario-sin-cuenta.png`): la
 * cabecera con un solo botón «Entrar» y, en computadora, la columna del estudio con su foto alta. El 2b trae
 * solo este marco; el 2c le pone dentro (como hijos) el horario de la semana y, abajo, los precios.
 */
export function Vitrina({ children, cabecera, abajo, ciudad, minutos, cupo }: { children?: ReactNode; /** En la cabecera, antes de «Entrar» (el filtro de coach en celular). */ cabecera?: ReactNode; /** Abajo, a todo lo ancho (los precios). */ abajo?: ReactNode; /** La ciudad del estudio (ajuste «direccion»). */ ciudad: string; /** Lo que dura una clase (de `loadEstudio`). */ minutos: number; /** Cuántas personas caben (los reformers en uso). Con 0 no se dice. */ cupo: number }) {
  return (
    <div className="min-h-(--a-alto) bg-background">
      {/* `@container`: la pastilla «Coach» mide su lugar en este renglón (DESIGN_RULES §6, C8 entrar-15). */}
      <header className="@container mx-auto flex w-full max-w-[calc(1120px*var(--ge,1)+160px)] items-center gap-3 px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 lg:min-h-20 lg:gap-8 lg:px-20 lg:py-4">
        <Marca />
        <span className="hidden text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase lg:inline">{`Pilates Reformer${ciudad ? ` · ${ciudad}` : ""}`}</span>
        <span className="flex-1" />
        {cabecera}
        {/* `.btn.xs`: 16 px a los lados en celular (cabe junto a «Coach») y 24 en computadora. */}
        <InvitaEntrar>
          <Link href="/entrar" className={cn(aButton({ size: 'sm' }), 'px-4 lg:px-6')}>
            Entrar
          </Link>
        </InvitaEntrar>
      </header>
      <div className="mx-auto w-full max-w-[calc(1120px*var(--ge,1)+80px)] lg:grid lg:grid-cols-[calc(284px*var(--ge,1))_minmax(0,1fr)] lg:gap-[calc(48px*var(--ge,1))] lg:px-10 lg:pt-6 lg:pb-16">
        <aside className="flex flex-col gap-6">
          {/* `.pc-est-t`: el título con su texto y, a 18 px, las pastillas. */}
          <div className="flex flex-col gap-[18px]">
            <div className="flex flex-col gap-3">
              {/* En celular el título lo pone el horario (2c); aquí queda solo para el lector de pantalla. */}
              <h1 className="sr-only lg:not-sr-only lg:font-heading lg:text-[34px] lg:leading-[1.1] lg:tracking-[-0.025em]">Tu lugar en el reformer.</h1>
              <p className="hidden text-base leading-[1.625] text-(--a-txt2) lg:block">{`Pilates Reformer${ciudad ? ` en ${ciudad}` : ""}. Clases de ${minutos} minutos${cupo > 0 ? `, máximo ${cupo} personas` : ""}.`}</p>
            </div>
            <div className="hidden flex-wrap gap-3 lg:flex">
              <Dato icon={Clock}>{minutos} min</Dato>
              {cupo > 0 ? <Dato icon={Users}>Máx. {cupo} personas</Dato> : null}
            </div>
          </div>
          <img src="/reservas/estudio-arcos.webp" alt="El salón del estudio, con sus espejos de arco" className="hidden w-full rounded-[24px] object-cover lg:block lg:h-[calc(424px*var(--gh,1))]" />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
      {abajo ? <div className="mx-auto w-full max-w-[calc(1120px*var(--ge,1)+80px)]">{abajo}</div> : null}
    </div>
  );
}
