'use client';

import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';

/**
 * Otra persona guardó antes. "Ver lo nuevo" carga lo suyo; "Guardar lo mío" gana el último guardado.
 * `primary` (por omisión): se anuncia y toma el foco. Si la pantalla muestra varios a la vez, solo el primero
 * lo es; los demás se ven igual pero no se anuncian ni roban el foco.
 */
export function ConflictNotice({ onReload, onForce, busy, primary = true }: { onReload: () => void; onForce: () => void; busy?: boolean; primary?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (primary) ref.current?.focus();
  }, [primary]);
  // data-savebar-focus: si aparece al fallar un guardado (sin campos marcados), el foco va aquí (`enfocarElError`, kit/guardar.tsx).
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={primary ? 'alert' : undefined}
      data-savebar-focus={primary ? '' : undefined}
      className="flex flex-col gap-3 rounded-2xl border border-primary/40 bg-secondary p-5 outline-none">
      <p className="font-medium">Alguien más cambió esto hace un momento.</p>
      <p className="text-base text-muted-foreground">Puedes ver lo que guardó (se pierde lo que escribiste) o guardar lo tuyo encima.</p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" onClick={onReload} disabled={busy}>
          Ver lo nuevo
        </Button>
        <Button type="button" onClick={onForce} disabled={busy}>
          Guardar lo mío
        </Button>
      </div>
    </div>
  );
}
