'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { LIGA } from '@/components/kit/renglon-dato';
import { GENERIC_ERROR } from '@/lib/messages';
import { markAllReadAction } from './actions';

/** Liga de texto (`.c-tx`). Al terminar desaparece: el foco pasa al título para no perderse. `alTerminar`: el desplegable recarga. */
export function MarkAllReadButton({ titleId, alTerminar }: { titleId: string; alTerminar?: () => void }) {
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
            alTerminar?.();
            document.getElementById(titleId)?.focus();
          } catch {
            toast.error(GENERIC_ERROR);
          }
        })
      }
    >
      {pending ? 'Marcando…' : 'Marcar todos como leídos'}
    </button>
  );
}
