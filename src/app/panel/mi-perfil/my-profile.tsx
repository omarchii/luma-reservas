'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FormError } from '@/components/form-error';
import { LimitedField } from '@/components/limited-field';
import { PhotoPicker } from '@/components/photo-picker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { WebTeamCard } from '@/components/web-preview/team-card';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import { submitProfileAction, withdrawProfileAction } from './actions';
import type { ProfileData } from './profile-data';

type Values = { bio: string; certification: string; photoId: string | null; photoUrl: string | null };
const FIELDS = ['bio', 'certification', 'photoId'] as const;

const same = (a: Values, b: Values) => a.bio === b.bio && a.certification === b.certification && a.photoId === b.photoId;

/** Se parte de lo que pidió (si está en revisión o se rechazó) o, si no, de su perfil actual. */
function startOf(p: ProfileData): Values {
  const base = p.open ?? (p.last?.status === 'rechazada' ? p.last : null);
  return {
    bio: base?.bio ?? p.member.bio,
    certification: base?.certification ?? p.member.certification,
    photoId: base?.photoId ?? null,
    photoUrl: (base?.photoId && base.photoUrl) || p.member.photoUrl,
  };
}

export function MyProfile({ initial }: { initial: ProfileData }) {
  const [profile, setProfile] = useState(initial);
  const [values, setValues] = useState(() => startOf(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'enviar' | 'retirar' | null>(null);
  // El foco va al campo con error después de que el error ya se ve en pantalla.
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null);
  const inFlight = useRef(false);
  // Lo último escrito, para saber al volver del servidor si la persona siguió escribiendo.
  const latest = useRef(values);
  const start = startOf(profile);
  const dirty = !same(values, start);
  const { member, open, last } = profile;
  // Lo de la izquierda es distinto de lo que ya está en la página (photoId solo lleva una foto nueva).
  const differs = values.bio !== member.bio || values.certification !== member.certification || values.photoId !== null;
  // Lo guardado (aprobado) es distinto de lo que hoy sale en la página: se muestran los dos.
  const published = profile.publishedCard;
  const savedDiffers = !!published && (published.name !== member.name || published.role !== member.role || published.bio !== member.bio || published.certification !== member.certification || published.photoUrl !== member.photoUrl);
  const photoChanged = !!published && published.photoUrl !== member.photoUrl;
  // Si la ficha se ocultó después de la última publicación, al publicar dejará de salir.
  const hiddenSince = !!published && !member.visible;
  const noteText = hiddenSince
    ? 'Ocultaron tu ficha después de la última publicación. Cuando una dueña publique, ya no saldrás en la página.'
    : profile.approvedUnpublished && last?.status === 'aprobada'
      ? `Aprobaron tu cambio de ${last.changes} (${last.when}). Se verá en tu página cuando una dueña publique. No tienes que hacer nada más.`
      : 'Estos cambios ya están guardados. Se verán en tu página cuando una dueña publique.';
  useUnsavedGuard(dirty);

  // La página se volvió a cargar desde el servidor (por ejemplo, al guardar): se toma lo nuevo sin perder lo que se escribe.
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setProfile(initial);
    // Al retirar se conserva lo escrito: no se reemplaza aunque la página llegue antes que la respuesta.
    if (!dirty && busy !== 'retirar') {
      setValues(startOf(initial));
    }
  }

  // Un ref no se puede cambiar durante el render: se copia antes de que el navegador pinte, así ningún
  // envío o tecla alcanza a leer el valor viejo después de que la página reemplazó lo escrito.
  useLayoutEffect(() => {
    latest.current = values;
  }, [values]);

  useEffect(() => {
    if (!focusRequest) return;
    // En la foto, el foco va al botón "Cambiar foto" o "Elegir foto" del selector.
    const el = document.getElementById(focusRequest.id);
    (el?.querySelector<HTMLElement>('button') ?? el)?.focus();
  }, [focusRequest]);

  function set(field: 'bio' | 'certification', v: string) {
    const next = { ...latest.current, [field]: v };
    latest.current = next;
    setValues(next);
    setErrors((e) => {
      if (!(field in e)) return e;
      const n = { ...e };
      delete n[field];
      return n;
    });
  }

  /** `id` null = dejar la foto que ya tiene. */
  function setPhoto(id: string | null, url: string | null) {
    const next = { ...latest.current, photoId: id, photoUrl: url };
    latest.current = next;
    setValues(next);
    setErrors((e) => {
      if (!('photoId' in e)) return e;
      const n = { ...e };
      delete n.photoId;
      return n;
    });
  }

  /** Lo que devolvió el servidor. Lo escrito se reemplaza por lo guardado solo si no cambió desde el envío. */
  function accept(next: ProfileData | null, sent: Values) {
    if (!next) return;
    setProfile(next);
    if (same(latest.current, sent)) {
      const v = startOf(next);
      latest.current = v;
      setValues(v);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy('enviar');
    setFormError(null);
    const sent = latest.current;
    try {
      const r = await submitProfileAction({ bio: sent.bio, certification: sent.certification, photoId: sent.photoId });
      if (r.ok) {
        setErrors({});
        accept(r.data.profile, sent);
        toast.success(r.data.replaced ? 'Listo, corregiste tu solicitud. Una dueña la revisará.' : 'Listo. Una dueña revisará tus cambios.');
      } else if (r.field && (FIELDS as readonly string[]).includes(r.field)) {
        setErrors({ [r.field]: r.message });
        setFocusRequest({ id: `perfil-${r.field}` });
      } else setFormError(r.message);
    } catch {
      setFormError(`${SAVE_FAILED} ${NETWORK_ERROR}`);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  async function withdraw() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy('retirar');
    setFormError(null);
    try {
      const r = await withdrawProfileAction();
      if (r.ok) {
        // Lo escrito se queda en el formulario por si lo quiere mandar después.
        setErrors({});
        if (r.data.profile) setProfile(r.data.profile);
        setFocusRequest({ id: 'mi-perfil-title' });
        toast.success('Retiraste tu solicitud. Tu perfil sigue igual. Lo que escribiste sigue abajo mientras no salgas de esta página.');
      } else toast.error(r.message);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {open && (
        <div className="flex flex-col gap-4 rounded-2xl bg-secondary p-5">
          <div className="flex flex-col gap-1">
            <p role="status">
              <Badge className="mr-2">En revisión</Badge>
              Pediste cambiar {open.changes} ({open.when}). Una dueña lo revisará.
            </p>
            <p className="text-base text-muted-foreground">Mientras tanto, puedes corregir tu solicitud abajo o retirarla.</p>
          </div>
          <Button type="button" variant="outline" className="self-start" onClick={() => void withdraw()} disabled={busy !== null}>
            {busy === 'retirar' ? 'Retirando…' : 'Retirar solicitud'}
          </Button>
        </div>
      )}
      {!open && last?.status === 'rechazada' && (
        <div role="status" className="flex flex-col gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-5">
          <p className="font-medium">
            No se aprobó tu cambio de {last.changes} ({last.when}).
          </p>
          {last.reason && <p>Motivo: {last.reason}</p>}
          <p className="text-base text-muted-foreground">Abajo está lo que mandaste. Puedes corregirlo y enviarlo otra vez.</p>
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-[1fr_332px]">
        <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6">
            <p className="text-base text-muted-foreground">
              {member.name} · {member.role}. Tu nombre y tu rol los cambia una dueña.
            </p>
            <LimitedField
              id="perfil-certification"
              label="Certificación"
              max={TEXT_LIMITS.certification}
              value={values.certification}
              error={errors.certification}
              busy={busy === 'enviar'}
              onChange={(v) => set('certification', v)}
              hint="En la página se ve en mayúsculas, en una sola línea."
            />
            <LimitedField
              id="perfil-bio"
              label="Bio"
              multiline
              max={TEXT_LIMITS.bio}
              value={values.bio}
              error={errors.bio}
              busy={busy === 'enviar'}
              onChange={(v) => set('bio', v)}
              hint="Cuenta en pocas palabras quién eres y cómo das tus clases."
            />
            <div id="perfil-photo" className="contents">
              <PhotoPicker purpose="equipo" aspect={3 / 4} label="Foto" currentUrl={values.photoUrl} disabled={busy !== null} onUploaded={(p) => setPhoto(p.id, p.url)} />
            </div>
            {values.photoId !== null && (
              <Button
                type="button"
                variant="ghost"
                className="self-start"
                disabled={busy !== null}
                onClick={() => {
                  setPhoto(null, member.photoUrl);
                  setFocusRequest({ id: 'perfil-photo' });
                }}
              >
                Dejar mi foto actual
              </Button>
            )}
            {errors.photoId && (
              <p id="perfil-photoId" tabIndex={-1} role="alert" className="text-destructive outline-none">
                {errors.photoId}
              </p>
            )}
          </div>
          <FormError id="perfil-form-error" message={formError} />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="lg" disabled={busy !== null || !differs || (!!open && !dirty)}>
              {busy === 'enviar' ? 'Enviando…' : open ? 'Guardar corrección' : 'Enviar para revisión'}
            </Button>
            {dirty && busy === null && <span className="text-base text-muted-foreground">Tienes cambios sin enviar.</span>}
          </div>
        </form>

        <div className="flex min-w-0 flex-col gap-8 lg:sticky lg:top-10 lg:self-start">
          {differs && (
            <section aria-labelledby="perfil-preview-title">
              <h2 id="perfil-preview-title" className="mb-3 text-lg font-medium">
                Cómo quedaría
              </h2>
              <WebTeamCard name={member.name} role={member.role} certification={values.certification} bio={values.bio} photoUrl={values.photoUrl} />
            </section>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-8 md:grid md:grid-cols-2 md:items-start md:gap-10">
        {savedDiffers || hiddenSince ? (
          <>
            <section aria-labelledby="perfil-web-title">
              <h2 id="perfil-web-title" className="mb-3 text-lg font-medium">
                Hoy en tu página
              </h2>
              <WebTeamCard
                name={published!.name}
                role={published!.role}
                certification={published!.certification}
                bio={published!.bio}
                photoUrl={published!.photoUrl}
                caption="Así sale hoy en tu página."
                photoAlt="Tu foto que sale hoy en la página"
              />
            </section>
            <section aria-labelledby="perfil-now-title">
              <h2 id="perfil-now-title" className="mb-3 text-lg font-medium">
                {profile.pendingTitle}
              </h2>
              <p className="mb-3 rounded-2xl bg-secondary p-4 text-base">{noteText}</p>
              {!hiddenSince && (
                <WebTeamCard
                  name={member.name}
                  role={member.role}
                  certification={member.certification}
                  bio={member.bio}
                  photoUrl={member.photoUrl}
                  caption="Así se verá cuando una dueña publique."
                  photoAlt={photoChanged ? 'Tu foto nueva, sin publicar todavía' : 'Tu foto en tu perfil'}
                />
              )}
            </section>
          </>
        ) : (
          <section aria-labelledby="perfil-now-title" className="md:col-span-2 md:max-w-[332px]">
            <h2 id="perfil-now-title" className="mb-3 text-lg font-medium">
              {published ? 'Así te ven hoy en tu página' : member.visible ? profile.pendingTitle : 'Tu perfil ahora'}
            </h2>
            {!published && !member.visible && <p className="mb-3 rounded-2xl bg-secondary p-4 text-base">Hoy no sales en la página.</p>}
            <WebTeamCard
              name={member.name}
              role={member.role}
              certification={member.certification}
              bio={member.bio}
              photoUrl={member.photoUrl}
              caption={published ? 'Así sale hoy en tu página. Allá la bio aparece sobre la foto al tocarla o al pasar el ratón.' : null}
              photoAlt="Tu foto en tu perfil"
            />
          </section>
        )}
      </div>
    </div>
  );
}
