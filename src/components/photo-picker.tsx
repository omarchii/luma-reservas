'use client';

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ImageUp } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import { Button } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { ACCEPTED_TYPES, MAX_UPLOAD_BYTES } from '@/lib/photos/process';
import type { PhotoPurpose } from '@/lib/photos/service';
import { cn } from '@/lib/utils';

export type UploadedPhoto = { id: string; url: string };

type Props = {
  purpose: PhotoPurpose;
  /** 3/4 para retrato, 1 para cuadrada. */
  aspect: number;
  label: string;
  currentUrl: string | null;
  onUploaded: (photo: UploadedPhoto) => void;
  disabled?: boolean;
};

/** Elegir foto → acomodarla (arrastrar, zoom o botones) → "Usar esta foto". La anterior se queda si algo falla. */
export function PhotoPicker({ purpose, aspect, label, currentUrl, onUploaded, disabled }: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [status, setStatus] = useState<'idle' | 'uploading'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (source) URL.revokeObjectURL(source.url);
  }, [source]);

  useEffect(() => {
    if (source) panelRef.current?.focus();
  }, [source]);

  function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir la misma foto
    if (!file) return;
    if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
      setError('Ese archivo no es una foto que podamos abrir. Usa una foto JPG, PNG o WebP.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('La foto pesa más de 15 MB. Elige otra o mándatela por WhatsApp para que se haga más ligera.');
      return;
    }
    setError(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setSource({ file, url: URL.createObjectURL(file) });
  }

  function nudge(dx: number, dy: number) {
    // react-easy-crop mide `crop` en píxeles de pantalla; un paso fijo de 12 px es suficiente.
    setCrop((c) => ({ x: c.x + dx * 12, y: c.y + dy * 12 }));
  }

  async function upload() {
    if (!source || !area) return;
    setStatus('uploading');
    setError(null);
    const body = new FormData();
    body.set('foto', source.file);
    body.set('uso', purpose);
    body.set('recorte', JSON.stringify(area));
    try {
      const res = await fetch('/api/fotos', { method: 'POST', body });
      const r = (await res.json()) as { ok: true; data: UploadedPhoto } | { ok: false; message: string };
      if (!r.ok) {
        setError(r.message);
      } else {
        onUploaded(r.data);
        setSource(null);
      }
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setStatus('idle');
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <span className="font-medium">{label}</span>
      {!source && (
        <div className="flex flex-wrap items-center gap-4">
          <div className={cn('w-28 shrink-0 overflow-hidden rounded-2xl bg-secondary', aspect === 1 ? 'aspect-square' : 'aspect-[3/4]')}>
            {currentUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={currentUrl} alt="" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center text-base text-muted-foreground">Sin foto</span>
            )}
          </div>
          <input ref={inputRef} id={inputId} type="file" accept={ACCEPTED_TYPES.join(',')} className="sr-only" onChange={choose} disabled={disabled} />
          <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={disabled}>
            <ImageUp className="size-5" aria-hidden /> {currentUrl ? 'Cambiar foto' : 'Elegir foto'}
          </Button>
        </div>
      )}

      {source && (
        <div ref={panelRef} tabIndex={-1} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 outline-none" aria-label="Acomodar la foto" role="group">
          <p className="text-base text-muted-foreground">Arrastra la foto para acomodarla y usa la barra para acercarla. También puedes usar los botones de flechas.</p>
          <div className="relative h-80 overflow-hidden rounded-xl bg-foreground">
            <Cropper
              image={source.url}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, px) => setArea(px)}
              zoomWithScroll={false}
              keyboardStep={12}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={`${inputId}-zoom`} className="font-medium">
              Acercar
            </label>
            <input
              id={`${inputId}-zoom`}
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="h-12 w-full accent-primary"
            />
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Mover la foto" role="group">
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover a la izquierda" onClick={() => nudge(-1, 0)}>
              <ArrowLeft aria-hidden />
            </Button>
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover arriba" onClick={() => nudge(0, -1)}>
              <ArrowUp aria-hidden />
            </Button>
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover abajo" onClick={() => nudge(0, 1)}>
              <ArrowDown aria-hidden />
            </Button>
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover a la derecha" onClick={() => nudge(1, 0)}>
              <ArrowRight aria-hidden />
            </Button>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={upload} disabled={!area || status === 'uploading'}>
              {status === 'uploading' ? 'Subiendo foto…' : error ? 'Reintentar' : 'Usar esta foto'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setSource(null)} disabled={status === 'uploading'}>
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
