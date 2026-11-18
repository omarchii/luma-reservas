'use client';

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ImageUp } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import Cropper, { type Area, type MediaSize, type Size } from 'react-easy-crop';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { ACCEPTED_TYPES, MAX_UPLOAD_BYTES, NOT_A_PHOTO, TOO_BIG, UPLOAD_FAILED } from '@/lib/photos/limits';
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

type Reply = { ok: true; data: UploadedPhoto } | { ok: false; message: string };

const STEP = 12;

/** Elegir foto → acomodarla (arrastrar, zoom o botones) → "Usar esta foto". La anterior se queda si algo falla. */
export function PhotoPicker({ purpose, aspect, label, currentUrl, onUploaded, disabled }: Props) {
  const inputId = useId();
  const labelId = `${inputId}-label`;
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const uploadingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const returnFocusRef = useRef(false);
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [mediaSize, setMediaSize] = useState<MediaSize | null>(null);
  const [cropSize, setCropSize] = useState<Size | null>(null);
  const [status, setStatus] = useState<'idle' | 'uploading'>('idle');
  // `n` cambia en cada error: el aviso se vuelve a montar y se lee de nuevo aunque el texto sea el mismo.
  const [error, setError] = useState<{ text: string; n: number } | null>(null);

  useEffect(() => () => {
    if (source) URL.revokeObjectURL(source.url);
  }, [source]);

  useEffect(() => {
    if (source) panelRef.current?.focus();
    else if (returnFocusRef.current) {
      returnFocusRef.current = false;
      triggerRef.current?.focus();
    }
  }, [source]);

  // Si la pantalla se cierra a media subida, se cancela.
  useEffect(() => () => abortRef.current?.abort(), []);

  function showError(text: string) {
    setError((prev) => ({ text, n: (prev?.n ?? 0) + 1 }));
  }

  function close() {
    returnFocusRef.current = true;
    setArea(null);
    setSource(null);
  }

  function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir la misma foto
    if (!file) return;
    // Algunos teléfonos no dicen el tipo del archivo: en ese caso decide el servidor.
    if (file.type !== '' && !(ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
      showError(NOT_A_PHOTO);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showError(TOO_BIG);
      return;
    }
    setError(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setArea(null);
    setMediaSize(null);
    setSource({ file, url: URL.createObjectURL(file) });
  }

  function nudge(dx: number, dy: number) {
    // react-easy-crop mide `crop` en píxeles de pantalla. Se limita para que la foto no deje hueco en el recuadro.
    setCrop((c) => {
      const next = { x: c.x + dx * STEP, y: c.y + dy * STEP };
      if (!mediaSize || !cropSize) return next;
      const maxX = Math.max(0, (mediaSize.width * zoom - cropSize.width) / 2);
      const maxY = Math.max(0, (mediaSize.height * zoom - cropSize.height) / 2);
      return { x: Math.min(maxX, Math.max(-maxX, next.x)), y: Math.min(maxY, Math.max(-maxY, next.y)) };
    });
  }

  async function upload() {
    if (!source || !area || uploadingRef.current) return;
    uploadingRef.current = true;
    setStatus('uploading');
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    const body = new FormData();
    body.set('foto', source.file);
    body.set('uso', purpose);
    body.set('recorte', JSON.stringify(area));
    try {
      const res = await fetch('/api/fotos', { method: 'POST', body, signal: controller.signal });
      let r: Reply | null = null;
      try {
        r = (await res.json()) as Reply;
      } catch {
        r = null;
      }
      if (!r || typeof r.ok !== 'boolean') {
        // Respuesta que no es nuestra (por ejemplo, una página de error del servidor).
        showError(res.status === 413 ? TOO_BIG : UPLOAD_FAILED);
      } else if (!r.ok) {
        showError(r.message);
      } else {
        onUploaded(r.data);
        toast.success('Listo, la foto se subió.');
        close();
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error(err);
      showError(NETWORK_ERROR);
    } finally {
      if (!controller.signal.aborted) {
        uploadingRef.current = false;
        abortRef.current = null;
        setStatus('idle');
      }
    }
  }

  return (
    <div className="flex flex-col gap-3" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="font-medium">
        {label}
      </span>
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
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={ACCEPTED_TYPES.join(',')}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={choose}
            disabled={disabled}
          />
          <Button ref={triggerRef} type="button" variant="outline" aria-describedby={labelId} onClick={() => inputRef.current?.click()} disabled={disabled}>
            <ImageUp className="size-5" aria-hidden /> {currentUrl ? 'Cambiar foto' : 'Elegir foto'}
          </Button>
        </div>
      )}

      {source && (
        <div ref={panelRef} tabIndex={-1} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 outline-none" aria-label={`Acomodar la foto: ${label}`} role="group">
          <p className="text-base text-muted-foreground">Arrastra la foto para acomodarla y usa la barra para acercarla. También puedes usar los botones de flechas.</p>
          <div className="relative h-80 overflow-hidden rounded-xl bg-foreground">
            <Cropper
              image={source.url}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              // onCropAreaChange también avisa cuando el recorte cambia desde fuera (botones de flechas, barra de zoom).
              onCropAreaChange={(_, px) => setArea(px)}
              setMediaSize={setMediaSize}
              onCropSizeChange={setCropSize}
              zoomWithScroll={false}
              keyboardStep={STEP}
              // El navegador no pudo abrir el archivo (por ejemplo, un texto con nombre .jpg): no hay nada que recortar.
              mediaProps={{
                onError: () => {
                  close();
                  showError(NOT_A_PHOTO);
                },
              }}
              cropperProps={{ 'aria-label': 'Recuadro de la foto: usa las flechas del teclado para moverla', 'aria-describedby': labelId }}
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
              aria-describedby={labelId}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="h-12 w-full accent-primary"
            />
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Mover la foto" role="group">
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover a la izquierda" aria-describedby={labelId} onClick={() => nudge(-1, 0)}>
              <ArrowLeft aria-hidden />
            </Button>
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover arriba" aria-describedby={labelId} onClick={() => nudge(0, -1)}>
              <ArrowUp aria-hidden />
            </Button>
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover abajo" aria-describedby={labelId} onClick={() => nudge(0, 1)}>
              <ArrowDown aria-hidden />
            </Button>
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover a la derecha" aria-describedby={labelId} onClick={() => nudge(1, 0)}>
              <ArrowRight aria-hidden />
            </Button>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="button" aria-describedby={labelId} onClick={upload} disabled={!area || status === 'uploading'}>
              {status === 'uploading' ? 'Subiendo foto…' : error ? 'Reintentar' : 'Usar esta foto'}
            </Button>
            <Button type="button" variant="ghost" aria-describedby={labelId} onClick={close} disabled={status === 'uploading'}>
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p key={error.n} role="alert" className="text-destructive">
          {error.text}
        </p>
      )}
    </div>
  );
}
