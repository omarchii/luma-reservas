'use client';

/* eslint-disable @next/next/no-img-element */
import { ImagePlus, Info, Monitor, Smartphone, Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConflictNotice } from '@/components/conflict-notice';
import { Notice } from '@/components/kit/notice';
import { LimitedField, isFormOverLimit } from '@/components/limited-field';
import { PhotoPicker, type PhotoSources, recropOf } from '@/components/photo-picker';
import { Segmented } from '@/components/kit/segmented';
import { dismissUndo, showUndo } from '@/components/kit/undo-toast';
import { useSaveBar } from '@/components/shell/save-bar-context';
import { Card } from '@/components/ui/card';
import { FlashLayer } from '@/components/web-preview/web-scope';
import { DESKTOP_MQ } from '@/lib/breakpoints';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { NETWORK_ERROR, SAVE_FAILED, SAVED_FOR_PUBLISH } from '@/lib/messages';
import { GALLERY_PAGES, type GalleryPage } from '@/lib/gallery/slots';
import type { PhotoPurpose } from '@/lib/photos/service';
import { cn } from '@/lib/utils';
import { getGallerySlotAction, saveGallerySlotAction } from './actions';

type Slot = {
  slot: number;
  label: string;
  page: GalleryPage;
  aspect: number;
  /** Su forma en el celular, si ahí es otra. */
  mobile: number | null;
  minWidth: number;
  purpose: PhotoPurpose;
  photoId: string | null;
  photoUrl: string | null;
  mobileUrl: string | null;
  /** Las versiones de la foto guardada que usa "Acomodar". */
  photoSources: PhotoSources | null;
  alt: string;
  version: number | null;
  /** Descripción que se ofrece con "Usar sugerencia" cuando está vacía. */
  suggestion: string;
};
/** Las direcciones de la foto: la de computadora y, donde cambia de forma, la del celular. */
type Urls = { url: string | null; mobile: string | null };
type Values = { photoId: string | null; alt: string };
type SlotState = { value: Values; saved: Values; version: number | null; photo: Urls; savedPhoto: Urls };
type SlotError = { slot: number; field: 'photoId' | 'alt' | null; message: string };

const pageLabel = (p: GalleryPage) => GALLERY_PAGES.find((x) => x.key === p)!.label;
const urlsOf = (s: Slot): Urls => ({ url: s.photoUrl, mobile: s.mobileUrl });
const isDirty = (s: SlotState) => s.value.photoId !== s.saved.photoId || s.value.alt !== s.saved.alt;

/**
 * Las fotos de la página, una pestaña por página. El acomodo de la web (en chico) es el selector: al tocar una foto se
 * abre su editor (a la derecha en computadora, abajo en el celular). Todo se guarda junto con la barra de guardar,
 * también lo cambiado en otra pestaña.
 */
export function GalleryEditor({ slots }: { slots: Slot[] }) {
  const [state, setState] = useState<Record<number, SlotState>>(() =>
    Object.fromEntries(
      slots.map((s) => {
        const v = { photoId: s.photoId, alt: s.alt };
        return [s.slot, { value: v, saved: v, version: s.version, photo: urlsOf(s), savedPhoto: urlsOf(s) }];
      }),
    ),
  );
  // Lo que "Acomodar" necesita de cada foto que pasó por aquí (las guardadas, las subidas y las acomodadas).
  const [sources, setSources] = useState<Record<string, PhotoSources>>(() =>
    Object.fromEntries(slots.flatMap((s) => (s.photoId && s.photoSources ? [[s.photoId, s.photoSources]] : []))),
  );
  const remember = (id: string, src: PhotoSources) => setSources((m) => (m[id] ? m : { ...m, [id]: src }));
  // El aviso "Foto N acomodada." de cada lugar: se quita cuando esa foto vuelve a cambiar, se guarda o se recarga.
  const photoUndo = useRef<Record<number, string>>({});
  function dropPhotoUndo(n: number) {
    const id = photoUndo.current[n];
    if (id) dismissUndo(id);
    delete photoUndo.current[n];
  }
  // El aviso "Descartaste tus cambios.": se quita al guardar o al recargar, para que su Deshacer no traiga algo viejo.
  const discardUndo = useRef<string | null>(null);
  function dropDiscardUndo() {
    if (discardUndo.current) dismissUndo(discardUndo.current);
    discardUndo.current = null;
  }
  // Lo último de cada espacio, para no mandar algo viejo si llegó un cambio antes de volver a pintar.
  const latest = useRef(state);
  function update(fn: (prev: Record<number, SlotState>) => Record<number, SlotState>) {
    latest.current = fn(latest.current);
    setState(latest.current);
  }
  function patch(n: number, fn: (s: SlotState) => SlotState) {
    // Algo cambiado después de descartar: el Deshacer de Descartar ya no debe borrarlo.
    dropDiscardUndo();
    update((prev) => ({ ...prev, [n]: fn(prev[n]) }));
  }

  const [selected, setSelected] = useState(slots[0]?.slot ?? 1);
  const [error, setError] = useState<SlotError | null>(null);
  const [conflicts, setConflicts] = useState<number[]>([]);
  // Cada choque nuevo vuelve a montar el aviso (toma el foco y se anuncia).
  const [conflictRound, setConflictRound] = useState(0);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState<Record<number, number>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const editorRef = useRef<HTMLHeadingElement>(null);

  const dirtySlots = slots.filter((s) => isDirty(state[s.slot])).map((s) => s.slot);
  const dirty = dirtySlots.length > 0;

  function select(n: number) {
    setSelected(n);
    // En el celular el editor queda abajo: se lleva la vista hasta él.
    if (typeof window !== 'undefined' && !window.matchMedia(DESKTOP_MQ).matches) {
      requestAnimationFrame(() => {
        const h = editorRef.current;
        h?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        // El foco va al título del editor (sin otro salto): el lector de pantalla dice qué foto se abrió.
        h?.focus({ preventScroll: true });
      });
    }
  }

  function fail(e: SlotError) {
    setError(e);
    setSelected(e.slot);
  }

  /** Guarda los espacios con cambios, en orden. true si todos quedaron guardados. */
  async function saveAll(force: boolean): Promise<boolean> {
    setError(null);
    const pending = slots.map((s) => s.slot).filter((n) => isDirty(latest.current[n]) || (force && conflicts.includes(n)));
    for (const n of pending) {
      if (!latest.current[n].value.photoId) {
        fail({ slot: n, field: 'photoId', message: 'Elige una foto para este espacio, o descarta lo que escribiste.' });
        return false;
      }
    }
    setSaving(true);
    try {
      for (const n of pending) {
        const sent = latest.current[n].value;
        const sentPhoto = latest.current[n].photo;
        let r;
        try {
          r = await saveGallerySlotAction(n, sent, latest.current[n].version, force);
        } catch {
          fail({ slot: n, field: null, message: `${SAVE_FAILED} ${NETWORK_ERROR}` });
          return false;
        }
        if (r.ok) {
          const data = r.data;
          dropPhotoUndo(n);
          dropDiscardUndo();
          patch(n, (s) => ({ ...s, saved: data.value, version: data.version, savedPhoto: sentPhoto, value: s.value.photoId === sent.photoId && s.value.alt === sent.alt ? data.value : s.value }));
          setConflicts((c) => c.filter((x) => x !== n));
        } else if (r.code === 'conflict') {
          setConflicts((c) => (c.includes(n) ? c : [...c, n]));
          setConflictRound((k) => k + 1);
          setSelected(n);
          return false;
        } else {
          fail({ slot: n, field: r.field === 'alt' || r.field === 'photoId' ? r.field : null, message: r.message });
          return false;
        }
      }
      return true;
    } finally {
      setSaving(false);
    }
  }

  async function loadLatest() {
    setSaving(true);
    try {
      for (const n of conflicts) {
        const r = await getGallerySlotAction(n);
        if (!r.ok) {
          toast.error(r.message);
          return;
        }
        const v = { photoId: r.data.photoId, alt: r.data.alt };
        const urls: Urls = { url: r.data.photo?.small ?? null, mobile: r.data.photo?.mobile?.url ?? null };
        if (r.data.photo) remember(r.data.photo.id, { large: r.data.photo.large, original: r.data.photo.original, crop: r.data.photo.crop, mobile: r.data.photo.mobile });
        dropPhotoUndo(n);
        dropDiscardUndo();
        patch(n, () => ({ value: v, saved: v, version: r.data.version, photo: urls, savedPhoto: urls }));
      }
      setConflicts([]);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  const barError = conflicts.length > 0 ? 'Alguien más cambió la galería. Elige abajo qué hacer.' : (error?.message ?? null);

  const bar = useSaveBar({
    dirty,
    saving,
    error: barError,
    form: formRef,
    onSave: () => saveAll(false),
    onDiscard: () => {
      // Un Deshacer de "Foto N acomodada." de antes ya no aplica: pisaría lo descartado.
      for (const s of slots) dropPhotoUndo(s.slot);
      dropDiscardUndo();
      const before = latest.current;
      update((prev) => Object.fromEntries(Object.entries(prev).map(([k, s]) => [k, { ...s, value: s.saved, photo: s.savedPhoto }])));
      setError(null);
      // Deshacer devuelve solo lo escrito (no lo guardado ni su versión), como cambio sin guardar.
      discardUndo.current = showUndo('Descartaste tus cambios.', async () => {
        discardUndo.current = null;
        update((prev) => Object.fromEntries(Object.entries(prev).map(([k, s]) => [k, before[Number(k)] ? { ...s, value: before[Number(k)].value, photo: before[Number(k)].photo } : s])));
        return { ok: true, data: undefined };
      }, 'Listo, volvieron tus cambios.');
    },
  });

  const current = slots.find((s) => s.slot === selected) ?? slots[0];
  const cur = state[current.slot];
  const n = current.slot;
  const ids = { title: `galeria-${n}-title`, place: `galeria-${n}-place`, alt: `galeria-${n}-alt`, photoId: `galeria-${n}-photo-error` };
  const slotError = error?.slot === n ? error : null;
  const noAlt = !!cur.value.photoId && !cur.value.alt.trim();

  const place = pageLabel(current.page);
  const tile = (slot: number, className?: string) => {
    const def = slots.find((x) => x.slot === slot);
    const st = state[slot];
    if (!def || !st) return null;
    return (
      <Tile
        key={slot}
        def={def}
        photo={st.photo}
        on={slot === selected}
        dirty={isDirty(st)}
        noAlt={!!st.value.photoId && !st.value.alt.trim()}
        flashKey={flash[slot]}
        className={className}
        onSelect={() => select(slot)}
      />
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <Segmented
        label="Página"
        className="self-start"
        options={GALLERY_PAGES.map((p) => ({ value: p.key, label: p.label }))}
        value={current.page}
        onChange={(page) => setSelected(slots.find((x) => x.page === page)?.slot ?? selected)}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-8">
        <section aria-labelledby="galeria-mosaico-title" className="min-w-0">
          <h2 id="galeria-mosaico-title" className="sr-only">
            Elige una foto de {place} para cambiarla
          </h2>
          <div className="flex flex-col gap-4 rounded-[22px] bg-tint/50 p-4 md:p-5">
            <PageMap page={current.page} tile={tile} />
          </div>
          <p className="mt-3 text-base text-muted-foreground">Toca una foto para cambiarla o describirla.</p>
        </section>

        <form ref={formRef} noValidate onSubmit={bar.onSubmit} className="min-w-0 lg:sticky lg:top-22">
          {/* key={n}: cada foto estrena su editor (campos y selector de foto). Mientras una foto se sube, la hoja
              "Acomodar la foto" tapa la pantalla, así que no se puede cambiar de foto a media subida. */}
          <Card key={n} className="gap-5 px-5 md:px-6" role="region" aria-labelledby={`${ids.title} ${ids.place}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 ref={editorRef} id={ids.title} tabIndex={-1} className="scroll-mt-24 text-[22px] outline-none">
                {current.label}
              </h2>
              <span id={ids.place} className="text-base text-muted-foreground">
                {place}
              </span>
            </div>
            {cur.photo.url && (
              <div className="flex flex-wrap items-end gap-4">
                <Seen icon={Monitor} text={current.mobile ? 'En computadora' : 'En computadora y celular'} src={cur.photo.url} aspect={current.aspect} />
                {current.mobile && <Seen icon={Smartphone} text="En celular" src={cur.photo.mobile ?? cur.photo.url} aspect={current.mobile} small />}
              </div>
            )}
            <PhotoPicker
              purpose={current.purpose}
              aspect={current.aspect}
              mobileAspect={current.mobile}
              label={`${current.label} (${place})`}
              hint={`De ${current.minWidth.toLocaleString('es-MX')} puntos de ancho o más. JPG, PNG o WebP.`}
              currentUrl={cur.photo.url}
              hidePreview
              recrop={recropOf(cur.value.photoId, cur.value.photoId ? sources[cur.value.photoId] : null)}
              sheetEyebrow={`${current.label} · ${place}`}
              recropLabel={`Acomodar ${current.label}`}
              recropAfter
              onUploaded={(p, how) => {
                remember(p.id, { large: p.large, original: p.original, crop: p.crop, mobile: p.mobile });
                dropPhotoUndo(n);
                const before = { photoId: latest.current[n].value.photoId, photo: latest.current[n].photo };
                patch(n, (s) => ({ ...s, value: { ...s.value, photoId: p.id }, photo: { url: p.url, mobile: p.mobile?.url ?? null } }));
                setFlash((f) => ({ ...f, [n]: (f[n] ?? 0) + 1 }));
                if (error?.slot === n && error.field === 'photoId') setError(null);
                // Queda como cambio sin guardar (con la barra); Deshacer vuelve a la foto de antes en ese lugar.
                if (how === 'acomodada') {
                  photoUndo.current[n] = showUndo(`Listo, «${current.label}» quedó acomodada.`, async () => {
                    delete photoUndo.current[n];
                    patch(n, (s) => ({ ...s, value: { ...s.value, photoId: before.photoId }, photo: before.photo }));
                    setFlash((f) => ({ ...f, [n]: (f[n] ?? 0) + 1 }));
                    return { ok: true, data: undefined };
                  });
                }
              }}
            />
          {slotError?.field === 'photoId' && (
            <p id={ids.photoId} tabIndex={-1} role="alert" className="font-medium text-err outline-none">
              {slotError.message}
            </p>
          )}
          {cur.value.photoId && (
            <div className="flex flex-col gap-3">
              <LimitedField
                id={ids.alt}
                label="Descripción"
                max={TEXT_LIMITS.alt}
                value={cur.value.alt}
                error={slotError?.field === 'alt' ? slotError.message : undefined}
                busy={saving}
                describedBy={ids.title}
                onChange={(v) => {
                  patch(n, (s) => ({ ...s, value: { ...s.value, alt: v } }));
                  if (slotError?.field === 'alt') setError(null);
                }}
                hint="Opcional. No se ve en la página: la leen los lectores de pantalla y le ayuda a Google a encontrarte."
              />
              {noAlt && (
                <Notice tone="warn" icon={Info}>
                  <p>Sin descripción, la foto se toma como decorativa.</p>
                  <button
                    type="button"
                    onClick={() => patch(n, (s) => ({ ...s, value: { ...s.value, alt: current.suggestion } }))}
                    className="mt-2.5 inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 py-2 text-left font-medium text-ink shadow-[inset_0_0_0_1px_var(--line)] hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <Sparkles aria-hidden className="size-4 shrink-0" />
                    <span>
                      Usar sugerencia: <span className="font-normal">“{current.suggestion}”</span>
                    </span>
                  </button>
                </Notice>
              )}
            </div>
          )}
          {slotError?.field === null && (
            <p role="alert" className="font-medium text-err">
              {slotError.message}
            </p>
          )}
          {conflicts.includes(n) && (
            <ConflictNotice
              key={conflictRound}
              busy={saving}
              onReload={() => void loadLatest()}
              onForce={() => {
                if (isFormOverLimit(formRef.current)) formRef.current!.requestSubmit();
                else void saveAll(true).then((ok) => ok && toast.success(SAVED_FOR_PUBLISH));
              }}
            />
          )}
        </Card>
        </form>
      </div>
    </div>
  );
}

/** Una foto en el acomodo de la página: con la forma del celular en el celular y la de computadora en computadora. */
function Tile({ def, photo, on, dirty, noAlt, flashKey, className, onSelect }: { def: Slot; photo: Urls; on: boolean; dirty: boolean; noAlt: boolean; flashKey: number | undefined; className?: string; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-current={on ? 'true' : undefined}
      aria-label={`${def.label}${dirty ? ', con cambios sin guardar' : ''}${noAlt ? ', sin descripción' : ''}`}
      onClick={onSelect}
      style={{ '--cel': def.mobile ?? def.aspect, '--com': def.aspect } as React.CSSProperties}
      className={cn(
        'group relative block w-full min-w-0 overflow-hidden rounded-[16px] bg-tint text-left outline-none',
        'aspect-[var(--cel)] lg:aspect-[var(--com)]',
        'shadow-[0_0_0_1px_var(--line)] transition-[box-shadow] duration-(--t-fast) motion-reduce:transition-none',
        'focus-visible:ring-2 focus-visible:ring-[var(--em)] focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        on && 'z-1 shadow-[0_0_0_3px_var(--em)]',
        className,
      )}
    >
      {photo.url ? (
        <picture>
          {photo.mobile && <source media="(width < 64rem)" srcSet={photo.mobile} />}
          <img src={photo.url} alt="" draggable={false} className="absolute inset-0 size-full object-cover transition-transform duration-(--t-slow) ease-(--e-out) group-hover:scale-[1.03] motion-reduce:transition-none" />
        </picture>
      ) : (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-[inherit] border-2 border-dashed border-[var(--field)] text-center">
          <ImagePlus aria-hidden className="size-6" />
          <b className="font-medium">{def.label}</b>
        </span>
      )}
      <FlashLayer on={!!flashKey} flashKey={flashKey ?? 0} />
      {(dirty || noAlt) && (
        <span aria-hidden className="absolute right-2 bottom-2 left-2 flex flex-wrap justify-end gap-1.5">
          {dirty && <span className="rounded-full bg-dock px-2.5 py-1 text-sm font-medium text-[#fffdf8]">Sin guardar</span>}
          {noAlt && <span className="rounded-full bg-[rgba(255,253,248,.92)] px-2.5 py-1 text-sm font-medium text-[#2c2c2c]">Sin descripción</span>}
        </span>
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

/** El acomodo de cada página, el mismo de la web. */
function PageMap({ page, tile }: { page: GalleryPage; tile: (slot: number, className?: string) => React.ReactNode }) {
  const row = 'grid gap-4 lg:grid-cols-2 lg:items-center';
  if (page === 'inicio')
    return (
      <>
        <div className={row}>
          {tile(4)}
          <Lines />
        </div>
        <div className={row}>
          {tile(5, 'mx-auto max-w-[240px]')}
          <Lines />
        </div>
        <div className="mx-auto grid w-full max-w-[420px] grid-cols-2 gap-3">
          {tile(1, 'row-span-2 aspect-auto! h-full')}
          {tile(2)}
          {tile(3)}
        </div>
        {tile(6)}
      </>
    );
  if (page === 'clases')
    return (
      <>
        <Lines />
        {tile(7)}
        <div className={row}>
          {tile(8, 'mx-auto lg:max-w-[240px]')}
          <Lines />
        </div>
      </>
    );
  if (page === 'nosotras')
    return (
      <>
        <Lines />
        {tile(9)}
        <div className={row}>
          <div className="relative pr-3 pb-6">
            {tile(10)}
            <div className="absolute right-0 bottom-0 w-[45%]">{tile(11, 'shadow-[0_0_0_4px_var(--surface)]')}</div>
          </div>
          <Lines />
        </div>
        {tile(12)}
      </>
    );
  return (
    <div className={row}>
      <Lines />
      {tile(13, 'mx-auto lg:max-w-[260px]')}
    </div>
  );
}

/** Cómo se ve la foto elegida en un tamaño. */
function Seen({ icon: Icon, text, src, aspect, small }: { icon: typeof Monitor; text: string; src: string; aspect: number; small?: boolean }) {
  const width = small ? (aspect > 1 ? 120 : 76) : aspect > 1.2 ? 200 : 120;
  return (
    <figure className="flex min-w-0 flex-col gap-1.5">
      <img src={src} alt="" className="rounded-[12px] object-cover shadow-[0_0_0_1px_var(--line)]" style={{ width, aspectRatio: aspect }} />
      <figcaption className="flex items-center gap-1.5 text-base text-muted-foreground">
        <Icon aria-hidden className="size-4" /> {text}
      </figcaption>
    </figure>
  );
}
