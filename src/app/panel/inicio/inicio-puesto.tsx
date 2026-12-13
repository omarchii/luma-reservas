'use client';

import { Globe, House, Lock } from 'lucide-react';
import { EmptyState } from '@/components/kit/empty-state';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { RENGLONES, RenglonDato } from '@/components/kit/renglon-dato';
import { usePublish } from '@/components/publish/publish-provider';
import { EN_BLANCO_TEXTO, EN_BLANCO_TITULO, LOS_PUBLICA, PIDESELO, TU_PANEL, avisaPorPublicar, cambiosPorPublicar } from '@/lib/panel/inicio-puesto';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';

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
    // Los renglones del kit (`.b3-r`, p3-linea.css:44-49): el círculo de 40 con su ícono de 20 y trazo 1.8; sin lugar, el ícono se quita.
    <ul className={cn(RENGLONES, '@container rounded-card bg-surface px-5 py-2 shadow-card lg:px-6 lg:py-2.5')}>
      {n > 0 && (
        <li>
          <RenglonDato icono={<Globe strokeWidth={1.8} />} titulo={cambiosPorPublicar(n)} apoyo={LOS_PUBLICA} />
        </li>
      )}
      <li>
        <RenglonDato icono={<Lock strokeWidth={1.8} />} titulo={TU_PANEL} apoyo={PIDESELO} />
      </li>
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
