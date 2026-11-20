'use client';

import { usePublish } from '@/components/publish/publish-provider';
import type { PublishView } from '@/lib/publish/view-types';

/** "1 cambio" en la tarjeta de una sección de Inicio: lo guardado en esa pantalla que no se ha publicado. */
export function CambiosArea({ area }: { area: keyof PublishView['countByArea'] }) {
  const { view } = usePublish();
  const n = view.countByArea[area];
  if (n === 0) return null;
  return (
    <span className="inline-flex min-h-7 items-center rounded-full bg-accent px-[11px] py-[3px] text-sm leading-[1.2] font-medium whitespace-nowrap text-accent-foreground">
      {n === 1 ? '1 cambio' : `${n} cambios`}
      <span className="sr-only"> sin publicar</span>
    </span>
  );
}
