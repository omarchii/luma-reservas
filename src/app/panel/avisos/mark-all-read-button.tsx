'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { LIGA } from '@/components/kit/renglon-dato';
import { GENERIC_ERROR } from '@/lib/messages';
import { markAllReadAction } from './actions';
import { siRedirige } from '@/lib/panel/sin-sesion';

/** Liga de texto (`.c-tx`). Al terminar desaparece: el foco pasa al título para no perderse. `alTerminar`: el desplegable los vuelve a pedir y la liga dice «Marcando…» hasta que llegan. */
export function MarkAllReadButton({ titleId, alTerminar }: { titleId: string; alTerminar?: () => Promise<void> }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className={LIGA}
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={() =>
        startTransition(async () => {
          try {
            await markAllReadAction();
            document.getElementById(titleId)?.focus();
            await alTerminar?.();
          } catch (e) {
            await siRedirige(e);
            toast.error(GENERIC_ERROR);
          }
        })
      }
    >
      {pending ? 'Marcando…' : 'Marcar todos como leídos'}
    </button>
  );
}
