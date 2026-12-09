'use client';

import { Globe } from 'lucide-react';
import { PUBLISHED_BY_GERENCIA, pendingText } from '@/lib/publish/messages';
import type { PublishView } from '@/lib/publish/view-types';
import { usePublish } from './publish-provider';

/**
 * Para quien puede cambiar algo de la página pero no publicarla: lo guardado espera a una dueña.
 * `canEdit`: si la persona puede cambiar lo de esta pantalla (lo decide la página en el servidor).
 * `area`: la pantalla (Estudio, Equipo o Galería) cuenta solo sus cambios; sin ella (Inicio), todos.
 */
export function UnpublishedNote({ canEdit, area }: { canEdit: boolean; area?: keyof PublishView['countByArea'] }) {
  const { view } = usePublish();
  const count = area ? view.countByArea[area] : view.count;
  if (view.canPublish || count === 0 || !canEdit) return null;
  // Sin caja de color (2026-11-26): un renglón con el globo en su círculo, como el dibujo `iniciop` (p5-cuentas.js:170;
  // renglón b3-r, p3-linea.css:44-48; círculo d-ci, libre-d.css:20-21).
  return (
    <div className="flex min-h-16 items-center gap-3 py-2">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
        <Globe className="size-5 text-em" />
      </span>
      <span className="flex min-w-0 flex-col gap-px">
        <b className="text-base leading-[1.3] font-medium">{pendingText(count)}</b>
        <span className="text-[0.875rem] leading-[1.35] text-muted-ink">{PUBLISHED_BY_GERENCIA}</span>
      </span>
    </div>
  );
}
