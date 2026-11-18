'use client';

import { Lock } from 'lucide-react';
import { countText } from '@/lib/publish/messages';
import { usePublish } from './publish-provider';

/**
 * Para quien puede cambiar algo de la página pero no publicarla: lo guardado espera a una dueña.
 * `canEdit`: si la persona puede cambiar lo de esta pantalla (lo decide la página en el servidor).
 */
export function UnpublishedNote({ canEdit }: { canEdit: boolean }) {
  const { view } = usePublish();
  if (view.canPublish || view.count === 0 || !canEdit) return null;
  return (
    <div role="status" className="flex items-start gap-3 rounded-2xl bg-muted p-5">
      <Lock className="mt-1 size-5 shrink-0" aria-hidden />
      <div>
        <p className="font-medium">{countText(view.count)}</p>
        <p className="text-base text-muted-foreground">Ya están guardados. Una dueña los revisa y los publica en tu página.</p>
      </div>
    </div>
  );
}
