'use client';

import { Check } from 'lucide-react';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { GENERIC_ERROR } from '@/lib/messages';
import { markAllReadAction } from './actions';

/** Al terminar, el botón desaparece: el foco pasa al título para no perderse. */
export function MarkAllReadButton({ titleId }: { titleId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="secondary"
      loading={pending}
      className="border-transparent bg-tint"
      onClick={() =>
        startTransition(async () => {
          try {
            await markAllReadAction();
            document.getElementById(titleId)?.focus();
          } catch {
            toast.error(GENERIC_ERROR);
          }
        })
      }
    >
      {!pending && <Check aria-hidden />}
      Marcar todo como leído
    </Button>
  );
}
