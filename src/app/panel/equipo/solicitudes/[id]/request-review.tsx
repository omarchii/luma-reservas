'use client';

/* eslint-disable @next/next/no-img-element */
import { ArrowRight, Check, Pencil, Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { FormError } from '@/components/form-error';
import { OVER_LIMIT, limitState } from '@/components/kit/limit-ring';
import { Pill } from '@/components/kit/pill';
import { Segmented } from '@/components/kit/segmented';
import { Sheet } from '@/components/kit/sheet';
import { LimitedField } from '@/components/limited-field';
import { Button } from '@/components/ui/button';
import { WebTeamCard } from '@/components/web-preview/team-card';
import type { ActionResult } from '@/lib/action-result';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { NETWORK_ERROR } from '@/lib/messages';
import { ADJUST_REASONS } from '@/lib/team/adjust-reasons';
import type { ReviewOpts } from '@/lib/team/requests';
import { cn } from '@/lib/utils';
import { approveRequestAction, rejectRequestAction } from '../../actions';

// El mensaje no sale en la página (lo ve la coach en su perfil): por eso no dice "en tu página".
const REASON_OVER = 'Acórtalo para que quepa.';
const REASON_EMPTY = 'Escríbele qué ajustar.';
const CARD = 'rounded-[var(--r-l)] bg-surface p-5 shadow-[0_0_0_1px_var(--line)] lg:p-6';
const EYEBROW = 'text-[13px] leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase';

type Before = { bio: string; certification: string; photoUrl: string | null };
type After = { bio: string | null; certification: string | null; photoUrl: string | null };

/** Lo que cambió en un campo: "Antes" y "Ahora" se distinguen por su título escrito, no solo por el color. */
function Field({ title, before, children }: { title: string; before: React.ReactNode; children: React.ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={CARD}>
      <div className="mb-3.5 flex min-h-8 items-center justify-between gap-3">
        <h2 id={headingId} className="text-[22px]">
          {title}
        </h2>
        <Pill tone="accent">Cambió</Pill>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-[var(--r-m)] bg-tint px-4 py-3.5">
          <p className={cn(EYEBROW, 'mb-1')}>Antes</p>
          {before}
        </div>
        {children}
      </div>
    </section>
  );
}

function Now({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-[var(--r-m)] bg-ok-soft px-4 py-3.5">
      <p className={cn(EYEBROW, 'mb-1')}>Ahora</p>
      {children}
    </div>
  );
}

function Text({ value, muted }: { value: string; muted?: boolean }) {
  return value ? <p className={cn('text-[17px] leading-normal whitespace-pre-line', muted && 'text-muted-foreground')}>{value}</p> : <p className="text-muted-foreground">(vacía)</p>;
}

export function RequestReview({
  id,
  name,
  role,
  seen,
  before,
  after,
  isOwn,
  cannotApprove,
}: {
  id: string;
  name: string;
  role: string;
  seen: ReviewOpts;
  before: Before;
  after: After;
  isOwn: boolean;
  cannotApprove: string | null;
}) {
  const router = useRouter();
  const [bio, setBio] = useState(after.bio ?? '');
  const [certification, setCertification] = useState(after.certification ?? '');
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [view, setView] = useState<'hoy' | 'nueva'>('nueva');
  const [busy, setBusy] = useState<'aprobar' | 'ajuste' | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ field?: string; message?: string }>({});
  const [reloading, startReload] = useTransition();
  const inFlight = useRef(false);
  const conflictRef = useRef<HTMLDivElement>(null);
  const wasEditing = useRef(false);

  const hasText = after.bio !== null || after.certification !== null;
  const adjusted = editing && (bio !== (after.bio ?? '') || certification !== (after.certification ?? ''));
  const dirty = !leaving && (adjusted || reason.trim() !== '');
  useUnsavedGuard(dirty);

  useEffect(() => {
    // Al ajustar, el foco va al primer texto; al dejar su texto, al botón que lo abrió.
    if (editing) document.getElementById(after.certification !== null ? 'review-certification' : 'review-bio')?.focus();
    else if (wasEditing.current) document.getElementById('review-edit')?.focus();
    wasEditing.current = editing;
  }, [editing, after.certification]);
  useEffect(() => {
    if (conflict) conflictRef.current?.focus();
  }, [conflict]);

  async function run(kind: 'aprobar' | 'ajuste', fn: () => Promise<ActionResult<void>>, done: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    setError(null);
    setConflict(null);
    setFieldError({});
    let left = false;
    try {
      const r = await fn();
      if (r.ok) {
        left = true;
        setLeaving(true);
        toast.success(done);
        router.push('/panel/equipo');
      } else if (r.code === 'conflict') {
        setAsking(false);
        setConflict(r.message);
      } else if (r.field === 'bio' || r.field === 'certification') {
        setEditing(true);
        setFieldError({ field: r.field, message: r.message });
        document.getElementById(`review-${r.field}`)?.focus();
      } else if (r.field === 'rejectReason') {
        setFieldError({ field: 'reason', message: r.message });
        document.getElementById('reject-reason')?.focus();
      } else if (kind === 'ajuste') {
        setFieldError({ field: 'reason', message: r.message });
      } else setError(r.message);
    } catch {
      if (kind === 'ajuste') setFieldError({ field: 'reason', message: NETWORK_ERROR });
      else setError(NETWORK_ERROR);
    } finally {
      // Al salir se queda bloqueado para no mandar la respuesta dos veces.
      if (!left) {
        inFlight.current = false;
        setBusy(null);
      }
    }
  }

  // Al escribir en el campo con aviso, el aviso se va: se vuelve a revisar al enviar.
  const edit = (field: string, setter: (v: string) => void) => (v: string) => {
    setter(v);
    setFieldError((e) => (e.field === field ? {} : e));
  };

  /** Aprobar no está en un formulario: si un texto no cabe, se avisa en su campo y no se manda. */
  function overLimit(fields: { field: string; value: string; max: number }[]) {
    const f = fields.find((x) => limitState(x.value, x.max).over > 0);
    if (!f) return false;
    setFieldError({ field: f.field, message: OVER_LIMIT });
    document.getElementById(`review-${f.field}`)?.focus();
    return true;
  }

  function approve() {
    const adj = editing
      ? { ...(after.bio !== null && { bio }), ...(after.certification !== null && { certification }) }
      : {};
    if (
      editing &&
      overLimit([
        ...(after.certification !== null ? [{ field: 'certification', value: certification, max: TEXT_LIMITS.certification }] : []),
        ...(after.bio !== null ? [{ field: 'bio', value: bio, max: TEXT_LIMITS.bio }] : []),
      ])
    )
      return;
    void run('aprobar', () => approveRequestAction(id, adj, seen), `Aprobado. El cambio de ${name} se verá en tu página cuando publiques.`);
  }

  /** Lo de "Pedirle un ajuste": el mensaje es obligatorio; LimitedField detiene el envío si no cabe. */
  function sendAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!reason.trim()) {
      setFieldError({ field: 'reason', message: REASON_EMPTY });
      document.getElementById('reject-reason')?.focus();
      return;
    }
    void run('ajuste', () => rejectRequestAction(id, reason, seen), `Listo. ${name} recibió tu mensaje y puede ajustar su propuesta.`);
  }

  function pick(i: number) {
    setPicked(i);
    setReason(ADJUST_REASONS[i].message);
    setFieldError((e) => (e.field === 'reason' ? {} : e));
    document.getElementById('reject-reason')?.focus();
  }

  function closeAsk(open: boolean) {
    if (open || busy === 'ajuste') return;
    setAsking(false);
    setReason('');
    setPicked(null);
    setFieldError((e) => (e.field === 'reason' ? {} : e));
  }

  function stopEditing() {
    setEditing(false);
    setBio(after.bio ?? '');
    setCertification(after.certification ?? '');
    setFieldError({});
  }

  // Carga lo último guardado; la página vuelve a montar este bloque con los datos nuevos.
  const reload = () => startReload(() => router.refresh());

  const today = { name, role, certification: before.certification, bio: before.bio, photoUrl: before.photoUrl };
  const next = {
    name,
    role,
    certification: after.certification !== null ? certification : before.certification,
    bio: after.bio !== null ? bio : before.bio,
    photoUrl: after.photoUrl ?? before.photoUrl,
  };
  const canDecide = !isOwn;

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8">
      <div className="flex min-w-0 flex-col gap-6">
        <section aria-label="Comparar tarjetas" className={cn(CARD, 'flex flex-col items-center gap-4')}>
          <Segmented
            className="lg:hidden"
            label="Qué versión ver"
            value={view}
            onChange={setView}
            options={[
              { value: 'hoy', label: 'Hoy en tu página' },
              { value: 'nueva', label: 'Como quedaría' },
            ]}
          />
          <div className="grid w-full max-w-[680px] grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center lg:gap-5">
            <div className={cn('flex min-w-0 flex-col items-center gap-2.5', view === 'nueva' && 'max-lg:hidden')}>
              <p className={cn(EYEBROW, 'max-lg:hidden')}>Hoy en tu página</p>
              <WebTeamCard {...today} caption={null} showBio={false} photoAlt="" />
            </div>
            <ArrowRight aria-hidden className="hidden size-6 text-muted-foreground lg:block" />
            <div className={cn('flex min-w-0 flex-col items-center gap-2.5', view === 'hoy' && 'max-lg:hidden')}>
              <p className={cn(EYEBROW, 'max-lg:hidden')}>Como quedaría</p>
              <WebTeamCard {...next} caption={null} showBio={false} photoAlt="" />
            </div>
          </div>
        </section>

        {after.photoUrl && (
          <Field
            title="Foto"
            before={
              before.photoUrl ? <img src={before.photoUrl} alt={`Foto actual de ${name}`} className="aspect-[3/4] w-36 rounded-[var(--r-m)] object-cover" /> : <p className="text-muted-foreground">Sin foto</p>
            }
          >
            <Now>
              <img src={after.photoUrl} alt={`Foto nueva que mandó ${name}`} className="aspect-[3/4] w-36 rounded-[var(--r-m)] object-cover" />
            </Now>
          </Field>
        )}
        {after.certification !== null && (
          <Field title="Certificación" before={<Text value={before.certification} muted />}>
            {editing ? (
              <LimitedField
                id="review-certification"
                label="Ajusta su certificación"
                max={TEXT_LIMITS.certification}
                value={certification}
                onChange={edit('certification', setCertification)}
                busy={busy === 'aprobar'}
                error={fieldError.field === 'certification' ? fieldError.message : undefined}
              />
            ) : (
              <Now>
                <Text value={after.certification} />
              </Now>
            )}
          </Field>
        )}
        {after.bio !== null && (
          <Field title="Presentación" before={<Text value={before.bio} muted />}>
            {editing ? (
              <LimitedField
                id="review-bio"
                label="Ajusta su texto"
                multiline
                max={TEXT_LIMITS.bio}
                value={bio}
                onChange={edit('bio', setBio)}
                busy={busy === 'aprobar'}
                error={fieldError.field === 'bio' ? fieldError.message : undefined}
                hint={`${name} verá cómo quedó en su perfil.`}
              />
            ) : (
              <Now>
                <Text value={after.bio} />
              </Now>
            )}
          </Field>
        )}

        {conflict && (
          <div ref={conflictRef} tabIndex={-1} role="alert" className="flex flex-col gap-3 rounded-[var(--r-l)] bg-warn-soft p-5 text-warn outline-none">
            <p className="font-medium">{conflict}</p>
            <p className="text-base">Carga la versión nueva para ver qué cambió. Lo que ajustaste aquí se pierde.</p>
            <div>
              <Button type="button" variant="outline" onClick={reload} loading={reloading}>
                {reloading ? 'Cargando…' : 'Ver la versión nueva'}
              </Button>
            </div>
          </div>
        )}
        <FormError id="review-error" message={error} />
      </div>

      {/*
        La decisión: en computadora, fija a la derecha; en el celular, una barra pegada abajo (sobre la barra de
        secciones y la tarjeta de Publicar) mientras se recorre la solicitud.
      */}
      <aside
        aria-label="Tu decisión"
        className={cn(
          'z-20 lg:sticky lg:top-10',
          canDecide && 'sticky bottom-[calc(var(--bottom-h)+var(--float-h)+0.75rem)] lg:bottom-auto',
        )}
      >
        <div
          className={cn(
            'flex flex-col gap-3 rounded-[26px] bg-surface p-2.5 shadow-[var(--shadow-lg),0_0_0_1px_var(--line)] lg:rounded-[var(--r-l)] lg:p-6',
            !canDecide && 'p-5',
          )}
        >
          <p className={cn(EYEBROW, 'max-lg:hidden')}>Tu decisión</p>
          {isOwn ? (
            <p>Es tu propia solicitud: tiene que revisarla otra dueña.</p>
          ) : (
            <>
              {cannotApprove ? (
                <p className="px-2 pt-1 text-base lg:p-0">{cannotApprove}</p>
              ) : (
                <p className="text-base text-muted-foreground max-lg:hidden">
                  {editing ? 'Se aprueba con tu versión del texto y se suma a tus cambios sin publicar.' : 'Si apruebas, se suma a tus cambios sin publicar. Todavía no sale en tu página.'}
                </p>
              )}
              <div className="flex flex-wrap gap-2 lg:flex-col">
                {!cannotApprove && (
                  <Button size="lg" className="max-lg:basis-full max-lg:grow" onClick={approve} loading={busy === 'aprobar'} disabled={busy !== null && busy !== 'aprobar'}>
                    <Check aria-hidden />
                    {busy === 'aprobar' ? 'Aprobando…' : editing ? 'Aprobar con mis ajustes' : 'Aprobar'}
                  </Button>
                )}
                {!cannotApprove && hasText && (
                  <Button id="review-edit" variant="secondary" className="flex-1 px-4 lg:flex-none" onClick={() => (editing ? stopEditing() : setEditing(true))} disabled={busy !== null}>
                    {editing ? (
                      'Dejar su texto'
                    ) : (
                      <>
                        <Pencil aria-hidden />
                        Ajustar el texto
                      </>
                    )}
                  </Button>
                )}
                {!editing && (
                  <Button variant="ghost" className="flex-1 px-4 lg:flex-none" onClick={() => setAsking(true)} disabled={busy !== null}>
                    Pedirle un ajuste
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </aside>

      <Sheet
        open={asking}
        onOpenChange={closeAsk}
        title={`Pedirle un ajuste a ${name}`}
        description={`Su perfil en la página se queda como está. ${name} recibe tu mensaje y puede volver a mandarlo.`}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => closeAsk(false)} disabled={busy === 'ajuste'}>
              Cancelar
            </Button>
            <Button type="submit" form="adjust-form" loading={busy === 'ajuste'}>
              <Send aria-hidden />
              {busy === 'ajuste' ? 'Mandando…' : `Mandar a ${name}`}
            </Button>
          </>
        }
      >
        <form id="adjust-form" noValidate onSubmit={sendAdjust} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2.5">
            <p id="adjust-reasons" className="font-medium">
              ¿Qué hay que cambiar?
            </p>
            <div role="group" aria-labelledby="adjust-reasons" className="flex flex-wrap gap-2">
              {ADJUST_REASONS.map((r, i) => (
                <button
                  key={r.label}
                  type="button"
                  aria-pressed={picked === i}
                  onClick={() => pick(i)}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-full border px-4 font-medium outline-none focus-visible:ring-2 focus-visible:ring-(--em) focus-visible:ring-offset-2 motion-safe:transition-[background-color,border-color,color,transform] motion-safe:duration-(--t-fast) motion-safe:active:scale-[.96]',
                    picked === i ? 'border-primary bg-primary text-primary-foreground' : 'border-[var(--field)] bg-surface text-ink hover:border-ink',
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <LimitedField
            id="reject-reason"
            label={`Mensaje para ${name}`}
            multiline
            required
            max={TEXT_LIMITS.rejectReason}
            value={reason}
            onChange={edit('reason', setReason)}
            busy={busy === 'ajuste'}
            error={fieldError.field === 'reason' ? fieldError.message : undefined}
            overMessage={REASON_OVER}
            hint={`${name} lo verá en su perfil. Dile qué cambiar para que sepa qué hacer.`}
          />
        </form>
      </Sheet>
    </div>
  );
}
