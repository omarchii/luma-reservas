'use client';

import { Eye, EyeOff, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConflictNotice } from '@/components/conflict-notice';
import { FormError } from '@/components/form-error';
import { Notice } from '@/components/kit/notice';
import { PageHead } from '@/components/kit/page-head';
import { Pill } from '@/components/kit/pill';
import { Sheet } from '@/components/kit/sheet';
import { SELECT_CLASS } from '@/components/kit/select-class';
import { dismissUndo, showUndo } from '@/components/kit/undo-toast';
import { LimitedField, isFormOverLimit } from '@/components/limited-field';
import { PhotoPicker, type PhotoSources, recropOf } from '@/components/photo-picker';
import { useSaveBar } from '@/components/shell/save-bar-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { type TeamCardField, WebTeamCard } from '@/components/web-preview/team-card';
import type { ActionResult } from '@/lib/action-result';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { useVersionedForm } from '@/lib/hooks/use-versioned-form';
import { NETWORK_ERROR, SAVED_FOR_PUBLISH } from '@/lib/messages';
import { TEAM_KINDS, TEAM_ROLES, roleOfKind, type TeamKind } from '@/lib/team/schemas';
import { cn } from '@/lib/utils';
import { createTeamMemberAction, getTeamMemberAction, removeTeamMemberAction, restoreTeamMemberAction, setTeamVisibleAction, updateTeamMemberAction } from './actions';

/** Sin `role`: sale de `kind` ("Qué es en LÜMA"), en el servidor y en la vista previa. */
export type TeamFormValues = { name: string; certification: string; bio: string; kind: TeamKind; photoId: string | null };
type Existing = {
  id: string;
  version: number;
  visible: boolean;
  photoUrl: string | null;
  /** Las versiones de la foto guardada que usa "Acomodar". */
  photoSources: PhotoSources | null;
  linkedAccount: { name: string; email: string } | null;
  /** Sale en la última publicación: esconderla o quitarla la saca de la página al momento, y mostrarla la regresa. */
  publicada: boolean;
};

const EMPTY: TeamFormValues = { name: '', certification: '', bio: '', kind: 'instructora', photoId: null };

const same = (a: TeamFormValues, b: TeamFormValues) => JSON.stringify(a) === JSON.stringify(b);
const pick = (v: TeamFormValues): TeamFormValues => ({ name: v.name, certification: v.certification, bio: v.bio, kind: v.kind, photoId: v.photoId });

/** Lo que se ve en la tarjeta: lo que destella en la vista previa cuando cambia. */
type CardText = { name: string; role: string; certification: string; bio: string; photo: string | null };
const CARD_FIELDS = ['name', 'role', 'certification', 'bio', 'photo'] as const satisfies readonly TeamCardField[];

const BIO_OVER = 'El texto no cabe en la tarjeta. Quítale unas palabras: lo tachado es lo que sobra.';


/** Ficha de una persona del equipo, con su tarjeta de la web al lado. Sin `existing`, agrega a alguien nuevo. */
export function TeamMemberForm({ initial, existing }: { initial?: TeamFormValues; existing?: Existing }) {
  return existing ? <Ficha initial={initial ?? EMPTY} existing={existing} /> : <NewMember />;
}

type FieldsProps = {
  values: TeamFormValues;
  errors: Record<string, string>;
  saving: boolean;
  locked?: boolean;
  set: <F extends keyof TeamFormValues>(field: F, v: TeamFormValues[F]) => void;
};

/** Nombre, qué es en LÜMA, certificación y bio: lo mismo al agregar y en la ficha. */
function CardFields({ values, errors, saving, locked, set }: FieldsProps) {
  return (
    <>
      <div className="grid gap-5 md:grid-cols-2">
        <LimitedField id="team-name" label="Nombre" max={TEXT_LIMITS.teamName} value={values.name} error={errors.name} busy={saving} readOnly={locked} onChange={(v) => set('name', v)} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="team-kind">Qué es en LÜMA</Label>
          <select
            id="team-kind"
            value={values.kind}
            onChange={(e) => set('kind', e.target.value as TeamKind)}
            disabled={locked || saving}
            aria-invalid={errors.kind ? true : undefined}
            aria-describedby={errors.kind ? 'team-kind-error' : undefined}
            className={SELECT_CLASS}
          >
            {TEAM_KINDS.map((k) => (
              <option key={k} value={k}>
                {TEAM_ROLES[k]}
              </option>
            ))}
          </select>
          {errors.kind && (
            <p id="team-kind-error" role="alert" className="font-medium text-err">
              {errors.kind}
            </p>
          )}
        </div>
      </div>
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
        overMessage={BIO_OVER}
        hint="Opcional. Dos o tres frases: aparecen cuando alguien toca su tarjeta."
      />
    </>
  );
}

function PhotoError({ message }: { message?: string }) {
  return message ? (
    <p id="team-photoId" tabIndex={-1} role="alert" className="font-medium text-err outline-none">
      {message}
    </p>
  ) : null;
}

/** Agregar a alguien: un solo botón, y al guardar se pasa a su ficha. */
function NewMember() {
  const router = useRouter();
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const form = useVersionedForm<TeamFormValues>({
    initial: { value: EMPTY, version: 0 },
    same,
    fieldId: (field) => (Object.hasOwn(EMPTY, field) ? `team-${field}` : null),
    // Se puede mandar aunque no se haya escrito nada: el servidor dice qué falta.
    canSaveUnchanged: true,
    save: async (v) => {
      const r = await createTeamMemberAction(v);
      if (!r.ok) return r;
      router.push(`/panel/equipo/${r.data.id}`);
      // Se queda bloqueado hasta pasar a su ficha, para no agregarla dos veces.
      return { ok: true, data: { value: v, version: null, leaving: true, message: `Listo, agregaste a ${v.name.trim()}. Se verá en tu página cuando publiques.` } };
    },
    load: async () => ({ ok: true, data: null }),
  });
  const { value: values, errors, formError, saving, dirty } = form;
  // Lo escrito mientras se guarda no llegaría a su ficha: se bloquea hasta pasar a ella.
  const locked = saving;
  useUnsavedGuard(dirty);
  const set: FieldsProps['set'] = (field, v) => form.update((cur) => ({ ...cur, [field]: v }), field);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.save();
        }}
        className="flex min-w-0 flex-col gap-6"
      >
        <Card className="gap-5 px-5 md:px-6">
          <CardFields values={values} errors={errors} saving={saving} locked={locked} set={set} />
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
          <PhotoError message={errors.photoId} />
        </Card>
        <FormError id="team-form-error" message={formError} />
        <Button type="submit" size="lg" className="self-start" loading={saving}>
          {saving ? 'Guardando…' : 'Agregar al equipo'}
        </Button>
      </form>
      <aside aria-labelledby="team-preview-title" className="min-w-0 lg:sticky lg:top-22">
        <h2 id="team-preview-title" className="mb-3 text-lg font-medium">
          Vista previa
        </h2>
        <WebTeamCard name={values.name} role={roleOfKind(values.kind)} certification={values.certification} bio={values.bio} photoUrl={photoUrl} />
      </aside>
    </div>
  );
}

/** Ficha de alguien que ya está en el equipo: barra de guardar, vista previa con destello y "Mostrar en tu página". */
function Ficha({ initial, existing }: { initial: TeamFormValues; existing: Existing }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [photoUrl, setPhotoUrl] = useState(existing.photoUrl);
  // La foto de lo guardado: Descartar vuelve a ella.
  const savedPhotoUrl = useRef(existing.photoUrl);
  // La foto a la vista, para saber al guardar cuál se mandó. Se pone junto con setPhotoUrl (showPhoto).
  const photoUrlRef = useRef(photoUrl);
  function showPhoto(url: string | null) {
    photoUrlRef.current = url;
    setPhotoUrl(url);
  }
  // Lo que "Acomodar" necesita de cada foto que pasó por la ficha (la guardada, las subidas y las acomodadas).
  const [sources, setSources] = useState<Record<string, PhotoSources>>(() =>
    initial.photoId && existing.photoSources ? { [initial.photoId]: existing.photoSources } : {},
  );
  const remember = (id: string, src: PhotoSources) => setSources((m) => (m[id] ? m : { ...m, [id]: src }));
  // El aviso "Foto acomodada." con Deshacer: se quita cuando la foto vuelve a cambiar, se guarda o se recarga.
  const photoUndo = useRef<string | null>(null);
  function dropPhotoUndo() {
    if (photoUndo.current) dismissUndo(photoUndo.current);
    photoUndo.current = null;
  }
  // El aviso "Descartaste tus cambios.": se quita al guardar o al recargar, para que su Deshacer no traiga algo viejo.
  const discardUndo = useRef<string | null>(null);
  function dropDiscardUndo() {
    if (discardUndo.current) dismissUndo(discardUndo.current);
    discardUndo.current = null;
  }
  const [visible, setVisible] = useState(existing.visible);
  // Lo que se está guardando (null si nada): el interruptor ya lo muestra y dice "Guardando…".
  const [pendingVisible, setPendingVisible] = useState<boolean | null>(null);
  // El último guardado salió bien (lo lee la barra al terminar).
  const savedOk = useRef(false);

  const form = useVersionedForm<TeamFormValues>({
    initial: { value: initial, version: existing.version },
    same,
    fieldId: (field) => (Object.hasOwn(EMPTY, field) ? `team-${field}` : null),
    save: async (v, version, force) => {
      const sentPhoto = photoUrlRef.current;
      const r = await updateTeamMemberAction(existing.id, v, version ?? 0, force);
      if (!r.ok) return r;
      savedOk.current = true;
      savedPhotoUrl.current = sentPhoto;
      dropPhotoUndo();
      dropDiscardUndo();
      router.refresh();
      return { ok: true, data: { value: pick(r.data.value), version: r.data.version, message: SAVED_FOR_PUBLISH } };
    },
    load: async () => {
      const r = await getTeamMemberAction(existing.id);
      if (!r.ok) return r;
      const url = r.data.photo?.small ?? null;
      if (r.data.photo) remember(r.data.photo.id, { large: r.data.photo.large, original: r.data.photo.original, crop: r.data.photo.crop });
      dropPhotoUndo();
      dropDiscardUndo();
      showPhoto(url);
      savedPhotoUrl.current = url;
      setVisible(r.data.visible);
      return { ok: true, data: { value: pick(r.data), version: r.data.version } };
    },
  });
  const { value: values, saved, errors, formError, conflict, saving, dirty } = form;
  const set: FieldsProps['set'] = (field, v) => {
    // Algo escrito después de descartar: el Deshacer de Descartar ya no debe borrarlo.
    dropDiscardUndo();
    form.update((cur) => ({ ...cur, [field]: v }), field);
  };

  const hasFieldError = Object.keys(errors).length > 0;
  const barError = conflict > 0 ? 'Alguien más cambió esta ficha. Elige abajo qué hacer.' : (formError ?? (hasFieldError ? 'Revisa lo marcado y vuelve a guardar.' : null));

  const bar = useSaveBar({
    dirty,
    // Mientras se guarda "Mostrar en tu página", la barra espera: así no se cruzan las versiones.
    saving: saving || pendingVisible !== null,
    error: barError,
    form: formRef,
    // El aviso de guardado lo da el formulario (useVersionedForm), no la barra.
    savedMessage: null,
    onSave: async () => {
      savedOk.current = false;
      await form.save();
      return savedOk.current;
    },
    onDiscard: () => {
      // Un Deshacer de "Foto acomodada." de antes ya no aplica: pisaría lo descartado.
      dropPhotoUndo();
      dropDiscardUndo();
      const before = { values, photoUrl: photoUrlRef.current };
      form.update(saved, true);
      showPhoto(savedPhotoUrl.current);
      // Deshacer devuelve lo escrito como cambio sin guardar: la barra vuelve a salir.
      discardUndo.current = showUndo('Descartaste tus cambios.', async () => {
        discardUndo.current = null;
        form.update(before.values);
        showPhoto(before.photoUrl);
        return { ok: true, data: undefined };
      }, 'Listo, volvieron tus cambios.');
    },
  });

  // ── Mostrar en tu página: se guarda al momento, con Deshacer. ──
  // Un cambio espera a que termine el anterior (por ejemplo, "Deshacer" mientras todavía se oculta).
  const chain = useRef<Promise<unknown>>(Promise.resolve());

  function applyVisible(next: boolean): Promise<ActionResult<{ version: number }>> {
    const run = async (): Promise<ActionResult<{ version: number }>> => {
      setPendingVisible(next);
      try {
        const r = await setTeamVisibleAction(existing.id, next);
        if (r.ok) {
          setVisible(next);
          // Ocultar o mostrar sube la versión: sin esto, guardar otro campo después sería un falso choque.
          form.setSavedVersion(r.data.version);
          router.refresh();
        }
        return r;
      } catch {
        return { ok: false, message: NETWORK_ERROR };
      } finally {
        setPendingVisible(null);
      }
    };
    const p = chain.current.then(run);
    chain.current = p;
    return p;
  }

  // El último aviso con Deshacer de "Mostrar en tu página", para quitarlo si se quita la ficha.
  const visibleUndo = useRef<string | null>(null);
  async function toggleVisible(next: boolean) {
    const name = saved.name.trim();
    // El aviso con Deshacer sale cuando ya quedó guardado.
    const r = await applyVisible(next);
    if (!r.ok) {
      toast.error(r.message);
      return;
    }
    // Si está en lo publicado, la web cambia al momento (decidido por el usuario el 2026-12-08); si no, espera a «Publicar».
    const p = existing.publicada;
    visibleUndo.current = showUndo(
      next
        ? p
          ? `${name} vuelve a salir en tu página en unos minutos.`
          : `${name} saldrá en tu página cuando publiques.`
        : p
          ? `Ocultaste a ${name}. Deja de salir en tu página en unos minutos.`
          : `Ocultaste a ${name}.`,
      () => applyVisible(!next),
    );
  }

  const shownVisible = pendingVisible ?? visible;

  // ── Quitar del equipo: al momento, sin diálogo, con Deshacer. ──
  const [removing, setRemoving] = useState(false);
  async function removeFromTeam() {
    if (removing || dirty) return;
    setRemoving(true);
    try {
      const r = await removeTeamMemberAction(existing.id, form.savedVersion ?? existing.version);
      if (!r.ok) {
        if (r.code !== 'conflict') {
          toast.error(r.message);
          return;
        }
        // Otra persona la cambió (aquí no hay nada escrito: con cambios el botón va apagado). Se le muestra cómo quedó.
        toast.error('Alguien más cambió esta ficha hace un momento. Revisa cómo quedó y vuelve a quitarla.');
        void form.loadLatest();
        return;
      }
      // No hay cambios sin guardar (el botón va apagado con ellos); se limpia por si llegó algo mientras tanto.
      form.update(saved, true);
      // El aviso de "Ocultaste a…" ya no sirve: su Deshacer chocaría con una ficha que no está.
      if (visibleUndo.current) dismissUndo(visibleUndo.current);
      dropPhotoUndo();
      dropDiscardUndo();
      const { id, name } = r.data;
      router.push('/panel/equipo');
      showUndo(
        existing.publicada ? `Quitaste a ${name} del equipo. Deja de salir en tu página en unos minutos.` : `Quitaste a ${name} del equipo.`,
        () => restoreTeamMemberAction(id),
        `Listo, ${name} volvió al equipo.`,
      );
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setRemoving(false);
    }
  }

  // ── Destello: lo que cambió en la tarjeta destella cuando se deja de escribir. ──
  const card: CardText = { name: values.name, role: roleOfKind(values.kind), certification: values.certification, bio: values.bio, photo: photoUrl };
  const [flash, setFlash] = useState<{ changed: TeamCardField[]; key: number }>({ changed: [], key: 0 });
  const lastCard = useRef(card);
  const cardKey = JSON.stringify(card);
  useEffect(() => {
    const t = setTimeout(() => {
      const now = JSON.parse(cardKey) as CardText;
      const changed = CARD_FIELDS.filter((f) => now[f] !== lastCard.current[f]);
      lastCard.current = now;
      if (changed.length > 0) setFlash((f) => ({ changed, key: f.key + 1 }));
    }, 450);
    return () => clearTimeout(t);
  }, [cardKey]);

  const [previewOpen, setPreviewOpen] = useState(false);
  const preview = (size: 'desktop' | 'phone') => (
    <CardPreview
      size={size}
      visible={shownVisible}
      values={values}
      photoUrl={photoUrl}
      changed={flash.changed}
      flashKey={flash.key}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHead
        eyebrow="Equipo"
        title={saved.name}
        actions={
          <Button type="button" variant="secondary" className="lg:hidden" onClick={() => setPreviewOpen(true)}>
            <Eye aria-hidden className="size-4" />
            Ver su tarjeta
          </Button>
        }
      />
      {!shownVisible && (
        <Notice tone="info" icon={EyeOff}>
          <b className="font-semibold">Oculta de tu página.</b> Su ficha se queda completa, pero no sale en tu página hasta que la vuelvas a mostrar.
        </Notice>
      )}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <form ref={formRef} noValidate onSubmit={bar.onSubmit} className="flex min-w-0 flex-col gap-5">
          <Card className="gap-4 px-5 md:px-6">
            <h2 className="text-[22px]">Foto</h2>
            <PhotoPicker
              purpose="equipo"
              aspect={3 / 4}
              label="Foto"
              labelHidden
              currentUrl={photoUrl}
              recrop={recropOf(values.photoId, values.photoId ? sources[values.photoId] : null)}
              sheetEyebrow={saved.name}
              onUploaded={(p, how) => {
                remember(p.id, { large: p.large, original: p.original, crop: p.crop });
                dropPhotoUndo();
                const before = { id: values.photoId, url: photoUrlRef.current };
                set('photoId', p.id);
                showPhoto(p.url);
                // Queda como cambio sin guardar (con la barra); Deshacer vuelve a la foto de antes en el formulario.
                if (how === 'acomodada') {
                  photoUndo.current = showUndo('Foto acomodada.', async () => {
                    photoUndo.current = null;
                    set('photoId', before.id);
                    showPhoto(before.url);
                    return { ok: true, data: undefined };
                  });
                }
              }}
            />
            <PhotoError message={errors.photoId} />
          </Card>
          <Card className="gap-5 px-5 md:px-6">
            <h2 className="text-[22px]">Lo que dice su tarjeta</h2>
            <CardFields values={values} errors={errors} saving={saving} set={set} />
          </Card>
          {conflict > 0 && (
            <ConflictNotice
              key={conflict}
              busy={saving}
              onReload={() => void form.loadLatest()}
              onForce={() => (isFormOverLimit(formRef.current) ? formRef.current!.requestSubmit() : void form.save(true))}
            />
          )}
          <Card className="gap-3 px-5 py-3 md:px-6 md:py-3">
            <div className="flex min-h-16 items-center justify-between gap-4">
              <div className="min-w-0">
                <p id="team-visible-label" className="font-medium">
                  Mostrar en tu página
                </p>
                <p className="text-base text-muted-foreground" aria-live="polite">
                  {pendingVisible !== null
                    ? 'Guardando…'
                    : shownVisible
                      ? `${saved.name.trim()} sale en la sección del equipo.`
                      : `${saved.name.trim()} no sale en la sección del equipo.`}
                </p>
              </div>
              <Switch
                aria-labelledby="team-visible-label"
                checked={shownVisible}
                disabled={pendingVisible !== null || saving}
                onCheckedChange={(on) => void toggleVisible(on)}
              />
            </div>
          </Card>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="self-start text-err shadow-[inset_0_0_0_1.5px_var(--err)] not-disabled:not-aria-busy:not-aria-disabled:hover:bg-err not-disabled:not-aria-busy:not-aria-disabled:hover:text-white aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
            loading={removing}
            disabled={saving || pendingVisible !== null}
            // Con cambios sin guardar va apagado (aria-disabled, sigue al alcance del Tab) y dice por qué: quitarla los perdería sin aviso.
            aria-disabled={dirty || undefined}
            aria-describedby={dirty ? 'team-remove-dirty' : undefined}
            onClick={() => {
              if (!dirty) void removeFromTeam();
            }}
          >
            {!removing && <Trash2 aria-hidden />}
            {removing ? 'Quitando…' : 'Quitar del equipo'}
          </Button>
          {dirty && (
            <p id="team-remove-dirty" className="-mt-2 text-base text-muted-foreground">
              Guarda o descarta tus cambios para quitarla del equipo.
            </p>
          )}
          <p className="text-base text-muted-foreground">
            {existing.linkedAccount ? (
              <>
                Ligada a la cuenta de {existing.linkedAccount.name} ({existing.linkedAccount.email}). De aquí sale su foto en el panel y, si es coach, puede proponer cambios a su bio, su
                certificación y su foto.
              </>
            ) : (
              <>
                Sin cuenta ligada. Si entra al panel, se liga desde su cuenta en{' '}
                <Link href="/panel/usuarios" className="text-primary underline">
                  Usuarios
                </Link>
                .
              </>
            )}
          </p>
        </form>

        <aside aria-labelledby="team-preview-title" className="hidden min-w-0 lg:sticky lg:top-22 lg:block">
          <div className="mb-3 flex items-center justify-between gap-2.5">
            <h2 id="team-preview-title" className="font-sans text-sm font-medium tracking-[.16em] text-muted-foreground uppercase">
              Su tarjeta en tu página
            </h2>
            <VisibilityPill visible={shownVisible} />
          </div>
          {preview('desktop')}
        </aside>
      </div>

      <Sheet open={previewOpen} onOpenChange={setPreviewOpen} title="Su tarjeta en tu página" description="Así la ven tus alumnas. Nada cambia en tu página hasta que publiques.">
        <div className="flex flex-col items-start gap-3">
          <VisibilityPill visible={shownVisible} />
          {preview('phone')}
        </div>
      </Sheet>
    </div>
  );
}

function VisibilityPill({ visible }: { visible: boolean }) {
  return visible ? (
    <Pill tone="ok">
      <span aria-hidden className="size-2 rounded-full bg-current" />
      Se muestra
    </Pill>
  ) : (
    <Badge variant="line">
      <EyeOff aria-hidden className="size-4" />
      Oculta
    </Badge>
  );
}

function CardPreview({
  size,
  visible,
  values,
  photoUrl,
  changed,
  flashKey,
}: {
  size: 'desktop' | 'phone';
  visible: boolean;
  values: TeamFormValues;
  photoUrl: string | null;
  changed: TeamCardField[];
  flashKey: number;
}) {
  return (
    <div className="relative">
      <div className={cn('transition-[filter,opacity] duration-(--t-base) motion-reduce:transition-none', !visible && 'opacity-45 grayscale')}>
        <WebTeamCard
          size={size}
          name={values.name}
          role={roleOfKind(values.kind)}
          certification={values.certification}
          bio={values.bio}
          photoUrl={photoUrl}
          changed={changed}
          flashKey={flashKey}
        />
      </div>
      {!visible && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-ink">
          <EyeOff aria-hidden className="size-7" />
          <b className="rounded-full bg-surface px-3.5 py-1.5 font-medium">No sale en tu página</b>
        </div>
      )}
    </div>
  );
}
