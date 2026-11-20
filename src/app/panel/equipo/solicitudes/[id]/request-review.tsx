'use client';

/* eslint-disable @next/next/no-img-element */
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { FormError } from '@/components/form-error';
import { OVER_LIMIT, limitState } from '@/components/kit/limit-ring';
import { LimitedField } from '@/components/limited-field';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { NETWORK_ERROR } from '@/lib/messages';
import type { ReviewOpts } from '@/lib/team/requests';
import { approveRequestAction, rejectRequestAction } from '../../actions';

// El motivo no sale en la página (lo ve la coach en su perfil): por eso no dice "en tu página".
const REASON_OVER = 'Acórtalo para que quepa.';

type Before = { bio: string; certification: string; photoUrl: string | null };
type After = { bio: string | null; certification: string | null; photoUrl: string | null };

/** "Antes" y "Ahora" se distinguen por su título escrito y por el marco, no solo por el color. */
function Pair({ title, name, before, children }: { title: string; name: string; before: React.ReactNode; children: React.ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6">
      <h2 id={headingId} className="font-heading text-2xl">
        {title}
      </h2>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <p className="font-medium text-muted-foreground">Antes: lo que se ve hoy</p>
          <div className="rounded-xl border border-dashed border-border bg-muted/40 p-4">{before}</div>
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-medium text-primary">Ahora: lo que pide {name}</p>
          {children}
        </div>
      </div>
    </section>
  );
}

function Text({ value }: { value: string }) {
  return value ? <p className="whitespace-pre-line">{value}</p> : <p className="text-muted-foreground">(vacía)</p>;
}

export function RequestReview({
  id,
  name,
  seen,
  before,
  after,
  isOwn,
  cannotApprove,
}: {
  id: string;
  name: string;
  seen: ReviewOpts;
  before: Before;
  after: After;
  isOwn: boolean;
  cannotApprove: string | null;
}) {
  const router = useRouter();
  const [bio, setBio] = useState(after.bio ?? '');
  const [certification, setCertification] = useState(after.certification ?? '');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ field?: string; message?: string }>({});
  const [reloading, startReload] = useTransition();
  const inFlight = useRef(false);
  const conflictRef = useRef<HTMLDivElement>(null);
  const rejectButtonRef = useRef<HTMLButtonElement>(null);
  const wasRejecting = useRef(false);

  // Mientras se escribe el motivo, los ajustes no cuentan: se está rechazando, no aprobando.
  const adjusted = !rejecting && (bio !== (after.bio ?? '') || certification !== (after.certification ?? ''));
  const dirty = !leaving && (adjusted || reason.trim() !== '');
  const locked = isOwn || rejecting;
  useUnsavedGuard(dirty);

  useEffect(() => {
    if (rejecting) document.getElementById('reject-reason')?.focus();
    // Al cancelar, el foco vuelve al botón Rechazar.
    else if (wasRejecting.current) rejectButtonRef.current?.focus();
    wasRejecting.current = rejecting;
  }, [rejecting]);
  useEffect(() => {
    if (conflict) conflictRef.current?.focus();
  }, [conflict]);

  async function run(fn: () => Promise<ActionResult<void>>, done: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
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
        setConflict(r.message);
      } else if (r.field === 'bio' || r.field === 'certification') {
        setFieldError({ field: r.field, message: r.message });
        document.getElementById(`review-${r.field}`)?.focus();
      } else setError(r.message);
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      // Al salir se queda bloqueado para no mandar la respuesta dos veces.
      if (!left) {
        inFlight.current = false;
        setBusy(false);
      }
    }
  }

  // Al escribir en el campo con aviso, el aviso se va: se vuelve a revisar al enviar.
  const edit = (field: string, setter: (v: string) => void) => (v: string) => {
    setter(v);
    setFieldError((e) => (e.field === field ? {} : e));
  };

  /** Estos botones no están en un formulario: si un texto no cabe, se avisa en su campo y no se manda. */
  function overLimit(fields: { field: string; value: string; max: number }[]) {
    const f = fields.find((x) => limitState(x.value, x.max).over > 0);
    if (!f) return false;
    setFieldError({ field: f.field, message: f.field === 'reason' ? REASON_OVER : OVER_LIMIT });
    document.getElementById(f.field === 'reason' ? 'reject-reason' : `review-${f.field}`)?.focus();
    return true;
  }

  const approve = () =>
    !overLimit([
      ...(after.certification !== null ? [{ field: 'certification', value: certification, max: TEXT_LIMITS.certification }] : []),
      ...(after.bio !== null ? [{ field: 'bio', value: bio, max: TEXT_LIMITS.bio }] : []),
    ]) &&
    run(
      () => approveRequestAction(id, { ...(after.bio !== null && { bio }), ...(after.certification !== null && { certification }) }, seen),
      `Aprobado. El cambio de ${name} se verá en tu página cuando publiques.`,
    );
  const reject = () => !overLimit([{ field: 'reason', value: reason, max: TEXT_LIMITS.rejectReason }]) && run(() => rejectRequestAction(id, reason, seen), `Listo. ${name} verá que no se aprobó${reason.trim() ? ' y el motivo' : ''}.`);

  // Carga lo último guardado; la página vuelve a montar este bloque con los datos nuevos.
  const reload = () => startReload(() => router.refresh());

  return (
    <div className="flex flex-col gap-6">
      {after.photoUrl && (
        <Pair
          title="Foto"
          name={name}
          before={before.photoUrl ? <img src={before.photoUrl} alt={`Foto actual de ${name}`} className="aspect-[3/4] w-48 rounded-2xl object-cover" /> : <p className="text-muted-foreground">Sin foto</p>}
        >
          <img src={after.photoUrl} alt={`Foto nueva que mandó ${name}`} className="aspect-[3/4] w-48 rounded-2xl border-2 border-primary object-cover" />
        </Pair>
      )}
      {after.certification !== null && (
        <Pair title="Certificación" name={name} before={<Text value={before.certification} />}>
          <LimitedField
            id="review-certification"
            label="Puedes ajustar el texto antes de aprobar"
            max={TEXT_LIMITS.certification}
            value={certification}
            onChange={edit('certification', setCertification)}
            readOnly={locked}
            error={fieldError.field === 'certification' ? fieldError.message : undefined}
          />
        </Pair>
      )}
      {after.bio !== null && (
        <Pair title="Bio" name={name} before={<Text value={before.bio} />}>
          <LimitedField
            id="review-bio"
            label="Puedes ajustar el texto antes de aprobar"
            multiline
            max={TEXT_LIMITS.bio}
            value={bio}
            onChange={edit('bio', setBio)}
            readOnly={locked}
            error={fieldError.field === 'bio' ? fieldError.message : undefined}
          />
        </Pair>
      )}

      {conflict && (
        <div ref={conflictRef} tabIndex={-1} role="alert" className="flex flex-col gap-3 rounded-2xl border border-primary/40 bg-secondary p-5 outline-none">
          <p className="font-medium">{conflict}</p>
          <p className="text-base text-muted-foreground">Carga la versión nueva para ver qué cambió. Lo que ajustaste aquí se pierde.</p>
          <div>
            <Button type="button" variant="outline" onClick={reload} disabled={reloading}>
              {reloading ? 'Cargando…' : 'Ver la versión nueva'}
            </Button>
          </div>
        </div>
      )}
      <FormError id="review-error" message={error} />

      {isOwn ? (
        <p className="rounded-2xl bg-secondary p-5">Es tu propia solicitud: tiene que revisarla otra dueña.</p>
      ) : rejecting ? (
        <div className="flex flex-col gap-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-5">
          <LimitedField
            id="reject-reason"
            label="¿Por qué no? (opcional)"
            multiline
            max={TEXT_LIMITS.rejectReason}
            value={reason}
            onChange={edit('reason', setReason)}
            busy={busy}
            error={fieldError.field === 'reason' ? fieldError.message : undefined}
            overMessage={REASON_OVER}
            hint={`${name} lo verá en su perfil. Escríbelo en palabras simples.`}
          />
          <div className="flex flex-wrap gap-3">
            <Button variant="destructive" onClick={() => void reject()} disabled={busy}>
              {busy ? 'Guardando…' : 'Rechazar solicitud'}
            </Button>
            <Button variant="ghost" 
              onClick={() => {
                setRejecting(false);
                setReason('');
              }}
              disabled={busy}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {cannotApprove && <p className="rounded-2xl bg-secondary p-5">{cannotApprove}</p>}
          <div className="flex flex-wrap gap-3">
            {!cannotApprove && (
              <Button size="lg" onClick={() => void approve()} disabled={busy}>
                {busy ? 'Aprobando…' : 'Aprobar'}
              </Button>
            )}
            <Button ref={rejectButtonRef} size="lg" variant="outline" onClick={() => setRejecting(true)} disabled={busy}>
              Rechazar
            </Button>
          </div>
        </div>
      )}
      {!isOwn && !cannotApprove && <p className="text-base text-muted-foreground">Aprobar no lo publica: el cambio sale en tu página cuando pulses Publicar.</p>}
    </div>
  );
}
