'use client';

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ImageUp, Undo2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import Cropper, { type Area, type MediaSize, type Size } from 'react-easy-crop';
import { toast } from 'sonner';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { Sheet } from '@/components/kit/sheet';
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
  /** Sin la foto actual a un lado: solo el botón (cuando la pantalla ya la muestra en grande, como en Galería). */
  hidePreview?: boolean;
  /** El nombre del campo solo para lectores de pantalla (cuando la pantalla ya lo pone de título). */
  labelHidden?: boolean;
};

type Reply = { ok: true; data: UploadedPhoto } | { ok: false; message: string };

const STEP = 12;

/**
 * Elegir foto → acomodarla en una hoja (arrastrar, barra para acercar o flechas) → "Usar así".
 * La anterior se queda si algo falla. En las fotos del equipo, la franja oscura de abajo es donde la tarjeta
 * de la web pone la bio: así se ve que la cara no quede debajo.
 */
export function PhotoPicker({ purpose, aspect, label, currentUrl, onUploaded, disabled, hidePreview, labelHidden }: Props) {
  const inputId = useId();
  const labelId = `${inputId}-label`;
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const uploadingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [mediaSize, setMediaSize] = useState<MediaSize | null>(null);
  const [cropSize, setCropSize] = useState<Size | null>(null);
  const [status, setStatus] = useState<'idle' | 'uploading'>('idle');
  // `n` cambia en cada error: el aviso se vuelve a montar y se lee de nuevo aunque el texto sea el mismo.
  const [error, setError] = useState<{ text: string; n: number } | null>(null);
  const team = purpose === 'equipo';

  useEffect(() => () => {
    if (source) URL.revokeObjectURL(source.url);
  }, [source]);

  // Si la pantalla se cierra a media subida, se cancela.
  useEffect(() => () => abortRef.current?.abort(), []);

  function showError(text: string) {
    setError((prev) => ({ text, n: (prev?.n ?? 0) + 1 }));
  }

  function close() {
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
    reset();
    setArea(null);
    setMediaSize(null);
    setSource({ file, url: URL.createObjectURL(file) });
  }

  function reset() {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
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

  const uploading = status === 'uploading';
  const errorText = error && (
    <p key={error.n} role="alert" className="font-medium text-err">
      {error.text}
    </p>
  );

  return (
    <div className="flex flex-col gap-3" role="group" aria-labelledby={labelId}>
      <span id={labelId} className={cn('font-medium', (hidePreview || labelHidden) && 'sr-only')}>
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-4">
        {!hidePreview &&
          (aspect === 1 ? (
            <div className="aspect-square w-26 shrink-0 overflow-hidden rounded-[var(--r-m)] bg-tint">
              {currentUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={currentUrl} alt="" className="size-full object-cover" />
              ) : (
                <span className="grid size-full place-items-center text-base text-muted-foreground">Sin foto</span>
              )}
            </div>
          ) : (
            <ArchPortrait src={currentUrl} alt="" className="w-26" />
          ))}
        <div className="flex flex-col items-start gap-2">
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
          <Button ref={triggerRef} type="button" variant="secondary" aria-describedby={labelId} onClick={() => inputRef.current?.click()} disabled={disabled}>
            <ImageUp aria-hidden /> {currentUrl ? 'Cambiar foto' : 'Elegir foto'}
          </Button>
          <p className="text-base text-muted-foreground">JPG, PNG o WebP. Entre más luz, mejor.</p>
        </div>
      </div>
      {!source && errorText}

      <Sheet
        open={!!source}
        onOpenChange={(open) => {
          if (!open && !uploadingRef.current) close();
        }}
        title="Acomodar la foto"
        description={
          team
            ? 'Mueve la foto con el dedo o el cursor hasta que su cara quede en la parte clara.'
            : 'Mueve la foto con el dedo o el cursor hasta que quede como te gusta.'
        }
        finalFocus={triggerRef}
        footer={
          <>
            <Button type="button" variant="outline" onClick={close} disabled={uploading}>
              Cancelar
            </Button>
            <Button type="button" onClick={upload} disabled={!area} loading={uploading}>
              {uploading ? 'Subiendo foto…' : error ? 'Reintentar' : 'Usar así'}
            </Button>
          </>
        }
      >
        {source && (
          <div role="group" aria-label={`Acomodar la foto: ${label}`} className="flex flex-col gap-4">
            <div
              className="relative mx-auto w-full overflow-hidden rounded-[24px] bg-ink shadow-[var(--shadow)]"
              style={{ aspectRatio: aspect, maxWidth: aspect < 1 ? 300 : 340 }}
            >
              <Cropper
                image={source.url}
                crop={crop}
                zoom={zoom}
                aspect={aspect}
                objectFit="cover"
                onCropChange={setCrop}
                onZoomChange={setZoom}
                // onCropAreaChange también avisa cuando el recorte cambia desde fuera (botones de flechas, barra de zoom).
                onCropAreaChange={(_, px) => setArea(px)}
                setMediaSize={setMediaSize}
                onCropSizeChange={setCropSize}
                zoomWithScroll={false}
                keyboardStep={STEP}
                style={{ cropAreaStyle: { border: 'none', color: 'transparent' } }}
                // El navegador no pudo abrir el archivo (por ejemplo, un texto con nombre .jpg): no hay nada que recortar.
                mediaProps={{
                  onError: () => {
                    close();
                    showError(NOT_A_PHOTO);
                  },
                }}
                cropperProps={{ 'aria-label': 'Recuadro de la foto: usa las flechas del teclado para moverla', 'aria-describedby': labelId }}
              />
              {team && (
                // El degradado de abajo de la tarjeta en la web (ConoceAlEquipo.astro): ahí va la bio, encima de la foto.
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[34%] items-end bg-[linear-gradient(to_top,rgba(44,44,44,.9)_0%,rgba(44,44,44,.7)_50%,transparent_100%)] px-[18px] pb-4 text-white"
                >
                  <span className="border-b border-dashed border-white/70 pb-[3px] font-heading text-[17px] opacity-90">Aquí va su bio</span>
                </div>
              )}
            </div>
            <div className="mx-auto flex w-full max-w-[340px] flex-col gap-1">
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
                className="h-11 w-full accent-primary"
              />
            </div>
            <div className="flex flex-wrap justify-center gap-2" aria-label="Mover la foto" role="group">
              <Button type="button" variant="outline" size="icon" aria-label="Mover a la izquierda" aria-describedby={labelId} onClick={() => nudge(-1, 0)}>
                <ArrowLeft aria-hidden />
              </Button>
              <Button type="button" variant="outline" size="icon" aria-label="Mover arriba" aria-describedby={labelId} onClick={() => nudge(0, -1)}>
                <ArrowUp aria-hidden />
              </Button>
              <Button type="button" variant="outline" size="icon" aria-label="Mover abajo" aria-describedby={labelId} onClick={() => nudge(0, 1)}>
                <ArrowDown aria-hidden />
              </Button>
              <Button type="button" variant="outline" size="icon" aria-label="Mover a la derecha" aria-describedby={labelId} onClick={() => nudge(1, 0)}>
                <ArrowRight aria-hidden />
              </Button>
            </div>
            <Button type="button" variant="link" className="self-center" onClick={reset} disabled={uploading}>
              <Undo2 aria-hidden className="size-4" />
              Volver a como estaba
            </Button>
            {errorText}
          </div>
        )}
      </Sheet>
    </div>
  );
}
