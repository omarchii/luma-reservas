'use client';

import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { FieldMessage } from '@/components/kit/field-message';
import { Sheet } from '@/components/kit/sheet';
import { LimitedField } from '@/components/limited-field';
import { Button } from '@/components/ui/button';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { NETWORK_ERROR } from '@/lib/messages';
import { TEAM_KIND_LABELS, type TeamKind } from '@/lib/team/schemas';
import { createTeamMemberAction } from './actions';

type Values = { name: string; kind: TeamKind; certification: string; bio: string };
const EMPTY: Values = { name: '', kind: 'instructora', certification: '', bio: '' };
// Primero la que más se agrega.
const KINDS: TeamKind[] = ['instructora', 'fundadora'];
const FIELDS = ['name', 'certification', 'bio'] as const;

const pill =
  'group/pill flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-full bg-surface px-5 text-base shadow-[inset_0_0_0_1px_var(--field)] has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:checked]:shadow-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-(--em) has-[:focus-visible]:ring-offset-2';

/**
 * "Agregar al equipo" en computadora: una hoja con lo básico. La foto y el resto se ponen en su ficha,
 * a donde se pasa al agregarla. En el celular el botón lleva a /panel/equipo/nueva, a pantalla completa.
 */
export function AddMemberSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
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
      const r = await createTeamMemberAction({ ...values, role: TEAM_KIND_LABELS[values.kind], photoId: null });
      if (!r.ok) {
        const field = FIELDS.find((f) => r.field === f);
        if (field) {
          setErrors({ [field]: r.message });
          document.getElementById(`add-${field}`)?.focus();
        } else setFormError(r.message);
        return;
      }
      toast.success(`Listo, agregaste a ${name}. Se verá en tu página cuando publiques.`);
      onOpenChange(false);
      router.push(`/panel/equipo/${r.data.id}`);
    } catch {
      setFormError(NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !saving && onOpenChange(o)}
      title="Agregar al equipo"
      description="Lo básico para empezar. La foto se la pones en su ficha, al terminar."
      footer={
        <>
          <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" loading={saving} onClick={() => formRef.current?.requestSubmit()}>
            Agregar
          </Button>
        </>
      }
    >
      <form
        ref={formRef}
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
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-medium">¿Qué es en LÜMA?</legend>
          <div className="flex gap-2.5">
            {KINDS.map((k) => (
              <label key={k} className={pill}>
                <input type="radio" name="add-kind" value={k} checked={values.kind === k} onChange={() => set('kind', k)} className="sr-only" />
                <Check className="mr-2 hidden size-4 group-has-[:checked]/pill:block" aria-hidden />
                {TEAM_KIND_LABELS[k]}
              </label>
            ))}
          </div>
        </fieldset>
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
