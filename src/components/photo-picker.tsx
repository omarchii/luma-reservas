'use client';

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crop, Minus, Move, Plus, Undo2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import Cropper, { type Area, getInitialCropFromCroppedAreaPixels, type MediaSize, type Size } from 'react-easy-crop';
import { toast } from 'sonner';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { Notice } from '@/components/kit/notice';
import { Sheet } from '@/components/kit/sheet';
import { LIGA } from '@/components/kit/renglon-dato';
import { Button } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { maxZoomFor, type Focus } from '@/lib/photos/frame';
import { ACCEPTED_TYPES, MAX_UPLOAD_BYTES, NOT_A_PHOTO, RECROP_FAILED, TOO_BIG, UPLOAD_FAILED } from '@/lib/photos/limits';
import type { PhotoPurpose } from '@/lib/photos/service';
import { cn } from '@/lib/utils';

/** `large`, `original` y `crop` sirven para volver a acomodarla (`recrop`). */
export type UploadedPhoto = { id: string; url: string; large: string; original: string | null; crop: Area | null; focus: Focus | null };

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
};

/** Las versiones de una foto (y su recorte) que hacen falta para acomodarla. */
export type PhotoSources = { large: string; original: string | null; crop: Area | null };

/** Arma `recrop` con lo que se sabe de una foto (nada si no hay foto). */
export function recropOf(photoId: string | null, sources: PhotoSources | null | undefined): Recrop | undefined {
  if (!photoId || !sources) return undefined;
  // El recorte se mide sobre la original: sin ella, la grande ya es el recorte entero (abre centrada).
  return { photoId, src: sources.original ?? sources.large, hasOriginal: sources.original !== null, initialArea: sources.original ? sources.crop : null };
}

type Props = {
  purpose: PhotoPurpose;
  /** La forma (ancho entre alto): 3/4 para retrato, 1 para cuadrada… */
  aspect: number;
  /**
   * Una foto de la página: el marco es el de la página y la foto se mueve, se acerca y se aleja dentro de él. Se acerca
   * hasta que lo que se ve mida esto de ancho. `square`: en la página va con las esquinas rectas.
   */
  frame?: { minWidth: number; square: boolean };
  /** Lo que dice debajo de los botones; la pantalla puede poner ahí el error que le llegó por `onError` (D-54). */
  hint?: React.ReactNode;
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
  /**
   * Los dos botones como en Galería (`d-seg-b`, libre-d.css:610-614): en celular uno sobre otro al centro, de 230 y
   * «Acomodar» abajo; en computadora en un renglón al centro, «Acomodar» a la izquierda. Si no, «Acomodar» va antes
   * (como en la Ficha), pegados a la izquierda.
   */
  recropAfter?: boolean;
  /** Sin la foto actual a un lado: solo el botón (cuando la pantalla ya la muestra en grande, como en Galería). */
  hidePreview?: boolean;
  /** El nombre del campo solo para lectores de pantalla (cuando la pantalla ya lo pone de título). */
  labelHidden?: boolean;
  /** Lo que dice el botón cuando todavía no hay foto (por omisión, "Elegir foto"). */
  chooseText?: string;
  /** Lo que dice el botón cuando ya hay foto (por omisión, "Cambiar foto"). */
  changeText?: string;
  /**
   * El recortador se pinta aquí mismo, en lugar de los botones, y no en una hoja: Galería en computadora, con la
   * columna. Por omisión, en la hoja de hoy.
   */
  enLinea?: boolean;
  /** Avisa cuando el recortador se abre o se cierra, para que quien lo usa cambie lo de alrededor. */
  onRecortando?: (abierto: boolean) => void;
  /** Sin el aviso «Listo, la foto se subió.»: la pantalla da el suyo al guardarla (Galería guarda al elegir). */
  sinAvisoAlSubir?: boolean;
  /**
   * Con él, el error de fuera del recortador (foto muy chica, archivo pesado, no es foto, sin internet) no se pinta
   * aquí: se le pasa a la pantalla para que tome el lugar de su renglón de apoyo (D-54). `vez` cambia en cada error,
   * para volver a anunciarlo aunque diga lo mismo. Dentro del recortador va en tierra (`Notice`) y sin la ayuda.
   */
  onError?: (texto: string | null, vez: number) => void;
  /** Cómo se ve el botón de elegir (por omisión, secundario). Galería lo lleva principal, como el dibujo. */
  changeVariant?: 'default' | 'secondary';
  /** En un renglón: solo la liga «Cambiar», sin la foto, el nombre ni la frase de abajo. */
  compact?: boolean;
};

/** ¿El recorte tiene esta forma? (±3 %, como lo revisa el servidor.) */
const fits = (a: Area, aspect: number | null | undefined) => !!aspect && Math.abs(a.width / a.height - aspect) / aspect <= 0.03;

type Reply = { ok: true; data: UploadedPhoto } | { ok: false; message: string };

const STEP = 12;

/** La foto en el recortador: un archivo elegido (`file`) o la que ya estaba (`recrop`). */
type Source = { file: File; url: string; recrop?: undefined } | { file?: undefined; url: string; recrop: Recrop };

/**
 * Elegir foto → acomodarla en una hoja (arrastrar, barra para acercar o flechas) → "Usar así".
 * La anterior se queda si algo falla. En las fotos del equipo, la franja oscura de abajo es donde la tarjeta
 * de la web pone la presentación: así se ve que la cara no quede debajo.
 */
export function PhotoPicker({ purpose, aspect, frame, hint = 'JPG, PNG o WebP. Entre más luz, mejor.', label, currentUrl, onUploaded, disabled, hidePreview, labelHidden, recrop, sheetEyebrow, recropLabel, recropAfter, chooseText = 'Elegir foto', changeText, enLinea, onRecortando, sinAvisoAlSubir, onError, changeVariant = 'secondary', compact }: Props) {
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

  // Quien lo usa cambia lo de alrededor mientras se recorta. La limpieza cubre que se desmonte a medio acomodar
  // (cambiar de foto, o pasar de la columna a la hoja): lo que se estaba acomodando se pierde sin guardar.
  const abierto = !!source;
  useEffect(() => {
    onRecortando?.(abierto);
    return () => onRecortando?.(false);
  }, [abierto, onRecortando]);

  // El error de fuera del recortador, a la pantalla (con `onError`); con el recortador abierto, lo pinta él.
  useEffect(() => {
    onError?.(error && !abierto ? error.text : null, error?.n ?? 0);
  }, [error, abierto, onError]);

  // En línea no hay hoja que lleve el foco: al abrirse va al recortador; al cerrarse, al botón que lo abrió (que se
  // vuelve a pintar al cerrarse, por eso se busca por su ref y no por el elemento guardado). Si al cerrarse el botón
  // está apagado (la pantalla guarda la foto), espera a que se prenda.
  const recortadorRef = useRef<HTMLDivElement>(null);
  const abrioCon = useRef<'elegir' | 'acomodar'>('elegir');
  const devolverFoco = useRef(false);
  useEffect(() => {
    if (!enLinea) return;
    if (abierto) {
      recortadorRef.current?.focus();
      devolverFoco.current = true;
      return;
    }
    if (!devolverFoco.current || disabled) return;
    devolverFoco.current = false;
    (abrioCon.current === 'acomodar' ? (recropRef.current ?? triggerRef.current) : triggerRef.current)?.focus();
  }, [abierto, enLinea, disabled]);

  function showError(text: string) {
    setError((prev) => ({ text, n: (prev?.n ?? 0) + 1 }));
    // En un renglón (`compact`) no hay lugar para el error debajo del botón: sin `onError` ni la hoja abierta, sale en el aviso.
    if (compact && !onError && !source) toast.error(text);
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
    returnFocus.current = triggerRef.current;
    abrioCon.current = 'elegir';
    setSource({ file, url: URL.createObjectURL(file) });
  }

  /** "Acomodar": abre el recortador con la foto que ya está, sin pedir archivo. */
  function openRecrop() {
    if (!recrop) return;
    setError(null);
    reset();
    setArea(null);
    setMediaSize(null);
    returnFocus.current = recropRef.current;
    abrioCon.current = 'acomodar';
    setSource({ url: recrop.src, recrop });
  }

  /** "Volver a como estaba": al recorte de ahora si la foto lo tiene; si no, al centro y sin acercar. */
  function reset() {
    if (initialArea && mediaSize && cropSize) {
      const r = getInitialCropFromCroppedAreaPixels(initialArea, mediaSize, 0, cropSize, 1, maxZoom);
      setCrop(r.crop);
      setZoom(r.zoom);
      return;
    }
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
    const how: PhotoChange = source.recrop ? 'acomodada' : 'subida';
    let request: RequestInit;
    if (source.recrop) {
      // El recorte está en píxeles de la imagen cargada (la original o la grande): la misma que recorta el servidor.
      request = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ photoId: source.recrop.photoId, recorte: area, uso: purpose }) };
    } else {
      const body = new FormData();
      body.set('foto', source.file);
      body.set('uso', purpose);
      body.set('recorte', JSON.stringify(area));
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
        if (how === 'subida' && !sinAvisoAlSubir) toast.success('Listo, la foto se subió.');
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
  const maxZoom = frame && mediaSize ? maxZoomFor({ width: mediaSize.naturalWidth, height: mediaSize.naturalHeight }, aspect, frame.minWidth) : 3;
  const boxWidth = aspect < 0.9 ? 300 : aspect > 1.2 ? 424 : 340;
  const recropButton = recrop && currentUrl && (
    <Button ref={recropRef} type="button" variant="secondary" aria-label={recropLabel} aria-describedby={labelId} onClick={openRecrop} disabled={disabled}>
      <Crop aria-hidden /> Acomodar
    </Button>
  );
  // En tierra con su ícono (decisión 13).
  const errorText = error && (
    <div key={error.n} role="alert">
      <Notice tone="err">{error.text}</Notice>
    </div>
  );
  const descripcion = team
    ? 'Mueve la foto con el dedo o el cursor hasta que su cara quede en la parte clara.'
    : frame
      ? 'Muévela, acércala o aléjala dentro de su marco.'
      : 'Mueve la foto con el dedo o el cursor hasta que quede como te gusta.';
  const textoUsar = uploading ? (source?.recrop ? 'Acomodando…' : 'Subiendo foto…') : error ? 'Reintentar' : 'Usar así';
  /**
   * Cancelar y «Usar así». En línea, al acomodar la que ya está, dice lo del dibujo: «Guardar» y «Dejarla como estaba». En la
   * hoja (`enHoja`), solo «Usar así»: se sale con la ✕ (D-69; crítica 1, 2026-12-15).
   */
  const pie = (enHoja = false) => {
    const acomodando = enLinea && !!source?.recrop;
    const cancelar = (
      <Button type="button" variant="outline" onClick={close} disabled={uploading}>
        {acomodando ? 'Dejarla como estaba' : 'Cancelar'}
      </Button>
    );
    const usar = (
      <Button type="button" onClick={upload} disabled={!area} loading={uploading}>
        {acomodando && !uploading && !error ? 'Guardar' : textoUsar}
      </Button>
    );
    return (
      <>
        {enHoja ? null : cancelar}
        {usar}
      </>
    );
  };
  /** El recortador: la foto en su marco, la barra para acercar, las flechas, «Volver a como estaba» y el error. */
  const recortador = () =>
    source && (
      <div
        ref={recortadorRef}
        tabIndex={-1}
        role="group"
        aria-label={`Acomodar la foto: ${label}`}
        className="flex flex-col gap-4 outline-none"
      >
        {source.recrop && !source.recrop.hasOriginal && (
          <p className="text-base text-muted-foreground">Esta foto se subió antes de poder acomodarla: puedes acercarla, pero no alejarla.</p>
        )}
        <div
          className={cn('relative mx-auto w-full overflow-hidden bg-ink shadow-[var(--shadow)]', !frame?.square && 'rounded-[24px]')}
          style={{
            aspectRatio: aspect,
            maxWidth: boxWidth, // respaldo para navegadores sin dvh
            // En el celular el alto manda: así la barra, las flechas y "Usar así" se ven sin bajar.
            width: `min(100%, ${boxWidth}px, calc(40dvh * ${aspect}))`,
          }}
        >
          <Cropper
            image={source.url}
            // Al acomodar, abre en el recorte de ahora (si la foto lo guardó); al subir, centrada.
            initialCroppedAreaPixels={initialArea}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            maxZoom={maxZoom}
            objectFit="cover"
            onCropChange={setCrop}
            onZoomChange={setZoom}
            // onCropAreaChange también avisa cuando el recorte cambia desde fuera (botones de flechas, barra de zoom).
            // Si se vuelve a medir antes de que llegue la foto, avisa un recorte y un tamaño de 0: no cuentan, y «Usar así»
            // sigue apagado con «Cargando tu foto…».
            onCropAreaChange={(_, px) => {
              if (px.width > 0 && px.height > 0) setArea(px);
            }}
            setMediaSize={(m) => {
              if (m.naturalWidth > 0 && m.naturalHeight > 0) setMediaSize(m);
            }}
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
            // El degradado de abajo de la tarjeta en la web (ConoceAlEquipo.astro): ahí va la presentación, encima de la foto.
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[34%] items-end bg-[linear-gradient(to_top,rgba(44,44,44,.9)_0%,rgba(44,44,44,.7)_50%,transparent_100%)] px-[18px] pb-4 text-white"
            >
              <span className="border-b border-dashed border-white/70 pb-[3px] font-heading text-[17px] opacity-90">Aquí va su presentación</span>
            </div>
          )}
        </div>
        {frame && <p className="text-center text-base text-muted-foreground">El marco cambia un poco de forma en cada pantalla: deja lo importante al centro.</p>}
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
            max={maxZoom}
            disabled={maxZoom <= 1}
            step={0.05}
            value={zoom}
            aria-label="Acercar la foto"
            aria-describedby={labelId}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="h-11 min-w-0 flex-1 accent-primary"
          />
          <Button type="button" variant="outline" size="icon" aria-label="Acercar" aria-describedby={labelId} onClick={() => setZoom((z) => Math.min(maxZoom, +(z + 0.2).toFixed(2)))} disabled={zoom >= maxZoom}>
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
    );
  const enColumna = enLinea && !!source;

  return (
    <div className="flex flex-col gap-3" role="group" aria-labelledby={labelId}>
      <span id={labelId} className={cn('font-medium', (hidePreview || labelHidden) && 'sr-only')}>
        {label}
      </span>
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
      {enColumna ? (
        // En línea no hay hoja que cierre con Escape: lo hace este bloque, también sobre sus botones (lo que se acomodaba
        // se pierde, como al cerrar la hoja).
        <div className="rise flex flex-col gap-4" onKeyDown={(e) => e.key === 'Escape' && !uploadingRef.current && close()}>
          {recortador()}
          {/* Sin hoja no hay `description`: va como renglón de apoyo, como el `b1-pie` del dibujo (ícono tierra, 14). Con error, el error va solo (D-54). */}
          {!error && (
            <p className="flex items-start gap-2 text-[0.875rem] text-muted-ink">
              <Move aria-hidden className="mt-0.5 size-4 shrink-0 text-em" /> {descripcion}
            </p>
          )}
          {/* Lado a lado, el principal a la derecha (`d-seg-b` en computadora, libre-d.css:613); en el HTML, en el orden en que se ven. */}
          <div className="flex flex-wrap justify-center gap-3">{pie()}</div>
        </div>
      ) : (
        <>
          {/* La foto y, a su derecha, el botón con su renglón (`b5-fo`, p5-linea.css:90-93: en fila, gap 18). */}
          <div className="flex flex-wrap items-center gap-[1.125rem]">
            {!hidePreview &&
              (aspect === 1 ? (
                <div className="aspect-square w-26 shrink-0 overflow-hidden rounded-[var(--r-m)] bg-arena">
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
            <div className={cn('flex flex-col items-start gap-2', !hidePreview && 'min-w-0 flex-1 basis-40', recropAfter && 'w-full items-stretch')}>
              <div
                className={
                  recropAfter
                    ? 'flex flex-col items-center gap-2.5 lg:flex-row-reverse lg:flex-wrap lg:justify-center lg:gap-3 max-lg:[&>button]:min-w-[14.375rem]'
                    : 'flex flex-wrap gap-2'
                }
              >
                {!recropAfter && recropButton}
                {compact ? (
                  <button ref={triggerRef} type="button" className={LIGA} aria-label={`Cambiar ${label.toLowerCase()}`} onClick={() => inputRef.current?.click()} disabled={disabled}>
                    Cambiar
                  </button>
                ) : (
                  <Button ref={triggerRef} type="button" variant={changeVariant} aria-describedby={labelId} onClick={() => inputRef.current?.click()} disabled={disabled}>
                    {currentUrl ? (changeText ?? 'Cambiar foto') : chooseText}
                  </Button>
                )}
                {recropAfter && recropButton}
              </div>
              {hint && !compact && <div className="text-sm text-muted-ink">{hint}</div>}
            </div>
          </div>
          {!source && !onError && !compact && errorText}
        </>
      )}

      {!enLinea && (
        <Sheet
          open={!!source}
          onOpenChange={(open) => {
            if (!open && !uploadingRef.current) close();
          }}
          title="Acomodar la foto"
          eyebrow={sheetEyebrow}
          description={descripcion}
          finalFocus={returnFocus}
          // Con ✕ y sin «Cancelar», también con error al subir; mientras sube, sin ✕ y no se cierra (D-69; crítica 1,
          // 2026-12-15). Cerrarla es lo que hacía «Cancelar».
          sinSalida={!uploading}
          footer={pie(true)}
        >
          {recortador()}
        </Sheet>
      )}
    </div>
  );
}
