'use client';

import { Clock, Eye, Pencil, Undo2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { Avatar } from '@/components/kit/avatar';
import { limitState } from '@/components/kit/limit-ring';
import { Notice } from '@/components/kit/notice';
import { PageHead } from '@/components/kit/page-head';
import { Pill } from '@/components/kit/pill';
import { ProposalSteps, type ProposalStage } from '@/components/kit/proposal-steps';
import { Segmented } from '@/components/kit/segmented';
import { Sheet } from '@/components/kit/sheet';
import { showUndo } from '@/components/kit/undo-toast';
import { LimitedField } from '@/components/limited-field';
import { PhotoPicker } from '@/components/photo-picker';
import { useSaveBar } from '@/components/shell/save-bar-context';
import { Button } from '@/components/ui/button';
import { WebTeamCard } from '@/components/web-preview/team-card';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { NETWORK_ERROR } from '@/lib/messages';
import { submitProfileAction, withdrawProfileAction } from './actions';
import type { ProfileData } from './profile-data';

type Values = { bio: string; certification: string; photoId: string | null; photoUrl: string | null };
type Card = { name: string; role: string; certification: string; bio: string; photoUrl: string | null };
const FIELDS = ['bio', 'certification', 'photoId'] as const;
const SEND_FAILED = 'No se pudo mandar. Lo que escribiste sigue aquí. Intenta de nuevo.';

const same = (a: Values, b: Values) => a.bio === b.bio && a.certification === b.certification && a.photoId === b.photoId;
const sameCard = (a: Card, b: Card) => a.name === b.name && a.role === b.role && a.certification === b.certification && a.bio === b.bio && a.photoUrl === b.photoUrl;

/** Se parte de lo que pidió (si está en revisión o le pidieron un ajuste) o, si no, de su perfil actual. */
function startOf(p: ProfileData): Values {
  const base = p.open ?? (p.last?.status === 'rechazada' ? p.last : null);
  return {
    bio: base?.bio ?? p.member.bio,
    certification: base?.certification ?? p.member.certification,
    photoId: base?.photoId ?? null,
    photoUrl: (base?.photoId && base.photoUrl) || p.member.photoUrl,
  };
}

/**
 * Su tarjeta como en la página. Si lo de hoy y lo que propone son distintos, un selector cambia entre
 * "Hoy en tu página" y "Como quedaría". En computadora va a la derecha; en el celular, en una hoja.
 */
function CardPreview({ profile, values, show, onShow, headingId }: { profile: ProfileData; values: Values; show: 'hoy' | 'nueva'; onShow: (v: 'hoy' | 'nueva') => void; headingId?: string }) {
  const { member, publishedCard: today } = profile;
  // La ficha se ocultó después de la última publicación: al publicar dejará de salir.
  const hiddenSince = !!today && !member.visible;
  const next: Card | null = hiddenSince || !member.visible ? null : { name: member.name, role: member.role, certification: values.certification, bio: values.bio, photoUrl: values.photoUrl };
  const compare = !!today && !!next && !sameCard(today, next);
  const shown = compare ? (show === 'hoy' ? today : next) : (today ?? next);
  const pending = !!profile.open || !same(values, { bio: member.bio, certification: member.certification, photoId: null, photoUrl: null });
  const caption = shown === today ? 'Así sales hoy en tu página.' : pending ? 'Así quedaría si la aprueban.' : 'Así se verá cuando una dueña publique.';
  const note = hiddenSince
    ? 'Ocultaron tu ficha después de la última publicación. Cuando una dueña publique, ya no saldrás en la página.'
    : !today && !member.visible
      ? 'Hoy no sales en la página.'
      : !today
        ? `Todavía no sales en la página. ${profile.pendingTitle}:`
        : null;
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        {headingId ? (
          <h2 id={headingId} className="font-sans text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">
            Tu tarjeta
          </h2>
        ) : (
          <span />
        )}
        {compare ? (
          <Segmented
            label="Qué versión ver"
            value={show}
            onChange={onShow}
            options={[
              { value: 'hoy', label: 'Hoy en tu página' },
              { value: 'nueva', label: 'Como quedaría' },
            ]}
          />
        ) : (
          today &&
          !hiddenSince && (
            <Pill tone="ok">
              <span aria-hidden className="size-2 rounded-full bg-ok" />
              En vivo
            </Pill>
          )
        )}
      </div>
      {note && <p className="rounded-[var(--r-m)] bg-tint p-4 text-base">{note}</p>}
      {shown && (
        <WebTeamCard
          name={shown.name}
          role={shown.role}
          certification={shown.certification}
          bio={shown.bio}
          photoUrl={shown.photoUrl}
          caption={caption}
          photoAlt={shown === today ? 'Tu foto que sale hoy en la página' : 'Tu foto en la propuesta'}
        />
      )}
    </div>
  );
}

export function MyProfile({ initial }: { initial: ProfileData }) {
  const [profile, setProfile] = useState(initial);
  const [values, setValues] = useState(() => startOf(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'enviar' | 'retirar' | null>(null);
  // "Corregir y mandar otra vez": la barra sale aunque no cambie nada, para mandarla tal cual.
  const [resend, setResend] = useState(false);
  const [show, setShow] = useState<'hoy' | 'nueva'>('nueva');
  const [sheetOpen, setSheetOpen] = useState(false);
  // El foco va al campo con error después de que el error ya se ve en pantalla.
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const withdrawing = useRef(false);
  // Lo último escrito, para saber al volver del servidor si la persona siguió escribiendo.
  const latest = useRef(values);
  const start = startOf(profile);
  const { member, open, last } = profile;
  const dirty = !same(values, start) || resend;
  const adjust = !open && last?.status === 'rechazada' ? last : null;
  const approved = !open && !adjust && profile.approvedUnpublished && last?.status === 'aprobada' ? last : null;
  const stage: ProposalStage = open ? 'review' : adjust ? 'adjust' : approved ? 'approved' : dirty ? 'editing' : 'idle';
  const over = limitState(values.bio, TEXT_LIMITS.bio).over > 0 || limitState(values.certification, TEXT_LIMITS.certification).over > 0;

  // La página se volvió a cargar desde el servidor (por ejemplo, al mandar): se toma lo nuevo sin perder lo que se escribe.
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setProfile(initial);
    // Al retirar, la respuesta decide qué queda en el formulario: no se adelanta la página.
    if (!dirty && busy !== 'retirar') setValues(startOf(initial));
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

  function update(next: Values, field: string) {
    latest.current = next;
    setValues(next);
    setShow('nueva');
    setFormError(null);
    setErrors((e) => {
      if (!(field in e)) return e;
      const n = { ...e };
      delete n[field];
      return n;
    });
  }
  const set = (field: 'bio' | 'certification', v: string) => update({ ...latest.current, [field]: v }, field);
  /** `id` null = dejar la foto que ya tiene. */
  const setPhoto = (id: string | null, url: string | null) => update({ ...latest.current, photoId: id, photoUrl: url }, 'photoId');

  /** Lo que devolvió el servidor. Lo escrito se reemplaza por lo nuevo solo si no cambió desde el envío. */
  function accept(next: ProfileData | null, sent: Values) {
    if (!next) return;
    setProfile(next);
    if (same(latest.current, sent)) {
      const v = startOf(next);
      latest.current = v;
      setValues(v);
    }
  }

  async function send(): Promise<boolean> {
    setBusy('enviar');
    setFormError(null);
    const sent = latest.current;
    try {
      const r = await submitProfileAction({ bio: sent.bio, certification: sent.certification, photoId: sent.photoId });
      if (r.ok) {
        setErrors({});
        setResend(false);
        accept(r.data.profile, sent);
        toast.success(r.data.replaced ? 'Listo, corregiste tu propuesta. Una dueña la revisará.' : 'Propuesta mandada. Te avisamos cuando la revisen.');
        return true;
      }
      if (r.field && (FIELDS as readonly string[]).includes(r.field)) {
        setErrors({ [r.field]: r.message });
        setFocusRequest({ id: `perfil-${r.field}` });
      }
      setFormError(r.message);
      return false;
    } catch {
      setFormError(`${SEND_FAILED} ${NETWORK_ERROR}`);
      return false;
    } finally {
      setBusy(null);
    }
  }

  function discard() {
    const v = startOf(profile);
    latest.current = v;
    setValues(v);
    setErrors({});
    setFormError(null);
    setResend(false);
    toast('Descartaste tus cambios.');
  }

  const bar = useSaveBar({
    dirty,
    saving: busy === 'enviar',
    error: formError,
    onSave: send,
    onDiscard: discard,
    form: formRef,
    savedMessage: null,
    labels: { text: over ? 'Tu texto no cabe todavía' : 'Cambios sin mandar', save: open ? 'Mandar corrección' : 'Mandar a revisión', saving: 'Mandando…' },
  });

  /**
   * Retirar es al momento, con Deshacer: vuelve a mandar la misma propuesta. La foto que propuso no se
   * borra al retirar (la solicitud retirada la sigue usando), así que se puede volver a mandar igual.
   */
  async function withdraw() {
    if (!open || withdrawing.current || busy) return;
    withdrawing.current = true;
    setBusy('retirar');
    const again = { bio: open.bio ?? member.bio, certification: open.certification ?? member.certification, photoId: open.photoId };
    const wasDirty = dirty;
    try {
      const r = await withdrawProfileAction();
      if (r.ok) {
        const next = r.data.profile;
        if (next) {
          setProfile(next);
          // Si estaba corrigiendo algo, lo escrito se queda (y la barra con ello); si no, vuelve a su perfil.
          if (!wasDirty) {
            const v = startOf(next);
            latest.current = v;
            setValues(v);
          }
        }
        setErrors({});
        setFormError(null);
        setFocusRequest({ id: 'mi-perfil-title' });
        showUndo(
          'Retiraste tu propuesta. Tu perfil queda como estaba.',
          async () => {
            const sent = latest.current;
            const back = await submitProfileAction(again);
            if (back.ok) accept(back.data.profile, sent);
            return back;
          },
          'Listo, tu propuesta volvió a revisión.',
        );
      } else toast.error(r.message);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      withdrawing.current = false;
      setBusy(null);
    }
  }

  function correct() {
    setResend(true);
    setShow('nueva');
    setFocusRequest({ id: 'perfil-bio' });
  }

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageHead
        id="mi-perfil-title"
        eyebrow="Mi perfil"
        title="Así te ven en"
        highlight="LÜMA"
        description="Tu foto y tu texto en lumapilates.mx. Lo que cambies pasa primero por una dueña."
        actions={
          <Button type="button" variant="secondary" className="lg:hidden" onClick={() => setSheetOpen(true)}>
            <Eye aria-hidden />
            Ver mi tarjeta
          </Button>
        }
      />

      <section aria-label="Tu propuesta" className="flex flex-col gap-4 rounded-[var(--r-l)] bg-surface p-5 shadow-[0_0_0_1px_var(--line)] lg:p-6">
        <ProposalSteps stage={stage} reviewers={profile.reviewers} />
        <div role="status" className="empty:hidden">
          {open && (
            <Notice tone="ok" icon={Clock}>
              <p>
                <b className="font-semibold">Tu propuesta está en revisión.</b> Pediste cambiar {open.changes} ({open.when}). Te avisamos en cuanto te respondan.
              </p>
              <p>Mientras tanto, en la página sigue tu perfil de siempre. Si quieres, puedes corregirla abajo.</p>
              <Button type="button" variant="outline" size="sm" className="mt-2.5" onClick={() => void withdraw()} disabled={busy !== null} aria-busy={busy === 'retirar' || undefined}>
                <Undo2 aria-hidden />
                {busy === 'retirar' ? 'Retirando…' : 'Retirar mi propuesta'}
              </Button>
            </Notice>
          )}
          {adjust && (
            <div className="flex flex-col gap-3 rounded-[var(--r-m)] bg-warn-soft px-4 py-3.5 text-warn motion-safe:animate-in motion-safe:fade-in-0">
              <div className="flex items-center gap-3.5">
                {adjust.reviewer?.photoUrl ? (
                  <ArchPortrait src={adjust.reviewer.photoUrl} alt="" size="sm" />
                ) : (
                  <Avatar name={adjust.reviewer?.name ?? 'Dueña'} className="bg-surface/70" />
                )}
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <b className="font-semibold">{adjust.reviewer ? `${adjust.reviewer.name} te pidió un ajuste.` : 'Te pidieron un ajuste.'}</b>
                    <Pill tone="warn" className="bg-surface/60">
                      Ajuste pedido
                    </Pill>
                  </p>
                  <p className="text-base">
                    A tu cambio de {adjust.changes} ({adjust.when}).
                  </p>
                </div>
              </div>
              {adjust.reason ? (
                <blockquote className="font-heading text-[19px] leading-[1.35] text-ink">“{adjust.reason}”</blockquote>
              ) : (
                <p className="text-base">Revisa lo que mandaste y mándalo otra vez.</p>
              )}
              <Button type="button" size="sm" className="self-start" onClick={correct} disabled={busy !== null}>
                <Pencil aria-hidden />
                Corregir y mandar otra vez
              </Button>
            </div>
          )}
          {approved && (
            <Notice tone="ok">
              Aprobaron tu cambio de {approved.changes} ({approved.when}). Se verá en tu página cuando una dueña publique. No tienes que hacer nada más.
            </Notice>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8">
        <form ref={formRef} onSubmit={bar.onSubmit} noValidate className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="perfil-foto-title" className="rounded-[var(--r-l)] bg-surface p-5 shadow-[0_0_0_1px_var(--line)] lg:p-6">
            <h2 id="perfil-foto-title" className="mb-3.5 text-[22px]">
              Tu foto
            </h2>
            <div id="perfil-photo" className="flex flex-col gap-3">
              <PhotoPicker purpose="equipo" aspect={3 / 4} label="Foto" currentUrl={values.photoUrl} disabled={busy !== null} onUploaded={(p) => setPhoto(p.id, p.url)} />
              <p className="text-base text-muted-foreground">De pie o de medio cuerpo, con buena luz.</p>
            </div>
            {values.photoId !== null && (
              <Button
                type="button"
                variant="ghost"
                className="mt-2"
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
              <p id="perfil-photoId" tabIndex={-1} aria-invalid="true" className="mt-2 text-err-ink outline-none">
                {errors.photoId}
              </p>
            )}
          </section>

          <section aria-labelledby="perfil-texto-title" className="flex flex-col gap-5 rounded-[var(--r-l)] bg-surface p-5 shadow-[0_0_0_1px_var(--line)] lg:p-6">
            <h2 id="perfil-texto-title" className="text-[22px]">
              Lo que dice tu tarjeta
            </h2>
            <p className="text-base text-muted-foreground">
              Sales como <b className="font-medium text-ink">{member.name}</b>, {member.role}. Tu nombre y tu rol los cambia una dueña.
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
              label="Tu presentación"
              multiline
              max={TEXT_LIMITS.bio}
              value={values.bio}
              error={errors.bio}
              busy={busy === 'enviar'}
              onChange={(v) => set('bio', v)}
              overMessage="No cabe en la tarjeta. Quítale unas palabras para poder mandarla."
              hint="Dos o tres frases, como si te presentaras con una alumna nueva."
            />
          </section>
        </form>

        <section aria-labelledby="perfil-tarjeta-title" className="hidden lg:sticky lg:top-10 lg:block">
          <CardPreview profile={profile} values={values} show={show} onShow={setShow} headingId="perfil-tarjeta-title" />
        </section>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title="Tu tarjeta">
        <CardPreview profile={profile} values={values} show={show} onShow={setShow} />
      </Sheet>
    </div>
  );
}
