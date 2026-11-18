'use client';

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConflictNotice } from '@/components/conflict-notice';
import { FormError } from '@/components/form-error';
import { LimitedField } from '@/components/limited-field';
import { PhotoPicker } from '@/components/photo-picker';
import { Button } from '@/components/ui/button';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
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
  const [saved, setSaved] = useState<Values>({ photoId: initial.photoId, alt: initial.alt });
  const [version, setVersion] = useState(initial.version);
  const [values, setValues] = useState<Values>({ photoId: initial.photoId, alt: initial.alt });
  const [photoUrl, setPhotoUrl] = useState(initial.photoUrl);
  const [errors, setErrors] = useState<{ alt?: string; photoId?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  // 0 = sin aviso. Cada choque nuevo suma uno: el aviso se vuelve a montar, toma el foco y se anuncia.
  const [conflict, setConflict] = useState(0);
  const [saving, setSaving] = useState(false);
  // El foco va al campo con error después de que el error ya se ve en pantalla.
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null);
  const inFlight = useRef(false);
  // Lo último escrito, para saber al volver del servidor si la persona siguió escribiendo.
  const latest = useRef(values);
  const dirty = !same(values, saved);

  useEffect(() => onDirty(n, dirty), [n, dirty, onDirty]);

  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus();
  }, [focusRequest]);

  function setLocal(next: Values) {
    latest.current = next;
    setValues(next);
  }

  function showPhoto(url: string | null) {
    setPhotoUrl(url);
    onPhoto(n, url);
  }

  function fieldError(field: 'alt' | 'photoId', message: string) {
    setConflict(0);
    setErrors({ [field]: message });
    setFocusRequest({ id: ids[field] });
  }

  async function save(force = false) {
    if (inFlight.current || (!dirty && !force)) return;
    const sent = values;
    if (!sent.photoId) return fieldError('photoId', 'Elige una foto.');
    inFlight.current = true;
    setSaving(true);
    setFormError(null);
    try {
      const r = await saveGallerySlotAction(n, sent, version, force);
      if (r.ok) {
        const server = r.data.value;
        setVersion(r.data.version);
        setSaved(server);
        setConflict(0);
        setErrors({});
        // Se cerró el aviso de cambio ajeno ("Guardar lo mío"): el foco vuelve al título de esta foto.
        if (force) setFocusRequest({ id: ids.title });
        // Lo que devuelve el servidor ya viene limpio (sin espacios de más): se muestra eso.
        // Si siguió escribiendo mientras se guardaba, se conserva lo nuevo y queda como cambio sin guardar.
        if (same(latest.current, sent)) setLocal(server);
        toast.success(
          r.data.missingAlt
            ? 'Guardado. Cuando puedas, describe la foto. Se verá en tu página cuando publiques.'
            : 'Guardado. Se verá en tu página cuando publiques.',
        );
      } else if (r.code === 'conflict') {
        setConflict((c) => c + 1);
      } else if (r.field === 'alt' || r.field === 'photoId') {
        fieldError(r.field, r.message);
      } else {
        setFormError(r.message);
      }
    } catch {
      setFormError(`${SAVE_FAILED} ${NETWORK_ERROR}`);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  async function loadLatest() {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const r = await getGallerySlotAction(n);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      const next = { photoId: r.data.photoId, alt: r.data.alt };
      setSaved(next);
      setLocal(next);
      setVersion(r.data.version);
      showPhoto(r.data.photo?.small ?? null);
      setConflict(0);
      setErrors({});
      setFormError(null);
      // El aviso de cambio ajeno se cerró: el foco vuelve al título de esta foto.
      setFocusRequest({ id: ids.title });
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby={ids.title}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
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
            setLocal({ ...latest.current, photoId: p.id });
            showPhoto(p.url);
            setErrors((e) => (e.photoId ? { ...e, photoId: undefined } : e));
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
          onChange={(v) => {
            setLocal({ ...latest.current, alt: v });
            setErrors((e) => (e.alt ? { ...e, alt: undefined } : e));
          }}
          hint="No se ve en la página: la escucha quien usa un lector de pantalla. Ejemplo: Reformers frente a la ventana del estudio."
        />
        {values.photoId && !values.alt.trim() && <p className="font-medium text-primary">Falta describir esta foto. Puedes guardar así y agregarla después.</p>}
        {conflict > 0 && <ConflictNotice key={conflict} busy={saving} onReload={() => void loadLatest()} onForce={() => void save(true)} />}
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
