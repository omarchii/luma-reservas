'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConflictNotice } from '@/components/conflict-notice';
import { FormError } from '@/components/form-error';
import { LimitedField } from '@/components/limited-field';
import { PhotoPicker } from '@/components/photo-picker';
import { Button } from '@/components/ui/button';
import { WebTeamCard } from '@/components/web-preview/team-card';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import { TEAM_KINDS, TEAM_KIND_LABELS, type TeamKind } from '@/lib/team/schemas';
import { createTeamMemberAction, getTeamMemberAction, setTeamVisibleAction, updateTeamMemberAction } from './actions';

export type TeamFormValues = { name: string; role: string; certification: string; bio: string; kind: TeamKind; photoId: string | null };
type Existing = { id: string; version: number; visible: boolean; photoUrl: string | null; linkedAccount: { name: string; email: string } | null };

const EMPTY: TeamFormValues = { name: '', role: 'Instructora', certification: '', bio: '', kind: 'instructora', photoId: null };

const same = (a: TeamFormValues, b: TeamFormValues) => JSON.stringify(a) === JSON.stringify(b);
const pick = (v: TeamFormValues): TeamFormValues => ({ name: v.name, role: v.role, certification: v.certification, bio: v.bio, kind: v.kind, photoId: v.photoId });

// Los avisos de ocultar y mostrar comparten un id para reemplazarse entre sí, no para juntarse.
const VISIBLE_TOAST = 'equipo-visible';

const pill =
  'group/pill flex min-h-12 cursor-pointer items-center rounded-full border border-border bg-card px-5 text-base has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50';

/** Ficha de una persona del equipo, con la tarjeta de la web al lado. Sin `existing`, agrega a alguien nuevo. */
export function TeamMemberForm({ initial, existing }: { initial?: TeamFormValues; existing?: Existing }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial ?? EMPTY);
  const [values, setValues] = useState(initial ?? EMPTY);
  const [photoUrl, setPhotoUrl] = useState(existing?.photoUrl ?? null);
  const [version, setVersion] = useState(existing?.version ?? 0);
  const [visible, setVisible] = useState(existing?.visible ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // 0 = sin aviso. Cada choque nuevo suma uno: el aviso se vuelve a montar, toma el foco y se anuncia.
  const [conflict, setConflict] = useState(0);
  const [saving, setSaving] = useState(false);
  const [changingVisible, setChangingVisible] = useState(false);
  // El foco va al campo con error después de que el error ya se ve en pantalla.
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null);
  const inFlight = useRef(false);
  const visibleInFlight = useRef(false);
  // Lo que está guardado en el servidor, y lo pedido mientras otro cambio iba en camino (se manda después).
  const visibleRef = useRef(visible);
  const queuedVisible = useRef<boolean | null>(null);
  // Al tocar "Deshacer", sonner quita ese aviso 200 ms después por su id. Si el siguiente aviso usara el
  // mismo id y llegara antes, sonner lo tomaría como el mismo aviso y lo quitaría también. Por eso, cada
  // "Deshacer" estrena id para lo que sigue.
  const visibleToastRound = useRef(0);
  const visibleToast = () => `${VISIBLE_TOAST}-${visibleToastRound.current}`;
  // Lo último escrito, para saber al volver del servidor si la persona siguió escribiendo.
  const latest = useRef(values);
  const dirty = !same(values, saved);
  // Al agregar a alguien, lo escrito mientras se guarda no llegaría a su ficha: se bloquea hasta pasar a ella.
  const locked = saving && !existing;
  useUnsavedGuard(dirty);

  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus();
  }, [focusRequest]);

  function setLocal(next: TeamFormValues) {
    latest.current = next;
    setValues(next);
  }

  function set<F extends keyof TeamFormValues>(field: F, v: TeamFormValues[F]) {
    setLocal({ ...latest.current, [field]: v });
    setErrors((e) => {
      if (!(field in e)) return e;
      const n = { ...e };
      delete n[field];
      return n;
    });
  }

  function accept(next: TeamFormValues) {
    setSaved(next);
    setLocal(next);
    setConflict(0);
    setErrors({});
    setFormError(null);
  }

  async function save(force = false) {
    if (inFlight.current || (existing && !dirty && !force)) return;
    inFlight.current = true;
    setSaving(true);
    setFormError(null);
    const sent = values;
    // Al agregar a alguien se queda bloqueado hasta pasar a su ficha, para no agregarla dos veces.
    let leaving = false;
    try {
      if (existing) {
        const r = await updateTeamMemberAction(existing.id, sent, version, force);
        if (r.ok) {
          const server = pick(r.data.value);
          setVersion(r.data.version);
          if (same(latest.current, sent)) {
            // Lo que devuelve el servidor ya viene limpio (sin espacios de más): se muestra eso.
            accept(server);
          } else {
            // Siguió escribiendo mientras se guardaba: se conserva lo nuevo y queda como cambio sin guardar.
            setSaved(server);
            setConflict(0);
            setErrors({});
          }
          toast.success('Guardado. Se verá en tu página cuando publiques.');
          router.refresh();
          return;
        }
        if (r.code === 'conflict') {
          setConflict((n) => n + 1);
          return;
        }
        handleError(r);
      } else {
        const r = await createTeamMemberAction(sent);
        if (r.ok) {
          leaving = true;
          setSaved(sent);
          toast.success(`Listo, agregaste a ${sent.name.trim()}. Se verá en tu página cuando publiques.`);
          router.push(`/panel/equipo/${r.data.id}`);
          return;
        }
        handleError(r);
      }
    } catch {
      setFormError(`${SAVE_FAILED} ${NETWORK_ERROR}`);
    } finally {
      if (!leaving) {
        inFlight.current = false;
        setSaving(false);
      }
    }
  }

  function handleError(r: { message: string; field?: string }) {
    if (r.field && Object.hasOwn(EMPTY, r.field)) {
      setConflict(0);
      setErrors({ [r.field]: r.message });
      setFocusRequest({ id: `team-${r.field}` });
    } else {
      setFormError(r.message);
    }
  }

  async function loadLatest() {
    if (!existing || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const r = await getTeamMemberAction(existing.id);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      accept(pick(r.data));
      setPhotoUrl(r.data.photo?.small ?? null);
      setVersion(r.data.version);
      visibleRef.current = r.data.visible;
      setVisible(r.data.visible);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  async function changeVisible(next: boolean, offerUndo = true) {
    if (!existing) return;
    if (visibleInFlight.current) {
      // Por ejemplo, "Deshacer" mientras todavía se oculta: se hace en cuanto termine.
      queuedVisible.current = next;
      toast('Un momento, se está guardando el cambio anterior.', { id: visibleToast() });
      return;
    }
    visibleInFlight.current = true;
    setChangingVisible(true);
    const name = saved.name;
    try {
      const r = await setTeamVisibleAction(existing.id, next);
      if (!r.ok) {
        queuedVisible.current = null;
        toast.error(r.message, { id: visibleToast() });
        return;
      }
      visibleRef.current = next;
      setVisible(next);
      router.refresh();
      // Si hay otro cambio en espera, su aviso reemplaza a este (mismo id): no se juntan avisos repetidos.
      if (queuedVisible.current !== null) return;
      if (!next && offerUndo) {
        toast(`Ocultaste a ${name}. No saldrá en tu página cuando publiques.`, {
          id: visibleToast(),
          duration: 10000,
          action: {
            label: 'Deshacer',
            onClick: () => {
              visibleToastRound.current += 1;
              void changeVisible(true, false);
            },
          },
        });
      } else if (next) toast.success(`${name} volverá a salir en tu página cuando publiques.`, { id: visibleToast() });
    } catch {
      queuedVisible.current = null;
      toast.error(NETWORK_ERROR, { id: visibleToast() });
    } finally {
      visibleInFlight.current = false;
      setChangingVisible(false);
      const queued = queuedVisible.current;
      queuedVisible.current = null;
      if (queued !== null) {
        if (queued !== visibleRef.current) void changeVisible(queued, false);
        else toast.dismiss(visibleToast());
      }
    }
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_332px]">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex min-w-0 flex-col gap-6"
      >
        <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6">
          <LimitedField id="team-name" label="Nombre" max={TEXT_LIMITS.teamName} value={values.name} error={errors.name} busy={saving} readOnly={locked} onChange={(v) => set('name', v)} />
          <LimitedField
            id="team-role"
            label="Rol"
            max={TEXT_LIMITS.teamRole}
            value={values.role}
            error={errors.role}
            busy={saving}
            readOnly={locked}
            onChange={(v) => set('role', v)}
            hint="Por ejemplo Instructora o Co-Fundadora."
          />
          <LimitedField
            id="team-certification"
            label="Certificación"
            max={TEXT_LIMITS.certification}
            value={values.certification}
            error={errors.certification}
            busy={saving}
            readOnly={locked}
            onChange={(v) => set('certification', v)}
            hint="En tu página se ve en mayúsculas, en una sola línea."
          />
          <LimitedField
            id="team-bio"
            label="Bio"
            multiline
            max={TEXT_LIMITS.bio}
            value={values.bio}
            error={errors.bio}
            busy={saving}
            readOnly={locked}
            onChange={(v) => set('bio', v)}
            hint="Opcional. Si la dejas vacía, la tarjeta sale sin bio."
          />
          <fieldset className="flex flex-col gap-3" aria-describedby={errors.kind ? 'team-kind-error' : undefined}>
            <legend className="mb-2 font-medium">Grupo</legend>
            <div className="flex flex-wrap gap-3">
              {TEAM_KINDS.map((k, i) => (
                <label key={k} className={pill}>
                  <input
                    id={i === 0 ? 'team-kind' : undefined}
                    type="radio"
                    name="kind"
                    value={k}
                    checked={values.kind === k}
                    onChange={() => set('kind', k)}
                    disabled={locked}
                    className="sr-only"
                  />
                  <Check className="mr-2 hidden size-4 group-has-[:checked]/pill:block" aria-hidden />
                  {TEAM_KIND_LABELS[k]}
                </label>
              ))}
            </div>
            {errors.kind && (
              <p id="team-kind-error" className="text-destructive">
                {errors.kind}
              </p>
            )}
          </fieldset>
          <PhotoPicker
            purpose="equipo"
            aspect={3 / 4}
            label="Foto"
            currentUrl={photoUrl}
            disabled={locked}
            onUploaded={(p) => {
              set('photoId', p.id);
              setPhotoUrl(p.url);
            }}
          />
          {errors.photoId && (
            <p id="team-photoId" tabIndex={-1} role="alert" className="text-destructive outline-none">
              {errors.photoId}
            </p>
          )}
        </div>

        {conflict > 0 && <ConflictNotice key={conflict} busy={saving} onReload={() => void loadLatest()} onForce={() => void save(true)} />}
        <FormError id="team-form-error" message={formError} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" size="lg" disabled={saving || (!!existing && !dirty)}>
            {saving ? 'Guardando…' : existing ? 'Guardar' : 'Agregar al equipo'}
          </Button>
          {existing && dirty && !saving && <span className="text-base text-muted-foreground">Tienes cambios sin guardar.</span>}
        </div>

        {existing && (
          <section aria-label="Cuenta y visibilidad" className="flex flex-col gap-3 border-t border-border pt-6">
            {existing.linkedAccount ? (
              <p className="text-base text-muted-foreground">
                Ligada a la cuenta de {existing.linkedAccount.name} ({existing.linkedAccount.email}). Desde esa cuenta se pueden proponer cambios a la bio, la certificación y
                la foto.
              </p>
            ) : (
              <p className="text-base text-muted-foreground">
                Sin cuenta ligada. Para poder proponer cambios a este perfil, liga una cuenta desde{' '}
                <Link href="/panel/usuarios" className="text-primary underline">
                  Usuarios
                </Link>
                .
              </p>
            )}
            {visible ? (
              <Button type="button" variant="outline" className="self-start" disabled={changingVisible} onClick={() => void changeVisible(false)}>
                Ocultar de la página
              </Button>
            ) : (
              <>
                <p className="font-medium">Oculta: no sale en tu página.</p>
                <Button type="button" variant="outline" className="self-start" disabled={changingVisible} onClick={() => void changeVisible(true)}>
                  Volver a mostrar
                </Button>
              </>
            )}
          </section>
        )}
      </form>

      <aside aria-labelledby="team-preview-title" className="min-w-0 lg:sticky lg:top-10 lg:self-start">
        <h2 id="team-preview-title" className="mb-3 text-lg font-medium">
          Vista previa
        </h2>
        <WebTeamCard name={values.name} role={values.role} certification={values.certification} bio={values.bio} photoUrl={photoUrl} />
      </aside>
    </div>
  );
}
