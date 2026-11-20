'use client';

import { Pill } from '@/components/kit/pill';
import { usePublish } from '@/components/publish/publish-provider';
import type { PublishView } from '@/lib/publish/view-types';

/** "1 cambio" en la tarjeta de una sección de Inicio: lo guardado en esa pantalla que no se ha publicado. */
export function CambiosArea({ area }: { area: keyof PublishView['countByArea'] }) {
  const { view } = usePublish();
  const n = view.countByArea[area];
  if (n === 0) return null;
  return (
    <Pill tone="accent">
      {n === 1 ? '1 cambio' : `${n} cambios`}
      <span className="sr-only"> sin publicar</span>
    </Pill>
  );
}
