'use client';

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConflictNotice } from '@/components/conflict-notice';
import { FormError } from '@/components/form-error';
import { LimitedField, isFormOverLimit } from '@/components/limited-field';
import { PhotoPicker } from '@/components/photo-picker';
import { Button } from '@/components/ui/button';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { useVersionedForm } from '@/lib/hooks/use-versioned-form';
import type { PhotoShape } from '@/lib/photos/process';
import type { PhotoPurpose } from '@/lib/photos/service';
import { cn } from '@/lib/utils';
import { getGallerySlotAction, saveGallerySlotAction } from './actions';

type Slot = { slot: number; label: string; shape: PhotoShape; purpose: PhotoPurpose; photoId: string | null; photoUrl: string | null; alt: string; version: number | null };
type Values = { photoId: string | null; alt: string };

const same = (a: Values, b: Values) => a.photoId === b.photoId && a.alt === b.alt;

/** Las 3 fotos de la galería: una vista previa como en la web y un formulario por foto. Cada una se guarda aparte. */
export function GalleryEditor({ slots }: { slots: Slot[] }) {
  // Lo que se ve en la vista previa: la foto elegida en cada espacio, aunque todavía no se guarde.
  const [live, setLive] = useState<Record<number, string | null>>(() => Object.fromEntries(slots.map((s) => [s.slot, s.photoUrl])));
  const [dirty, setDirty] = useState<Set<number>>(() => new Set());
  const onDirty = useCallback((slot: number, d: boolean) => {
    setDirty((prev) => {
      if (prev.has(slot) === d) return prev;
      const next = new Set(prev);
      if (d) next.add(slot);
      else next.delete(slot);
      return next;
    });
  }, []);
  const onPhoto = useCallback((slot: number, url: string | null) => setLive((l) => ({ ...l, [slot]: url })), []);
  // Un solo aviso al salir para las 3 fotos.
  useUnsavedGuard(dirty.size > 0);

  const cell = (n: number, className: string) => (
    <div className={cn('overflow-hidden rounded-2xl bg-secondary', className)}>
      {live[n] ? (
        <img src={live[n]!} alt={`Foto ${n}`} className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-base text-muted-foreground">Foto {n}</span>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="galeria-preview-title">
        <h2 id="galeria-preview-title" className="mb-3 text-lg font-medium">
          Así se acomodan en tu página
        </h2>
        <div className="grid auto-rows-[120px] grid-cols-2 gap-3 sm:auto-rows-[180px]">
          {cell(1, 'row-span-2')}
          {cell(2, '')}
          {cell(3, '')}
        </div>
      </section>
      {slots.map((s) => (
        <SlotEditor key={s.slot} initial={s} onDirty={onDirty} onPhoto={onPhoto} />
      ))}
    </div>
  );
}

function SlotEditor({ initial, onDirty, onPhoto }: { initial: Slot; onDirty: (slot: number, d: boolean) => void; onPhoto: (slot: number, url: string | null) => void }) {
  const n = initial.slot;
  const ids = { alt: `galeria-${n}-alt`, photoId: `galeria-${n}-photo-error`, form: `galeria-${n}-error`, title: `galeria-${n}-title` };
  const [photoUrl, setPhotoUrl] = useState(initial.photoUrl);

  function showPhoto(url: string | null) {
    setPhotoUrl(url);
    onPhoto(n, url);
  }

  const form = useVersionedForm<Values>({
    initial: { value: { photoId: initial.photoId, alt: initial.alt }, version: initial.version },
    same,
    fieldId: (field) => (field === 'alt' || field === 'photoId' ? ids[field] : null),
    validate: (v) => (v.photoId ? null : { field: 'photoId', message: 'Elige una foto.' }),
    // Se cerró el aviso de cambio ajeno: el foco vuelve al título de esta foto.
    resolvedFocusId: ids.title,
    save: async (v, version, force) => {
      const r = await saveGallerySlotAction(n, v, version, force);
      if (!r.ok) return r;
      const message = r.data.missingAlt
        ? 'Guardado. Cuando puedas, describe la foto. Se verá en tu página cuando publiques.'
        : 'Guardado. Se verá en tu página cuando publiques.';
      return { ok: true, data: { value: r.data.value, version: r.data.version, message } };
    },
    load: async () => {
      const r = await getGallerySlotAction(n);
      if (!r.ok) return r;
      showPhoto(r.data.photo?.small ?? null);
      return { ok: true, data: { value: { photoId: r.data.photoId, alt: r.data.alt }, version: r.data.version } };
    },
  });
  const { value: values, errors, formError, conflict, saving, dirty } = form;
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => onDirty(n, dirty), [n, dirty, onDirty]);

  return (
    <section aria-labelledby={ids.title}>
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.save();
        }}
        className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6"
      >
        <h2 id={ids.title} tabIndex={-1} className="font-heading text-2xl outline-none">
          Foto {n} · {initial.label.replace(/^Foto /, '')}
        </h2>
        <PhotoPicker
          purpose={initial.purpose}
          aspect={initial.shape === 'cuadrada' ? 1 : 3 / 4}
          label={`Foto ${n} (${initial.shape === 'cuadrada' ? 'cuadrada' : 'vertical'})`}
          currentUrl={photoUrl}
          onUploaded={(p) => {
            form.update((cur) => ({ ...cur, photoId: p.id }), 'photoId');
            showPhoto(p.url);
          }}
        />
        {errors.photoId && (
          <p id={ids.photoId} tabIndex={-1} role="alert" className="text-destructive outline-none">
            {errors.photoId}
          </p>
        )}
        <LimitedField
          id={ids.alt}
          label="Describe la foto"
          max={TEXT_LIMITS.alt}
          value={values.alt}
          error={errors.alt}
          busy={saving}
          describedBy={ids.title}
          onChange={(v) => form.update((cur) => ({ ...cur, alt: v }), 'alt')}
          hint="No se ve en la página: la escucha quien usa un lector de pantalla. Ejemplo: Reformers frente a la ventana del estudio."
        />
        {values.photoId && !values.alt.trim() && <p className="font-medium text-primary">Falta describir esta foto. Puedes guardar así y agregarla después.</p>}
        {conflict > 0 && <ConflictNotice key={conflict} busy={saving} onReload={() => void form.loadLatest()} onForce={() => (isFormOverLimit(formRef.current) ? formRef.current!.requestSubmit() : void form.save(true))} />}
        <FormError id={ids.form} message={formError} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" size="lg" aria-describedby={ids.title} disabled={!dirty || saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </Button>
          {dirty && !saving && <span className="text-base text-muted-foreground">Tienes cambios sin guardar.</span>}
        </div>
      </form>
    </section>
  );
}
