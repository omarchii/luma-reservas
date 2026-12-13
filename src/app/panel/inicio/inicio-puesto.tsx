'use client';

import { Globe, House, Lock, type LucideIcon } from 'lucide-react';
import { EmptyState } from '@/components/kit/empty-state';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { usePublish } from '@/components/publish/publish-provider';
import { EN_BLANCO_TEXTO, EN_BLANCO_TITULO, LOS_PUBLICA, PIDESELO, TU_PANEL, avisaPorPublicar, cambiosPorPublicar } from '@/lib/panel/inicio-puesto';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';

/**
 * Un renglón de la tarjeta (`.b3-r`, p3-linea.css:44-49): 64 de alto como mínimo, 8 arriba y abajo, 12 entre el círculo y el
 * texto y la línea fina arriba desde el segundo; nombre de 16/500/1.3 y renglón de 14/1.35. El círculo de 40 en marfil con
 * línea fina y el ícono de 20 con trazo 1.8 (`.d-ci`, libre-d.css:20-21; libre-linea.css:29).
 */
function Renglon({ icono: Icono, titulo, renglon }: { icono: LucideIcon; titulo: string; renglon: string }) {
  return (
    <li className="flex min-h-16 items-center gap-3 py-2 [&+&]:border-t [&+&]:border-border">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
        <Icono className="size-5" strokeWidth={1.8} />
      </span>
      <span className="flex min-w-0 flex-col gap-px">
        <b className="text-base leading-[1.3] font-medium">{titulo}</b>
        <span className="text-[0.875rem] leading-[1.35] text-muted-ink">{renglon}</span>
      </span>
    </li>
  );
}

/**
 * Los renglones de abajo del Inicio de un puesto sin clases ni alumnas (spec 5.3; `.d-tj.b3-tj`, p3-linea.css:41-42: 8 y 20
 * de aire, 10 y 24 en computadora): «Hay N cambios por publicar» (sin botón, solo a quien cambia la página sin publicarla y
 * mientras haya cambios: el mismo número que la tarjeta de 5.2, de `usePublish`) y «Tu panel enseña…», siempre. En celular,
 * el título «Tu página» encima solo con el primero (el antetítulo de `sec()`, libre-d.js:21, como el de `Marco`); en
 * computadora no lleva título a la vista.
 */
export function RenglonesDePuesto({ permisos }: { permisos: PermissionKey[] }) {
  const { view } = usePublish();
  const n = avisaPorPublicar(new Set(permisos)) ? view.count : 0;
  const renglones = (
    <ul className="rounded-card bg-surface px-5 py-2 shadow-card lg:px-6 lg:py-2.5">
      {n > 0 && <Renglon icono={Globe} titulo={cambiosPorPublicar(n)} renglon={LOS_PUBLICA} />}
      <Renglon icono={Lock} titulo={TU_PANEL} renglon={PIDESELO} />
    </ul>
  );
  // Sin cambios por publicar, «Tu panel enseña…» va solo y sin título propio (5.3).
  if (n === 0) return <div className="min-w-0">{renglones}</div>;
  return (
    <section aria-labelledby="ini-tu-pagina" className="flex min-w-0 flex-col gap-3">
      <h2 id="ini-tu-pagina" className={cn(EYEBROW_CLASS, 'mt-0.5 flex min-h-7 items-center lg:sr-only')}>
        Tu página
      </h2>
      {renglones}
    </section>
  );
}

/**
 * El Inicio en blanco (spec 5.3; `.c-tro.b5-sa` con su arco, p5-linea.css:14-17, 37-38): en lugar de todo lo de abajo del
 * saludo, como la página «sin acceso» (`NoAccess`). h2: el saludo ya es el h1.
 */
export function InicioEnBlanco() {
  return (
    <EmptyState level={2} icon={<House />} title={EN_BLANCO_TITULO} className="rise py-16 lg:pt-[7.5rem]">
      <p>{EN_BLANCO_TEXTO}</p>
    </EmptyState>
  );
}
