'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConflictNotice } from '@/components/conflict-notice';
import { FormError } from '@/components/form-error';
import { LimitedField, isFormOverLimit } from '@/components/limited-field';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { SETTING_LABELS, type SettingKey, type SettingValue } from '@/lib/settings/schemas';
import { useSettingForm, type Saved } from './use-setting-form';

type Initial = { [K in SettingKey]: Saved<K> | null };

const EMPTY: { [K in SettingKey]: SettingValue<K> } = {
  contacto: { telefono: '', whatsapp: '', correo: '' },
  direccion: { direccion: '', enlaceMapa: '' },
  horario: { renglones: [{ dias: '', horas: '' }] },
  redes: { instagram: '' },
  reservas: { enlaceReservas: '' },
};

/** Si a lo guardado le falta un campo (dato viejo o dañado), se completa con vacío para que la pantalla no truene. */
function withDefaults<K extends SettingKey>(key: K, stored: unknown): SettingValue<K> {
  const base = EMPTY[key];
  const v = typeof stored === 'object' && stored !== null && !Array.isArray(stored) ? (stored as Record<string, unknown>) : {};
  const merged = { ...base, ...v } as Record<string, unknown>;
  for (const [f, empty] of Object.entries(base)) {
    if (typeof empty === 'string' && typeof merged[f] !== 'string') merged[f] = empty;
  }
  if (key === 'horario') {
    const rows = Array.isArray(merged.renglones) ? merged.renglones : [];
    const clean = rows.map((r) => {
      const o = typeof r === 'object' && r !== null ? (r as Record<string, unknown>) : {};
      return { dias: typeof o.dias === 'string' ? o.dias : '', horas: typeof o.horas === 'string' ? o.horas : '' };
    });
    merged.renglones = clean.length > 0 ? clean : EMPTY.horario.renglones;
  }
  return merged as SettingValue<K>;
}

function initialFor<K extends SettingKey>(initial: Initial, key: K): Saved<K> {
  const stored = initial[key] as Saved<K> | null;
  return stored ? { value: withDefaults(key, stored.value), version: stored.version } : { value: EMPTY[key], version: null };
}

export function StudioSettings({ initial, canEdit }: { initial: Initial; canEdit: boolean }) {
  const [dirtyKeys, setDirtyKeys] = useState<Set<SettingKey>>(new Set());
  const onDirty = useCallback((key: SettingKey, dirty: boolean) => {
    setDirtyKeys((prev) => {
      if (prev.has(key) === dirty) return prev;
      const next = new Set(prev);
      if (dirty) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  useUnsavedGuard(dirtyKeys.size > 0);

  const props = { canEdit, onDirty };
  return (
    <div className="flex flex-col gap-8">
      {!canEdit && <p className="rounded-2xl bg-secondary p-5">Solo puedes ver estos datos. Para cambiarlos, pídele acceso a una dueña.</p>}
      <Contacto initial={initialFor(initial, 'contacto')} {...props} />
      <Direccion initial={initialFor(initial, 'direccion')} {...props} />
      <Horario initial={initialFor(initial, 'horario')} {...props} />
      <Redes initial={initialFor(initial, 'redes')} {...props} />
      <Reservas initial={initialFor(initial, 'reservas')} {...props} />
    </div>
  );
}

type SectionProps<K extends SettingKey> = { initial: Saved<K>; canEdit: boolean; onDirty: (k: SettingKey, d: boolean) => void };

function Section<K extends SettingKey>({
  k,
  form,
  canEdit,
  description,
  children,
}: {
  k: K;
  form: ReturnType<typeof useSettingForm<K>>;
  canEdit: boolean;
  description?: string;
  children: React.ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <section aria-labelledby={`${k}-title`}>
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          // Enter en un campo también envía: sin permiso o sin cambios no se hace nada (save lo revisa).
          void form.save();
        }}
        className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6"
      >
        <div>
          <h2 id={`${k}-title`} className="font-heading text-2xl">
            {SETTING_LABELS[k]}
          </h2>
          {description && <p className="text-base text-muted-foreground">{description}</p>}
        </div>
        {children}
        {form.conflict > 0 && <ConflictNotice key={form.conflict} busy={form.saving} onReload={() => void form.loadLatest()} onForce={() => (isFormOverLimit(formRef.current) ? formRef.current!.requestSubmit() : void form.save(true))} />}
        <FormError id={`${k}-form-error`} message={form.formError} />
        {canEdit && (
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" disabled={!form.dirty || form.saving}>
              {form.saving ? 'Guardando…' : 'Guardar'}
            </Button>
            {form.dirty && !form.saving && <span className="text-base text-muted-foreground">Tienes cambios sin guardar.</span>}
          </div>
        )}
      </form>
    </section>
  );
}

function useDirtyReport<K extends SettingKey>(k: K, dirty: boolean, onDirty: SectionProps<K>['onDirty']) {
  useEffect(() => onDirty(k, dirty), [k, dirty, onDirty]);
}

function Contacto({ initial, canEdit, onDirty }: SectionProps<'contacto'>) {
  const f = useSettingForm('contacto', initial, canEdit);
  useDirtyReport('contacto', f.dirty, onDirty);
  const v = f.value;
  return (
    <Section k="contacto" form={f} canEdit={canEdit}>
      <LimitedField
        id="contacto-telefono"
        label="Teléfono"
        type="tel"
        max={TEXT_LIMITS.phone}
        value={v.telefono}
        readOnly={!canEdit}
        busy={f.saving}
        error={f.errors.telefono}
        onChange={(t) => f.update({ ...v, telefono: t }, 'telefono')}
        hint="Así se ve en tu página, por ejemplo +52 998 407 8307."
      />
      <TextField
        id="contacto-whatsapp"
        label="WhatsApp"
        type="tel"
        inputMode="tel"
        value={v.whatsapp}
        readOnly={!canEdit}
        busy={f.saving}
        error={f.errors.whatsapp}
        onChange={(t) => f.update({ ...v, whatsapp: t }, 'whatsapp')}
        hint="El número con lada del país. Puedes escribirlo con espacios."
      />
      <TextField
        id="contacto-correo"
        label="Correo"
        type="email"
        value={v.correo}
        readOnly={!canEdit}
        busy={f.saving}
        error={f.errors.correo}
        onChange={(t) => f.update({ ...v, correo: t }, 'correo')}
      />
    </Section>
  );
}

function Direccion({ initial, canEdit, onDirty }: SectionProps<'direccion'>) {
  const f = useSettingForm('direccion', initial, canEdit);
  useDirtyReport('direccion', f.dirty, onDirty);
  const v = f.value;
  return (
    <Section k="direccion" form={f} canEdit={canEdit}>
      <LimitedField
        id="direccion-direccion"
        label="Dirección"
        max={TEXT_LIMITS.address}
        value={v.direccion}
        readOnly={!canEdit}
        busy={f.saving}
        error={f.errors.direccion}
        onChange={(t) => f.update({ ...v, direccion: t }, 'direccion')}
      />
      <TextField
        id="direccion-enlaceMapa"
        label="Enlace del mapa"
        type="url"
        value={v.enlaceMapa}
        readOnly={!canEdit}
        busy={f.saving}
        error={f.errors.enlaceMapa}
        onChange={(t) => f.update({ ...v, enlaceMapa: t }, 'enlaceMapa')}
        hint="En Google Maps: busca el estudio, toca Compartir y copia el enlace."
      />
    </Section>
  );
}

let rowSeq = 0;
const newRowId = () => `r${++rowSeq}`;

function Horario({ initial, canEdit, onDirty }: SectionProps<'horario'>) {
  const f = useSettingForm('horario', initial, canEdit);
  useDirtyReport('horario', f.dirty, onDirty);
  const rows = f.value.renglones;
  // Claves estables de cada renglón (solo en pantalla, no van al servidor): así React no mezcla
  // los campos al quitar uno. Si los renglones cambian desde fuera ("Ver lo nuevo"), se ajustan.
  const [ids, setIds] = useState(() => rows.map(newRowId));
  if (ids.length !== rows.length) setIds(rows.map((_, i) => ids[i] ?? newRowId()));
  // Después de agregar o quitar, el foco va a donde siguen trabajando (cuando ya se dibujó).
  const [focusAfter, setFocusAfter] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (focusAfter) document.getElementById(focusAfter.id)?.focus();
  }, [focusAfter]);

  const setRow = (i: number, patch: Partial<(typeof rows)[number]>, field: string) =>
    f.update({ renglones: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }, `renglones.${i}.${field}`);

  function removeRow(i: number) {
    setIds(ids.filter((_, j) => j !== i));
    // Al quitar un renglón cambian las posiciones: se borran los errores para no señalar el campo equivocado.
    f.update({ renglones: rows.filter((_, j) => j !== i) }, true);
    setFocusAfter({ id: i > 0 ? `horario-renglones.${i - 1}.dias` : 'horario-agregar' });
  }

  function addRow() {
    setIds([...ids, newRowId()]);
    f.update({ renglones: [...rows, { dias: '', horas: '' }] }, 'renglones');
    setFocusAfter({ id: `horario-renglones.${rows.length}.dias` });
  }

  return (
    <Section k="horario" form={f} canEdit={canEdit} description="Cuándo abre el estudio. El horario de clases se cambia en otra sección más adelante.">
      <ul className="flex flex-col gap-6">
        {rows.map((r, i) => (
          <li key={ids[i] ?? i} className="flex flex-col gap-3 border-b border-border pb-6 last:border-0 last:pb-0">
            <LimitedField
              id={`horario-renglones.${i}.dias`}
              label={`Días (renglón ${i + 1})`}
              max={TEXT_LIMITS.hoursDays}
              value={r.dias}
              readOnly={!canEdit}
              busy={f.saving}
              error={f.errors[`renglones.${i}.dias`]}
              onChange={(t) => setRow(i, { dias: t }, 'dias')}
            />
            <LimitedField
              id={`horario-renglones.${i}.horas`}
              label={`Horas (renglón ${i + 1})`}
              max={TEXT_LIMITS.hoursLine}
              value={r.horas}
              readOnly={!canEdit}
              busy={f.saving}
              error={f.errors[`renglones.${i}.horas`]}
              onChange={(t) => setRow(i, { horas: t }, 'horas')}
              hint={i === 0 ? 'Ejemplo: 6AM - 11AM · 5PM - 10PM, o Cerrado.' : undefined}
            />
            {canEdit && rows.length > 1 && (
              <Button type="button" variant="ghost" className="self-start" onClick={() => removeRow(i)}>
                <Trash2 className="size-5" aria-hidden /> Quitar renglón {i + 1}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {f.errors.renglones && (
        <p id="horario-renglones" tabIndex={-1} className="text-destructive outline-none">
          {f.errors.renglones}
        </p>
      )}
      {canEdit && rows.length < 7 && (
        <Button id="horario-agregar" type="button" variant="outline" className="self-start" onClick={addRow}>
          <Plus className="size-5" aria-hidden /> Agregar renglón
        </Button>
      )}
    </Section>
  );
}

function Redes({ initial, canEdit, onDirty }: SectionProps<'redes'>) {
  const f = useSettingForm('redes', initial, canEdit);
  useDirtyReport('redes', f.dirty, onDirty);
  return (
    <Section k="redes" form={f} canEdit={canEdit}>
      <TextField
        id="redes-instagram"
        label="Instagram"
        type="url"
        value={f.value.instagram}
        readOnly={!canEdit}
        busy={f.saving}
        error={f.errors.instagram}
        onChange={(t) => f.update({ instagram: t }, 'instagram')}
        hint="El enlace completo, por ejemplo https://instagram.com/lumapilates.cun. Déjalo vacío para no mostrarlo."
      />
    </Section>
  );
}

function Reservas({ initial, canEdit, onDirty }: SectionProps<'reservas'>) {
  const f = useSettingForm('reservas', initial, canEdit);
  useDirtyReport('reservas', f.dirty, onDirty);
  return (
    <Section k="reservas" form={f} canEdit={canEdit} description="A dónde lleva el botón Reservar de tu página.">
      <TextField
        id="reservas-enlaceReservas"
        label="Enlace para reservar"
        type="url"
        value={f.value.enlaceReservas}
        readOnly={!canEdit}
        busy={f.saving}
        error={f.errors.enlaceReservas}
        onChange={(t) => f.update({ enlaceReservas: t }, 'enlaceReservas')}
      />
    </Section>
  );
}
