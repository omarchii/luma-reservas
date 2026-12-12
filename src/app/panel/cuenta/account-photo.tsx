'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/kit/avatar';
import { LIGA, RenglonDato } from '@/components/kit/renglon-dato';
import { PhotoPicker } from '@/components/photo-picker';
import { NETWORK_ERROR } from '@/lib/messages';
import { removeMyPhotoAction, setMyPhotoAction } from './actions';
import { siRedirige } from '@/lib/panel/sin-sesion';

/**
 * Cuenta › Tus datos › Tu foto. La que sube la persona para el panel (menú, Permisos, avisos); no sale en la página.
 * `own`: la de su cuenta. `team`: la de su ficha del equipo, que se ve mientras no suba una. En un renglón (`RenglonDato`).
 * En "Ver como" (`readOnly`) solo se ve.
 */
export function AccountPhoto({ name, own, team, readOnly = false }: { name: string; own: string | null; team: string | null; readOnly?: boolean }) {
  const [ownUrl, setOwnUrl] = useState(own);
  const [pending, setPending] = useState(false);
  const shown = ownUrl ?? team;
  // El error de la foto (muy chica, pesada, sin internet) toma el lugar del renglón de apoyo (D-54).
  const [fotoError, setFotoError] = useState<{ texto: string; vez: number } | null>(null);
  const onError = useCallback((texto: string | null, vez: number) => setFotoError(texto ? { texto, vez } : null), []);

  async function save(photoId: string) {
    setPending(true);
    try {
      const r = await setMyPhotoAction(photoId);
      if (r.ok) setOwnUrl(r.data.url);
      else toast.error(r.message);
    } catch (e) {
      await siRedirige(e);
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
    } catch (e) {
      await siRedirige(e);
      toast.error(NETWORK_ERROR);
    } finally {
      setPending(false);
    }
  }

  return (
    <RenglonDato
      inicio={<Avatar name={name} src={shown} className="size-14 flex-none text-xl" />}
      titulo="Tu foto"
      apoyo={
        fotoError ? (
          <span key={fotoError.vez} role="alert" className="text-em">
            {fotoError.texto}
          </span>
        ) : (
          'Solo la ve tu equipo en el panel'
        )
      }
      accion={
        readOnly ? undefined : (
          <span className="flex flex-none items-center gap-4">
            {ownUrl && (
              <button type="button" className={LIGA} aria-label="Quitar tu foto" onClick={remove} disabled={pending}>
                Quitar
              </button>
            )}
            <PhotoPicker purpose="cuenta" aspect={1} label="Tu foto" labelHidden hidePreview compact currentUrl={ownUrl} disabled={pending} onError={onError} onUploaded={(p) => void save(p.id)} />
          </span>
        )
      }
    />
  );
}
