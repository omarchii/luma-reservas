'use client';

/* eslint-disable @next/next/no-img-element */
import { ImageIcon, ImagePlus } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConflictNotice } from '@/components/conflict-notice';
import { Arco } from '@/components/kit/arco';
import { ConLado, SiHayLado } from '@/components/kit/con-lado';
import { Entra } from '@/components/kit/entra';
import { Notice } from '@/components/kit/notice';
import { Pista } from '@/components/kit/pista';
import { Sheet } from '@/components/kit/sheet';
import { PhotoPicker, type PhotoChange, type PhotoSources, type UploadedPhoto, recropOf } from '@/components/photo-picker';
import { useListoPublicar } from '@/components/publish/use-listo-publicar';
import { Button } from '@/components/ui/button';
import { FlashLayer } from '@/components/web-preview/web-scope';
import { NETWORK_ERROR } from '@/lib/messages';
import { GALLERY_PAGES, type GalleryPage } from '@/lib/gallery/slots';
import { focusPosition, type Focus } from '@/lib/photos/frame';
import type { PhotoPurpose } from '@/lib/photos/service';
import { cn } from '@/lib/utils';
import { getGallerySlotAction, saveGallerySlotAction } from './actions';

type Slot = {
  slot: number;
  label: string;
  page: GalleryPage;
  aspect: number;
  minWidth: number;
  /** En la página va con las esquinas rectas. */
  square: boolean;
  purpose: PhotoPurpose;
  photoId: string | null;
  photoUrl: string | null;
  /** Qué parte de la foto queda a la vista en su marco. */
  focus: Focus | null;
  /** Las versiones de la foto guardada que usa "Acomodar". */
  photoSources: PhotoSources | null;
  /** La descripción guardada del lugar: no se ve ni se cambia aquí, pero se manda igual al guardar la foto. */
  alt: string;
  version: number | null;
};
/** La foto y cómo va en su marco. */
type Urls = { url: string | null; focus: Focus | null };
type Values = { photoId: string | null; alt: string };
/** Lo guardado de cada lugar: aquí no hay nada sin guardar (elegir o acomodar una foto la guarda al momento). */
type SlotState = { saved: Values; version: number | null; photo: Urls };

const pageLabel = (p: GalleryPage) => GALLERY_PAGES.find((x) => x.key === p)!.label;

/**
 * Las fotos de la página, una página a la vez en la pista. El plano (el acomodo de la web, con las fotos de verdad)
 * es el selector: al tocar una foto se ve en grande con «Elegir otra foto» y «Acomodar», en la columna de la derecha
 * si cabe y en una hoja si no. Elegir o acomodar una foto la guarda al momento y sale el «Listo» con «Publicar».
 */
export function GalleryEditor({ slots, cabeza }: { slots: Slot[]; /** El título y la nota de lo que falta publicar: van dentro de la columna izquierda. */ cabeza: React.ReactNode }) {
  const [state, setState] = useState<Record<number, SlotState>>(() =>
    Object.fromEntries(slots.map((s) => [s.slot, { saved: { photoId: s.photoId, alt: s.alt }, version: s.version, photo: { url: s.photoUrl, focus: s.focus } }])),
  );
  // Lo que "Acomodar" necesita de cada foto que pasó por aquí (las guardadas, las subidas y las acomodadas).
  const [sources, setSources] = useState<Record<string, PhotoSources>>(() =>
    Object.fromEntries(slots.flatMap((s) => (s.photoId && s.photoSources ? [[s.photoId, s.photoSources]] : []))),
  );
  const remember = (id: string, src: PhotoSources) => setSources((m) => (m[id] ? m : { ...m, [id]: src }));
  // Lo último de cada espacio, para no mandar una versión vieja si llegó un cambio antes de volver a pintar.
  const latest = useRef(state);
  function patch(n: number, fn: (s: SlotState) => SlotState) {
    latest.current = { ...latest.current, [n]: fn(latest.current[n]) };
    setState(latest.current);
  }

  const [page, setPage] = useState<GalleryPage>(slots[0]?.page ?? 'inicio');
  // Nada elegido al llegar ni al cambiar de página.
  const [selected, setSelected] = useState<number | null>(null);
  const [flash, setFlash] = useState<Record<number, number>>({});
  const listo = useListoPublicar();
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState<{ slot: number; message: string } | null>(null);
  /** La foto que chocó con un cambio de otra persona: «Guardar lo mío» la vuelve a mandar. */
  const [choque, setChoque] = useState<{ slot: number; photoId: string; photo: Urls; how: PhotoChange } | null>(null);
  // En la columna, «Acomodar» se pinta ahí mismo y cambia el antetítulo (duda 12); en la hoja, abre la de PhotoPicker encima.
  const [recortando, setRecortando] = useState(false);

  /** Elegir o acomodar una foto la guarda al momento (dibujo: subiendo → listo, acomodar → acomodada). La descripción del lugar no cambia. */
  async function guardarFoto(n: number, photoId: string, photo: Urls, how: PhotoChange, force = false) {
    const s = latest.current[n];
    const label = slots.find((x) => x.slot === n)!.label;
    setSaving(n);
    setError((e) => (e?.slot === n ? null : e));
    try {
      const r = await saveGallerySlotAction(n, { photoId, alt: s.saved.alt }, s.version, force);
      if (r.ok) {
        patch(n, (x) => ({ ...x, saved: r.data.value, version: r.data.version, photo }));
        setChoque((c) => (c?.slot === n ? null : c));
        setFlash((f) => ({ ...f, [n]: (f[n] ?? 0) + 1 }));
        listo(how === 'acomodada' ? `Listo. Acomodaste la foto de «${label}».` : `Listo. Cambiaste la foto de «${label}».`);
        return;
      }
      if (r.code === 'conflict') setChoque({ slot: n, photoId, photo, how });
      else setError({ slot: n, message: r.message });
    } catch {
      setError({ slot: n, message: NETWORK_ERROR });
    } finally {
      // Solo lo de esta foto: si mientras tanto se guardaba otra, lo suyo se queda.
      setSaving((x) => (x === n ? null : x));
    }
  }

  /** «Ver lo nuevo» del choque: trae lo que guardó la otra persona en ese lugar. */
  async function loadLatest() {
    if (!choque) return;
    const n = choque.slot;
    setSaving(n);
    try {
      const r = await getGallerySlotAction(n);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      if (r.data.photo) remember(r.data.photo.id, { large: r.data.photo.large, original: r.data.photo.original, crop: r.data.photo.crop });
      patch(n, () => ({
        saved: { photoId: r.data.photoId, alt: r.data.alt },
        version: r.data.version,
        photo: { url: r.data.photo?.small ?? null, focus: r.data.photo?.focus ?? null },
      }));
      setFlash((f) => ({ ...f, [n]: (f[n] ?? 0) + 1 }));
      setChoque((c) => (c?.slot === n ? null : c));
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setSaving((x) => (x === n ? null : x));
    }
  }

  const tile = (slot: number, className?: string) => {
    const def = slots.find((x) => x.slot === slot);
    const st = state[slot];
    if (!def || !st) return null;
    // Al tocar una foto el foco se queda en ella (botón con aria-pressed): la columna o la hoja la muestra. Salida del
    // plan, que ponía el foco en el título de la columna; así se sigue con Tab por el plano sin saltos.
    return <Tile key={slot} def={def} photo={st.photo} on={slot === selected} flashKey={flash[slot]} className={className} onSelect={() => setSelected(slot)} />;
  };

  const def = selected === null ? null : slots.find((s) => s.slot === selected)!;
  const detalle = (enLinea: boolean) =>
    def && (
      // key: cada foto estrena su selector (lo que se acomodaba de otra se pierde sin guardar, como al cerrar la hoja).
      <Detalle
        key={def.slot}
        def={def}
        st={state[def.slot]}
        sources={sources}
        busy={saving === def.slot}
        error={error?.slot === def.slot ? error.message : null}
        choque={choque?.slot === def.slot}
        enLinea={enLinea}
        recortando={recortando}
        onRecortando={setRecortando}
        onPhoto={(p, how) => {
          remember(p.id, { large: p.large, original: p.original, crop: p.crop });
          void guardarFoto(def.slot, p.id, { url: p.url, focus: p.focus }, how);
        }}
        onReload={() => void loadLatest()}
        onForce={() => choque && void guardarFoto(choque.slot, choque.photoId, choque.photo, choque.how, true)}
      />
    );

  return (
    <ConLado
      ladoLabel="La foto elegida"
      enAngosto="no"
      corte="bajo"
      lado={
        def ? (
          <>
            <div>
              <p className="font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">{recortando ? 'Acomodar la foto de' : 'La foto de'}</p>
              <h2 className="mt-1.5 text-[1.625rem] leading-[1.15]">{def.label}</h2>
            </div>
            <SiHayLado hay>{detalle(true)}</SiHayLado>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 py-14 text-center">
            <Arco icon={<ImageIcon />} />
            <h2 className="text-2xl">Toca una foto</h2>
          </div>
        )
      }
    >
      {cabeza}
      {/* Angosta (< 46rem de contenedor; dibujo: d-main ≤ 820), la pista a todo lo ancho y con menos relleno (p5-v2.css:165 y 173):
          a 1024 con la columna le quedan 316 px, a 736 unos 276 y a 390 con la letra «más grande», 330. Ahí el relleno mínimo de cada
          opción es de 2: como crecen para llenar la pista, donde sobra lugar se ven igual que con los 8 del dibujo, y donde no, caben. */}
      <Pista
        label="Página"
        className="self-stretch @min-[46rem]:self-start @max-[46rem]:*:px-0.5!"
        options={GALLERY_PAGES.map((p) => ({ value: p.key, label: p.label }))}
        value={page}
        onChange={(p) => {
          setPage(p);
          setSelected(null);
        }}
      />
      {/* El plano: relleno 16, radio 24 (`rounded-card`; aquí `rounded-3xl` mide 33,6 px), hueso, 10 entre fotos (p5-linea.css:363).
          key={page}: al cambiar de página las fotos vuelven a entrar una tras otra. */}
      <section key={page} aria-label={`Las fotos de ${pageLabel(page)}`} className="@container/plano flex flex-col gap-2.5 rounded-card bg-hueso p-4">
        <PageMap page={page} tile={tile} />
      </section>
      <SiHayLado hay={false}>
        <Sheet
          open={!!def}
          onOpenChange={(o) => !o && setSelected(null)}
          eyebrow={def ? `En la página de ${pageLabel(def.page)}` : undefined}
          title={def?.label ?? ''}
          icon={<ImageIcon className="size-6" />}
          footer={
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Cerrar
            </Button>
          }
        >
          {detalle(false)}
        </Sheet>
      </SiHayLado>
    </ConLado>
  );
}

/** Lo de la foto elegida: en la columna de la derecha (cuando la hay) o en una hoja (cuando no). */
function Detalle({
  def,
  st,
  sources,
  busy,
  error,
  choque,
  enLinea,
  recortando,
  onRecortando,
  onPhoto,
  onReload,
  onForce,
}: {
  def: Slot;
  st: SlotState;
  sources: Record<string, PhotoSources>;
  busy: boolean;
  error: string | null;
  choque: boolean;
  /** En la columna: «Acomodar» se pinta aquí (duda 12). En la hoja, `false`. */
  enLinea: boolean;
  recortando: boolean;
  onRecortando: (abierto: boolean) => void;
  onPhoto: (p: UploadedPhoto, how: PhotoChange) => void;
  onReload: () => void;
  onForce: () => void;
}) {
  // El error del selector (foto muy chica, pesada, no es foto, sin internet) toma el lugar del renglón de apoyo (D-54; dibujo `chica` y `error`, p5-v2.js:180).
  const [fotoError, setFotoError] = useState<{ texto: string; vez: number } | null>(null);
  const onError = useCallback((texto: string | null, vez: number) => setFotoError(texto ? { texto, vez } : null), []);
  return (
    <div className="flex flex-col gap-3.5">
      {/* Mientras se acomoda en la columna, el recortador toma el lugar de la foto grande y del renglón de apoyo (dibujo, estado `acomodar`). */}
      {!(enLinea && recortando) && (
        <>
          {/* 230 en celular y 280 en computadora, radio 16 (p5-linea.css:119-120, p5-v2.css:151); aparece al cambiar (p5-v2.css:266). */}
          <span aria-hidden className={cn('block h-[14.375rem] overflow-hidden bg-arena lg:h-[17.5rem]', !def.square && 'rounded-[1rem]')}>
            {st.photo.url && (
              <img
                key={st.photo.url}
                src={st.photo.url}
                alt=""
                style={{ objectPosition: focusPosition(st.photo.focus) }}
                className="size-full animate-in object-cover duration-250 ease-ui fade-in"
              />
            )}
          </span>
          {/* El error va solo (D-54): toma el lugar del renglón de apoyo. */}
          {choque ? (
            <ConflictNotice busy={busy} onReload={onReload} onForce={onForce} />
          ) : error ? (
            <div role="alert">
              <Notice tone="err">{error}</Notice>
            </div>
          ) : fotoError ? (
            <div key={fotoError.vez} role="alert">
              <Notice tone="err">{fotoError.texto}</Notice>
            </div>
          ) : (
            <p className="flex items-center gap-2 text-[0.875rem] text-muted-ink">
              <ImageIcon aria-hidden className="size-4 shrink-0 text-em" />
              De {def.minWidth.toLocaleString('es-MX')} puntos de ancho o más. JPG, PNG o WebP.
            </p>
          )}
        </>
      )}
      <PhotoPicker
        purpose={def.purpose}
        aspect={def.aspect}
        frame={{ minWidth: def.minWidth, square: def.square }}
        label={def.label}
        labelHidden
        hidePreview
        hint=""
        changeText="Elegir otra foto"
        changeVariant="default"
        currentUrl={st.photo.url}
        disabled={busy}
        recrop={recropOf(st.saved.photoId, st.saved.photoId ? sources[st.saved.photoId] : null)}
        sheetEyebrow={def.label}
        recropLabel={`Acomodar ${def.label}`}
        recropAfter
        enLinea={enLinea}
        onRecortando={onRecortando}
        sinAvisoAlSubir
        onError={onError}
        onUploaded={onPhoto}
      />
    </div>
  );
}

/** Una foto en el acomodo de la página, en su marco. */
function Tile({ def, photo, on, flashKey, className, onSelect }: { def: Slot; photo: Urls; on: boolean; flashKey: number | undefined; className?: string; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={def.label}
      onClick={onSelect}
      style={{ aspectRatio: def.aspect }}
      className={cn(
        // `container-type: size`: lo del hueco vacío se quita según lo que mide el hueco (su alto lo da `aspectRatio`).
        'group relative block w-full min-w-0 overflow-hidden bg-arena text-left outline-none [container-type:size]',
        // Radio 16, rectas las de lado a lado (p5-v2.css:151-152); al apretar se hunde (p5-v2.css:271-272).
        !def.square && 'rounded-[1rem]',
        'transition-transform duration-[160ms] ease-ui active:scale-[.98] motion-reduce:transition-none motion-reduce:active:scale-100',
        'focus-visible:ring-2 focus-visible:ring-[var(--em)] focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        // La elegida: anillo tierra de 3 por dentro, que se enciende en .2 s (p5-v2.css:154-155).
        "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_3px_var(--em)] after:opacity-0 after:transition-opacity after:duration-200 after:ease-ui after:content-[''] motion-reduce:after:transition-none",
        on && 'z-1 after:opacity-100',
        className,
      )}
    >
      {photo.url ? (
        // Al pasar el ratón la foto se acerca a 1,05 en .25 s (p5-v2.css:281-282).
        <img
          src={photo.url}
          alt=""
          draggable={false}
          style={{ objectPosition: focusPosition(photo.focus) }}
          className="absolute inset-0 size-full object-cover transition-transform duration-250 ease-ui group-hover:scale-[1.05] motion-reduce:transition-none"
        />
      ) : (
        // En un hueco bajo (menos de 88) se quita el ícono, para que el nombre quepa entero (DESIGN_RULES §6). Letra de 14 (p5-linea.css:364).
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-[inherit] border-2 border-dashed border-[var(--field)] p-1.5 text-center">
          <ImagePlus aria-hidden className="size-6 shrink-0 [@container_(max-height:5.5rem)]:hidden" />
          <b className="text-[0.875rem] leading-tight font-medium">{def.label}</b>
        </span>
      )}
      <FlashLayer on={!!flashKey} flashKey={flashKey ?? 0} />
      {/* Su nombre: solo la elegida, al pasar el ratón o con el foco (p5-v2.css:156-157). */}
      {photo.url && (
        <small
          aria-hidden
          data-on={on || undefined}
          className="absolute bottom-2 left-2 z-1 max-w-[calc(100%-1rem)] translate-y-1 truncate rounded-full bg-white/94 px-2.5 py-1 text-xs leading-[1.3] font-medium text-ink opacity-0 transition-[opacity,translate] duration-200 ease-ui group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 data-[on]:translate-y-0 data-[on]:opacity-100 motion-reduce:transition-none"
        >
          {def.label}
        </small>
      )}
    </button>
  );
}

/** Los textos de la página, solo para ubicarse. */
function Lines() {
  return (
    <div aria-hidden className="flex flex-col justify-center gap-2 py-1">
      <span className="h-4 w-3/5 rounded-full bg-ink/20" />
      <span className="h-2 rounded-full bg-ink/10" />
      <span className="h-2 w-3/4 rounded-full bg-ink/10" />
    </div>
  );
}

/** Las fotos altas (3:4) van al centro y no llenan su columna: 70 % en angosto, 74 % con dos columnas (p5-v2.css:159,162). */
const ALTA = 'mx-auto w-[70%] @min-[22rem]/plano:w-[74%]';

/**
 * El acomodo de cada página, el mismo de la web. Se acomoda por el ancho del plano, no por el de la ventana: con la
 * columna a 1024 mide lo de un celular y va como en celular (p5-v2.css:165). Cada renglón entra uno tras otro (p5-v2.css:239-244).
 */
function PageMap({ page, tile }: { page: GalleryPage; tile: (slot: number, className?: string) => React.ReactNode }) {
  const row = 'grid gap-2.5 @min-[22rem]/plano:grid-cols-2 @min-[22rem]/plano:items-center';
  if (page === 'inicio')
    return (
      <>
        <Entra i={0} className={row}>
          {tile(4)}
          <Lines />
        </Entra>
        <Entra i={1} className={row}>
          {tile(5, ALTA)}
          <Lines />
        </Entra>
        <Entra i={2} className="mx-auto grid w-full max-w-[560px] grid-cols-2 gap-2.5">
          {tile(1, 'row-span-2 aspect-auto! h-full')}
          {tile(2)}
          {tile(3)}
        </Entra>
        <Entra i={3}>{tile(6)}</Entra>
      </>
    );
  if (page === 'clases')
    return (
      <>
        <Entra i={0}>
          <Lines />
        </Entra>
        <Entra i={1}>{tile(7)}</Entra>
        <Entra i={2} className={row}>
          {tile(8, ALTA)}
          <Lines />
        </Entra>
      </>
    );
  if (page === 'nosotras')
    return (
      <>
        <Entra i={0}>
          <Lines />
        </Entra>
        <Entra i={1}>{tile(9)}</Entra>
        <Entra i={2} className={row}>
          <div className="relative pr-3 pb-6">
            {/* Vacía, su nombre va arriba: la foto chica tapa la esquina de abajo. */}
            {tile(10, '[&>span]:justify-start [&>span]:pt-4')}
            <div className="absolute right-0 bottom-0 w-[45%]">{tile(11, 'shadow-[0_0_0_4px_var(--hueso)]')}</div>
          </div>
          <Lines />
        </Entra>
        <Entra i={3}>{tile(12)}</Entra>
      </>
    );
  return (
    <Entra i={0} className={row}>
      <Lines />
      {tile(13, ALTA)}
    </Entra>
  );
}
