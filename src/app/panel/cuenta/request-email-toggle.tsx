'use client';

import { useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { showUndo } from '@/components/kit/undo-toast';
import { Switch } from '@/components/ui/switch';
import type { ActionResult } from '@/lib/action-result';
import { NETWORK_ERROR } from '@/lib/messages';
import { setEmailOnRequestsAction } from './actions';

const BUSY = 'Espera un momento: todavía estamos cambiando tu aviso.';

/**
 * Mi cuenta › Avisos por correo (diseño 12): se guarda al tocarlo y sale el aviso con Deshacer.
 * Mientras guarda, el interruptor no se puede mover (readOnly, sin el candado de "sin permiso") para que dos
 * toques seguidos no se crucen.
 */
export function RequestEmailToggle({ initial }: { initial: boolean }) {
  const titleId = useId();
  const descId = useId();
  const [on, setOn] = useState(initial);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  async function save(next: boolean): Promise<ActionResult<boolean>> {
    if (busy.current) return { ok: false, message: BUSY };
    busy.current = true;
    setSaving(true);
    try {
      const r = await setEmailOnRequestsAction(next);
      if (r.ok) setOn(r.data);
      return r;
    } catch {
      return { ok: false, message: NETWORK_ERROR };
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function toggle(next: boolean) {
    const r = await save(next);
    if (!r.ok) {
      toast.error(r.message);
      return;
    }
    showUndo(
      r.data ? 'Te avisaremos por correo cuando una coach proponga un cambio.' : 'Ya no te llegará correo cuando una coach proponga un cambio.',
      () => save(!r.data),
    );
  }

  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <p id={titleId} className="font-medium">
          Cuando una coach propone un cambio
        </p>
        <p id={descId} className="text-muted-foreground">
          Para que no se quede esperando.
        </p>
      </div>
      <Switch
        aria-labelledby={titleId}
        aria-describedby={descId}
        aria-busy={saving || undefined}
        checked={on}
        readOnly={saving}
        onCheckedChange={(checked) => void toggle(checked)}
      />
    </div>
  );
}
