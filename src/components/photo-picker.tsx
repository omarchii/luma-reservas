'use client';

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crop, ImageUp, Minus, Monitor, Plus, Smartphone, Undo2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import Cropper, { type Area, getInitialCropFromCroppedAreaPixels, type MediaSize, type Size } from 'react-easy-crop';
import { toast } from 'sonner';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { Sheet } from '@/components/kit/sheet';
import { Button } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { mobileCropFor } from '@/lib/photos/frame';
import { ACCEPTED_TYPES, MAX_UPLOAD_BYTES, NOT_A_PHOTO, RECROP_FAILED, TOO_BIG, UPLOAD_FAILED } from '@/lib/photos/limits';
import type { MobileView, PhotoPurpose } from '@/lib/photos/service';
import { cn } from '@/lib/utils';

/** `large`, `original` y `crop` sirven para volver a acomodarla (`recrop`). */
export type UploadedPhoto = { id: string; url: string; large: string; original: string | null; crop: Area | null; mobile: MobileView | null };

/** Cómo llegó la foto nueva: subida de un archivo o acomodada desde la que ya estaba. */
export type PhotoChange = 'subida' | 'acomodada';

/**
 * Lo que necesita "Acomodar" de la foto que ya está. `src` es la original (la foto entera) o, en las fotos
 * de antes que no la guardaron, la versión grande. El servidor recorta esa misma imagen, así que el recorte
 * (en píxeles de la imagen que se carga) le sirve tal cual.
 */
export type Recrop = {
  photoId: string;
  src: string;
  hasOriginal: boolean;
  /** El recorte de ahora, en píxeles de `src`: la hoja abre ahí. Sin él, abre centrada. */
  initialArea?: Area | null;
  /** El recorte del celular, solo si lo movió aparte: si no, sale del de computadora. */
  mobileArea?: Area | null;
};

/** Las versiones de una foto (y su recorte) que hacen falta para acomodarla. */
export type PhotoSources = { large: string; original: string | null; crop: Area | null; mobile?: MobileView | null };

/** Arma `recrop` con lo que se sabe de una foto (nada si no hay foto). */
export function recropOf(photoId: string | null, sources: PhotoSources | null | undefined): Recrop | undefined {
  if (!photoId || !sources) return undefined;
  // El recorte se mide sobre la original: sin ella, la grande ya es el recorte entero (abre centrada).
  return { photoId, src: sources.original ?? sources.large, hasOriginal: sources.original !== null, initialArea: sources.original ? sources.crop : null, mobileArea: sources.original && sources.mobile && !sources.mobile.auto ? sources.mobile.crop : null };
}

type Props = {
  purpose: PhotoPurpose;
  /** La forma (ancho entre alto): 3/4 para retrato, 1 para cuadrada… */
  aspect: number;
  /** La forma en el celular, si ahí es otra: el recortador enseña cómo queda y deja moverla aparte. */
  mobileAspect?: number | null;
  /** Lo que dice debajo de los botones. */
  hint?: string;
  label: string;
  currentUrl: string | null;
  onUploaded: (photo: UploadedPhoto, how: PhotoChange) => void;
  disabled?: boolean;
  /** Con la foto que ya está: sale el botón "Acomodar". Solo en las pantallas de quien edita (Ficha y Galería). */
  recrop?: Recrop;
  /** Antetítulo de la hoja (por ejemplo, el nombre de la persona). */
  sheetEyebrow?: string;
  /** Lo que dice el botón "Acomodar" a los lectores de pantalla, por ejemplo "Acomodar la foto 2". */
  recropLabel?: string;
  /** "Acomodar" después de "Cambiar" (como en Galería); si no, va antes (como en la Ficha). */
  recropAfter?: boolean;
  /** Sin la foto actual a un lado: solo el botón (cuando la pantalla ya la muestra en grande, como en Galería). */
  hidePreview?: boolean;
  /** El nombre del campo solo para lectores de pantalla (cuando la pantalla ya lo pone de título). */
  labelHidden?: boolean;
  /** Lo que dice el botón cuando todavía no hay foto (por omisión, "Elegir foto"). */
  chooseText?: string;
};

/** ¿El recorte tiene esta forma? (±3 %, como lo revisa el servidor.) */
const fits = (a: Area, aspect: number | null | undefined) => !!aspect && Math.abs(a.width / a.height - aspect) / aspect <= 0.03;

/** El pedazo de la foto que se ve, en chico. */
function CropPreview({ src, area, natural, aspect }: { src: string; area: Area | null; natural: { width: number; height: number } | null; aspect: number }) {
  const width = aspect > 1.2 ? 150 : aspect < 0.6 ? 64 : 96;
  return (
    <div aria-hidden className="relative shrink-0 overflow-hidden rounded-[12px] bg-tint shadow-[0_0_0_4px_var(--tint)]" style={{ width, aspectRatio: aspect }}>
      {area && natural && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          draggable={false}
          className="absolute max-w-none"
          style={{ width: `${(natural.width / area.width) * 100}%`, left: `${(-area.x / area.width) * 100}%`, top: `${(-area.y / area.height) * 100}%` }}
        />
      )}
    </div>
  );
}

type Reply = { ok: true; data: UploadedPhoto } | { ok: false; message: string };

const STEP = 12;

/** La foto en el recortador: un archivo elegido (`file`) o la que ya estaba (`recrop`). */
type Source = { file: File; url: string; recrop?: undefined } | { file?: undefined; url: string; recrop: Recrop };

/**
 * Elegir foto → acomodarla en una hoja (arrastrar, barra para acercar o flechas) → "Usar así".
 * La anterior se queda si algo falla. En las fotos del equipo, la franja oscura de abajo es donde la tarjeta
 * de la web pone la bio: así se ve que la cara no quede debajo.
 */
export function PhotoPicker({ purpose, aspect, mobileAspect, hint = 'JPG, PNG o WebP. Entre más luz, mejor.', label, currentUrl, onUploaded, disabled, hidePreview, labelHidden, recrop, sheetEyebrow, recropLabel, recropAfter, chooseText = 'Elegir foto' }: Props) {
  const inputId = useId();
  const labelId = `${inputId}-label`;
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const recropRef = useRef<HTMLButtonElement>(null);
  // Al cerrar la hoja, el foco vuelve al botón que la abrió.
  const returnFocus = useRef<HTMLElement | null>(null);
  const uploadingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  // El celular sigue a la computadora (null) hasta que se mueve aparte. `view`: cuál se está moviendo.
  const [mobileArea, setMobileArea] = useState<Area | null>(null);
  const [view, setView] = useState<'com' | 'cel'>('com');
  const [mediaSize, setMediaSize] = useState<MediaSize | null>(null);
  const [cropSize, setCropSize] = useState<Size | null>(null);
  const [status, setStatus] = useState<'idle' | 'uploading'>('idle');
  // `n` cambia en cada error: el aviso se vuelve a montar y se lee de nuevo aunque el texto sea el mismo.
  const [error, setError] = useState<{ text: string; n: number } | null>(null);
  const team = purpose === 'equipo';

  useEffect(() => () => {
    if (source?.file) URL.revokeObjectURL(source.url);
  }, [source]);

  // Si la pantalla se cierra a media subida, se cancela.
  useEffect(() => () => abortRef.current?.abort(), []);

  function showError(text: string) {
    setError((prev) => ({ text, n: (prev?.n ?? 0) + 1 }));
  }

  function close() {
    setArea(null);
    setMobileArea(null);
    setView('com');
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
    setMobileArea(null);
    setView('com');
    returnFocus.current = triggerRef.current;
    setSource({ file, url: URL.createObjectURL(file) });
  }

  /** "Acomodar": abre el recortador con la foto que ya está, sin pedir archivo. */
  function openRecrop() {
    if (!recrop) return;
    setError(null);
    reset();
    setArea(null);
    setMediaSize(null);
    setMobileArea(recrop.mobileArea && fits(recrop.mobileArea, mobileAspect) ? recrop.mobileArea : null);
    setView('com');
    returnFocus.current = recropRef.current;
    setSource({ url: recrop.src, recrop });
  }

  /** "Volver a como estaba": al recorte de ahora si la foto lo tiene; si no, al centro y sin acercar. */
  function reset() {
    const initial = view === 'com' ? initialArea : autoMobile;
    if (initial && mediaSize && cropSize) {
      const r = getInitialCropFromCroppedAreaPixels(initial, mediaSize, 0, cropSize, 1, 3);
      setCrop(r.crop);
      setZoom(r.zoom);
      return;
    }
    setCrop({ x: 0, y: 0 });
    setZoom(1);
  }

  /** Cambia entre la de computadora y la del celular; cada una abre donde se quedó. */
  function switchView(next: 'com' | 'cel') {
    if (next === 'cel' && !mobileArea) setMobileArea(autoMobile);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setView(next);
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
    const how: PhotoChange = source.recrop ? 'acomodada' : 'subida';
    let request: RequestInit;
    if (source.recrop) {
      // El recorte está en píxeles de la imagen cargada (la original o la grande): la misma que recorta el servidor.
      request = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ photoId: source.recrop.photoId, recorte: area, recorteCel: mobileArea, uso: purpose }) };
    } else {
      const body = new FormData();
      body.set('foto', source.file);
      body.set('uso', purpose);
      body.set('recorte', JSON.stringify(area));
      if (mobileArea) body.set('recorteCel', JSON.stringify(mobileArea));
      request = { method: 'POST', body };
    }
    try {
      const res = await fetch(source.recrop ? '/api/fotos/acomodar' : '/api/fotos', { ...request, signal: controller.signal });
      let r: Reply | null = null;
      try {
        r = (await res.json()) as Reply;
      } catch {
        r = null;
      }
      if (!r || typeof r.ok !== 'boolean') {
        // Respuesta que no es nuestra (por ejemplo, una página de error del servidor).
        showError(how === 'acomodada' ? RECROP_FAILED : res.status === 413 ? TOO_BIG : UPLOAD_FAILED);
      } else if (!r.ok) {
        showError(r.message);
      } else {
        onUploaded(r.data, how);
        // Al acomodar, el aviso (con Deshacer) lo da la pantalla.
        if (how === 'subida') toast.success('Listo, la foto se subió.');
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
  // Una foto de antes con otra forma (las 3 de la galería) abre centrada.
  const initialArea = source?.recrop?.initialArea && fits(source.recrop.initialArea, aspect) ? source.recrop.initialArea : undefined;
  const natural = mediaSize ? { width: mediaSize.naturalWidth, height: mediaSize.naturalHeight } : null;
  const autoMobile = mobileAspect && area && natural ? mobileCropFor(area, natural, aspect, mobileAspect) : null;
  const shownAspect = view === 'cel' && mobileAspect ? mobileAspect : aspect;
  const boxWidth = shownAspect < 0.9 ? 300 : shownAspect > 1.2 ? 424 : 340;
  const recropButton = recrop && currentUrl && (
    <Button ref={recropRef} type="button" variant="secondary" aria-label={recropLabel} aria-describedby={labelId} onClick={openRecrop} disabled={disabled}>
      <Crop aria-hidden /> Acomodar
    </Button>
  );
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
          <div className="flex flex-wrap gap-2">
            {!recropAfter && recropButton}
            <Button ref={triggerRef} type="button" variant="secondary" aria-describedby={labelId} onClick={() => inputRef.current?.click()} disabled={disabled}>
              <ImageUp aria-hidden /> {currentUrl ? 'Cambiar foto' : chooseText}
            </Button>
            {recropAfter && recropButton}
          </div>
          <p className="text-base text-muted-foreground">{hint}</p>
        </div>
      </div>
      {!source && errorText}

      <Sheet
        open={!!source}
        onOpenChange={(open) => {
          if (!open && !uploadingRef.current) close();
        }}
        title="Acomodar la foto"
        eyebrow={sheetEyebrow}
        description={
          team
            ? 'Mueve la foto con el dedo o el cursor hasta que su cara quede en la parte clara.'
            : view === 'cel'
              ? 'Así se ve en el celular. Muévela hasta que quede como te gusta; la de computadora no cambia.'
              : 'Mueve la foto con el dedo o el cursor hasta que quede como te gusta.'
        }
        finalFocus={returnFocus}
        footer={
          <>
            <Button type="button" variant="outline" onClick={close} disabled={uploading}>
              Cancelar
            </Button>
            <Button type="button" onClick={upload} disabled={!area} loading={uploading}>
              {uploading ? (source?.recrop ? 'Acomodando…' : 'Subiendo foto…') : error ? 'Reintentar' : 'Usar así'}
            </Button>
          </>
        }
      >
        {source && (
          <div role="group" aria-label={`Acomodar la foto: ${label}`} className="flex flex-col gap-4">
            {source.recrop && !source.recrop.hasOriginal && (
              <p className="text-base text-muted-foreground">Esta foto se subió antes de poder acomodarla: puedes acercarla, pero no alejarla.</p>
            )}
            <div
              className="relative mx-auto w-full overflow-hidden rounded-[24px] bg-ink shadow-[var(--shadow)]"
              style={{
                aspectRatio: shownAspect,
                maxWidth: boxWidth, // respaldo para navegadores sin dvh
                // En el celular el alto manda: así la barra, las flechas y "Usar así" se ven sin bajar.
                width: `min(100%, ${boxWidth}px, calc(${mobileAspect ? 34 : 40}dvh * ${shownAspect}))`,
              }}
            >
              <Cropper
                key={view}
                image={source.url}
                // Al acomodar, abre en el recorte de ahora (si la foto lo guardó); al subir, centrada.
                initialCroppedAreaPixels={view === 'cel' ? (mobileArea ?? undefined) : (area ?? initialArea)}
                crop={crop}
                zoom={zoom}
                aspect={shownAspect}
                objectFit="cover"
                onCropChange={setCrop}
                onZoomChange={setZoom}
                // onCropAreaChange también avisa cuando el recorte cambia desde fuera (botones de flechas, barra de zoom).
                onCropAreaChange={(_, px) => (view === 'cel' ? setMobileArea(px) : setArea(px))}
                setMediaSize={setMediaSize}
                onCropSizeChange={setCropSize}
                zoomWithScroll={false}
                keyboardStep={STEP}
                style={{ cropAreaStyle: { border: 'none', color: 'transparent' } }}
                // El navegador no pudo abrir el archivo (por ejemplo, un texto con nombre .jpg): no hay nada que recortar.
                // Al acomodar, es que la foto guardada no se pudo traer.
                mediaProps={{
                  onError: () => {
                    const recropping = !!source.recrop;
                    close();
                    showError(recropping ? RECROP_FAILED : NOT_A_PHOTO);
                  },
                }}
                cropperProps={{ role: 'group', 'aria-label': 'Recuadro de la foto: usa las flechas del teclado para moverla', 'aria-describedby': labelId }}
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
            {mobileAspect && (
              <div className="flex items-center justify-center gap-4">
                <CropPreview src={source.url} area={view === 'com' ? (mobileArea ?? autoMobile) : area} natural={natural} aspect={view === 'com' ? mobileAspect : aspect} />
                <div className="flex min-w-0 flex-col items-start">
                  <p className="flex items-center gap-2 font-medium">
                    {view === 'com' ? <Smartphone aria-hidden className="size-4" /> : <Monitor aria-hidden className="size-4" />}
                    {view === 'com' ? 'En celular' : 'En computadora'}
                  </p>
                  {view === 'com' && <p className="text-base text-muted-foreground">{mobileArea ? 'La moviste aparte.' : 'Se ajusta sola.'}</p>}
                  <Button type="button" variant="link" disabled={uploading || !area} onClick={() => switchView(view === 'com' ? 'cel' : 'com')}>
                    {view === 'com' ? 'Mover solo el celular' : 'Volver a la de computadora'}
                  </Button>
                  {mobileArea && (
                    <Button
                      type="button"
                      variant="link"
                      disabled={uploading}
                      onClick={() => {
                        setMobileArea(null);
                        if (view === 'cel') switchView('com');
                        setMobileArea(null);
                      }}
                    >
                      Que se ajuste sola
                    </Button>
                  )}
                </div>
              </div>
            )}
            <p aria-live="polite" className="text-center text-base text-muted-foreground empty:hidden">
              {mediaSize ? '' : 'Cargando tu foto…'}
            </p>
            <div className="mx-auto flex w-full max-w-[340px] items-center gap-2">
              <Button type="button" variant="outline" size="icon" aria-label="Alejar" aria-describedby={labelId} onClick={() => setZoom((z) => Math.max(1, +(z - 0.2).toFixed(2)))} disabled={zoom <= 1}>
                <Minus aria-hidden />
              </Button>
              <input
                id={`${inputId}-zoom`}
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                aria-label="Acercar la foto"
                aria-describedby={labelId}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="h-11 min-w-0 flex-1 accent-primary"
              />
              <Button type="button" variant="outline" size="icon" aria-label="Acercar" aria-describedby={labelId} onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(2)))} disabled={zoom >= 3}>
                <Plus aria-hidden />
              </Button>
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
