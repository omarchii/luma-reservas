'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FieldMessage } from '@/components/kit/field-message';
import { Pista } from '@/components/kit/pista';
import { Sheet } from '@/components/kit/sheet';
import { useListoPublicar } from '@/components/publish/use-listo-publicar';
import { LimitedField } from '@/components/limited-field';
import { Button } from '@/components/ui/button';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { NETWORK_ERROR } from '@/lib/messages';
import { TEAM_KINDS, TEAM_ROLES, type TeamKind } from '@/lib/team/schemas';
import { createTeamMemberAction } from './actions';
import { siRedirige } from '@/lib/panel/sin-sesion';

type Values = { name: string; kind: TeamKind; certification: string; bio: string };
const EMPTY: Values = { name: '', kind: 'instructora', certification: '', bio: '' };
const KIND_OPTIONS = TEAM_KINDS.map((k) => ({ value: k, label: TEAM_ROLES[k] }));
const FIELDS = ['name', 'certification', 'bio'] as const;
const FORM_ID = 'agregar-al-equipo';

/**
 * "Agregar al equipo" en computadora: una hoja con lo básico. La foto y el resto se ponen en su ficha,
 * a donde se pasa al agregarla. En el celular el botón lleva a /panel/equipo/nueva, a pantalla completa.
 */
export function AddMemberSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const listo = useListoPublicar();
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Al cerrar se empieza de cero la próxima vez.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setValues(EMPTY);
      setErrors({});
      setFormError(null);
    }
  }

  function set<F extends keyof Values>(field: F, v: Values[F]) {
    setValues((cur) => ({ ...cur, [field]: v }));
    setErrors((cur) => ({ ...cur, [field]: undefined }));
  }

  async function submit() {
    if (saving) return;
    if (!values.name.trim()) {
      setErrors({ name: 'Falta su nombre para agregarla.' });
      document.getElementById('add-name')?.focus();
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const name = values.name.trim();
      // El rol sale de lo que es en LÜMA (lo pone el servidor).
      const r = await createTeamMemberAction({ ...values, photoId: null });
      if (!r.ok) {
        const field = FIELDS.find((f) => r.field === f);
        if (field) {
          setErrors({ [field]: r.message });
          document.getElementById(`add-${field}`)?.focus();
        } else setFormError(r.message);
        return;
      }
      // El «Listo» con «Publicar» (decisión 4): «Listo. Agregaste a … Sale en tu página cuando publiques.»
      // Sin punto aquí: `listoPublicar` lo pone si falta (un nombre que acaba en «.» no queda con dos).
      listo(`Listo. Agregaste a ${name}`);
      onOpenChange(false);
      router.push(`/panel/equipo/${r.data.id}`);
    } catch (e) {
      await siRedirige(e);
      setFormError(NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !saving && onOpenChange(o)}
      eyebrow="Equipo"
      title="Agregar al equipo"
      description="Lo básico para empezar. La foto se la pones en su ficha, al terminar."
      footer={
        <>
          <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          {/* Fuera del <form> pero ligado a él: Enter en un campo también agrega. */}
          <Button type="submit" form={FORM_ID} loading={saving}>
            Agregar
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="flex flex-col gap-5"
      >
        <LimitedField
          id="add-name"
          label="Nombre como sale en la página"
          max={TEXT_LIMITS.teamName}
          value={values.name}
          error={errors.name}
          busy={saving}
          onChange={(v) => set('name', v)}
        />
        <div className="flex flex-col gap-2">
          <span id="add-kind-label" className="font-medium">
            ¿Qué es en LÜMA?
          </span>
          <Pista labelledBy="add-kind-label" options={KIND_OPTIONS} value={values.kind} onChange={(k) => set('kind', k)} className="self-start" />
        </div>
        <LimitedField
          id="add-certification"
          label="Certificación"
          max={TEXT_LIMITS.certification}
          value={values.certification}
          error={errors.certification}
          busy={saving}
          onChange={(v) => set('certification', v)}
          hint="Por ejemplo Pilates Reformer."
        />
        <LimitedField
          id="add-bio"
          label="Texto de presentación"
          multiline
          max={TEXT_LIMITS.bio}
          value={values.bio}
          error={errors.bio}
          busy={saving}
          onChange={(v) => set('bio', v)}
          hint="Si no lo tienes ahorita, déjalo en blanco y lo llenas después."
        />
        <FieldMessage id="add-form-error">{formError}</FieldMessage>
      </form>
    </Sheet>
  );
}
