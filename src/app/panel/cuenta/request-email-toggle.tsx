'use client';

import { Mail } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { RenglonDato } from '@/components/kit/renglon-dato';
import { showUndo } from '@/components/kit/undo-toast';
import { Switch } from '@/components/ui/switch';
import type { ActionResult } from '@/lib/action-result';
import { NETWORK_ERROR } from '@/lib/messages';
import { setEmailOnRequestsAction } from './actions';
import { siRedirige } from '@/lib/panel/sin-sesion';

const BUSY = 'Espera un momento: todavía estamos cambiando tu aviso.';

/**
 * Cuenta › El panel › Avisarme por correo (bloque 5), en un renglón: se guarda al tocarlo y sale el aviso con Deshacer.
 * Mientras guarda, el interruptor no se puede mover (readOnly, sin el candado de "sin permiso") para que dos
 * toques seguidos no se crucen.
 */
export function RequestEmailToggle({ initial }: { initial: boolean }) {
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
    } catch (e) {
      await siRedirige(e);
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
    <RenglonDato
      icono={<Mail />}
      titulo="Avisarme por correo"
      apoyo="Cuando una coach propone un cambio"
      accion={
        <Switch
          aria-label="Avisarme por correo cuando una coach propone un cambio"
          aria-busy={saving || undefined}
          checked={on}
          readOnly={saving}
          onCheckedChange={(checked) => void toggle(checked)}
        />
      }
    />
  );
}
