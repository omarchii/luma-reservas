'use client';

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/kit/avatar';
import { PhotoPicker } from '@/components/photo-picker';
import { Button } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { removeMyPhotoAction, setMyPhotoAction } from './actions';

/**
 * Mi cuenta › Tus datos › Tu foto. La que sube la persona para el panel (menú, Usuarios, avisos); no sale en la página.
 * `own`: la de su cuenta. `team`: la de su ficha del equipo, que se ve mientras no suba una.
 * En "Ver como" (`readOnly`) solo se ve.
 */
export function AccountPhoto({ name, own, team, readOnly = false }: { name: string; own: string | null; team: string | null; readOnly?: boolean }) {
  const [ownUrl, setOwnUrl] = useState(own);
  const [pending, setPending] = useState(false);
  const shown = ownUrl ?? team;

  async function save(photoId: string) {
    setPending(true);
    try {
      const r = await setMyPhotoAction(photoId);
      if (r.ok) setOwnUrl(r.data.url);
      else toast.error(r.message);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (pending) return;
    setPending(true);
    try {
      const r = await removeMyPhotoAction();
      if (r.ok) {
        setOwnUrl(null);
        toast.success('Listo, quitaste tu foto.');
      } else toast.error(r.message);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <span className="font-medium">Tu foto</span>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={name} src={shown} className="size-24 text-3xl" />
        {readOnly ? (
          <p className="min-w-0 flex-1 basis-44 text-muted-foreground">En &quot;Ver como&quot; no se cambia la foto de nadie.</p>
        ) : (
          <div className="flex min-w-0 flex-1 basis-44 flex-col items-start gap-1">
            <PhotoPicker
              purpose="cuenta"
              aspect={1}
              label="Tu foto"
              chooseText="Subir foto"
              currentUrl={ownUrl}
              hidePreview
              disabled={pending}
              onUploaded={(p) => void save(p.id)}
            />
            {ownUrl && (
              <Button type="button" variant="link" onClick={remove} disabled={pending}>
                <Trash2 aria-hidden className="size-4" />
                Quitar foto
              </Button>
            )}
          </div>
        )}
      </div>
      <p className="text-base text-muted-foreground">
        Solo la ve tu equipo en el panel.{team && ' Si no subes una, se usa la de tu ficha del equipo.'}
      </p>
    </div>
  );
}
