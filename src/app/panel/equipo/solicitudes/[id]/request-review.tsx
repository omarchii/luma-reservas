'use client';

/* eslint-disable @next/next/no-img-element */
import { Check, Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { FormError } from '@/components/form-error';
import { OVER_LIMIT, limitState } from '@/components/kit/limit-ring';
import { Notice } from '@/components/kit/notice';
import { LimitedField } from '@/components/limited-field';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { PreguntaAlSalir } from '@/components/kit/guardar';
import { NETWORK_ERROR } from '@/lib/messages';
import type { ReviewOpts } from '@/lib/team/requests';
import { cn } from '@/lib/utils';
import { approveRequestAction, rejectRequestAction } from '../../actions';
import { AdjustSheet } from './adjust-sheet';
import { REVIEW_TITLE_ID, focusNext, takeFocus } from './answer-focus';
import { CompareCards, EYEBROW, Field, Now, Text } from './review-parts';
import { siRedirige } from '@/lib/panel/sin-sesion';

const REASON_EMPTY = 'Escríbele qué ajustar.';

type Before = { bio: string; certification: string; photoUrl: string | null };
type After = { bio: string | null; certification: string | null; photoUrl: string | null };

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
  const [view, setView] = useState<'hoy' | 'nueva'>('nueva');
  const [busy, setBusy] = useState<'aprobar' | 'ajuste' | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ field?: string; message?: string }>({});
  // A dónde va el foco, cuando el campo (y su aviso) ya se pintó.
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null);
  const [reloading, startReload] = useTransition();
  const inFlight = useRef(false);
  const conflictRef = useRef<HTMLDivElement>(null);
  const wasEditing = useRef(false);
  // El campo que debe recibir el foco por un aviso, mientras todavía no se pinta.
  const pendingFocus = useRef<string | null>(null);

  const hasText = after.bio !== null || after.certification !== null;
  const adjusted = editing && (bio !== (after.bio ?? '') || certification !== (after.certification ?? ''));
  const dirty = !leaving && (adjusted || reason.trim() !== '');

  useEffect(() => {
    // Al ajustar, el foco va al primer texto; al dejar su texto, al botón que lo abrió. Si se abrió por un
    // aviso del servidor, el foco ya va a ese campo (pendingFocus) y aquí no se toca.
    if (editing && !wasEditing.current && !pendingFocus.current) setFocusRequest({ id: after.certification !== null ? 'review-certification' : 'review-bio' });
    else if (!editing && wasEditing.current) setFocusRequest({ id: 'review-edit' });
    wasEditing.current = editing;
  }, [editing, after.certification]);
  useEffect(() => {
    if (!focusRequest) return;
    pendingFocus.current = null;
    document.getElementById(focusRequest.id)?.focus();
  }, [focusRequest]);
  useEffect(() => {
    if (conflict) conflictRef.current?.focus();
  }, [conflict]);
  // Recién deshecha la aprobación, el foco va al título de la revisión.
  useEffect(() => {
    if (takeFocus('revision', id)) document.getElementById(REVIEW_TITLE_ID)?.focus({ preventScroll: true });
  }, [id]);

  /** Marca el campo con su aviso y le pide el foco para cuando ya se vea. */
  function fieldFail(field: 'bio' | 'certification' | 'reason', message: string) {
    const target = field === 'reason' ? 'reject-reason' : `review-${field}`;
    pendingFocus.current = target;
    setFieldError({ field, message });
    setFocusRequest({ id: target });
  }

  async function run(kind: 'aprobar' | 'ajuste', fn: () => Promise<ActionResult<void>>) {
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
        // La página misma cuenta lo que pasó: pasa a "Aprobado" o "Mensaje mandado", con el foco en su título.
        focusNext({ target: 'respuesta', id });
        router.refresh();
      } else if (r.code === 'conflict') {
        setAsking(false);
        setConflict(r.message);
      } else if (r.field === 'bio' || r.field === 'certification') {
        setEditing(true);
        fieldFail(r.field, r.message);
      } else if (r.field === 'rejectReason' || kind === 'ajuste') {
        fieldFail('reason', r.message);
      } else setError(r.message);
    } catch (e) {
      await siRedirige(e);
      if (kind === 'ajuste') fieldFail('reason', NETWORK_ERROR);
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

  function approve() {
    const adj = editing ? { ...(after.bio !== null && { bio }), ...(after.certification !== null && { certification }) } : {};
    if (editing) {
      // Aprobar no está en un formulario: si un texto no cabe, se avisa en su campo y no se manda.
      const over = [
        ...(after.certification !== null ? [{ field: 'certification' as const, value: certification, max: TEXT_LIMITS.certification }] : []),
        ...(after.bio !== null ? [{ field: 'bio' as const, value: bio, max: TEXT_LIMITS.bio }] : []),
      ].find((x) => limitState(x.value, x.max).over > 0);
      if (over) return fieldFail(over.field, OVER_LIMIT);
    }
    void run('aprobar', () => approveRequestAction(id, adj, seen));
  }

  /** El mensaje es obligatorio; LimitedField detiene el envío si no cabe. Se borra solo al mandarlo. */
  function sendAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!reason.trim()) return fieldFail('reason', REASON_EMPTY);
    void run('ajuste', () => rejectRequestAction(id, reason, seen));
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

  return (
    // «Tu decisión» va a la derecha si cabe (43rem de contenido, el `@container` de page.tsx, no de ventana); si no, pegada abajo.
    <div className="flex flex-col gap-6 @min-[43rem]:grid @min-[43rem]:grid-cols-[minmax(0,1fr)_340px] @min-[43rem]:items-start @min-[43rem]:gap-8">
      <div className="flex min-w-0 flex-col gap-6">
        <CompareCards today={today} next={next} view={view} onView={setView} />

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

        {/* Sin caja de color (veto del 2026-11-26): ícono y letra en tierra (Notice, decisión 13) y el botón para cargar lo nuevo. */}
        {conflict && (
          <div ref={conflictRef} tabIndex={-1} role="alert" className="flex flex-col gap-3 outline-none">
            <Notice tone="err">
              <p>{conflict}</p>
              <p className="font-normal text-muted-ink">Carga la versión nueva para ver qué cambió. Lo que ajustaste aquí se pierde.</p>
            </Notice>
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
        La decisión: con lugar, fija a la derecha; sin él (el celular), una barra pegada abajo (sobre la barra de
        secciones y la tarjeta de Publicar) mientras se recorre la solicitud.
      */}
      <aside aria-label="Tu decisión" className={cn('z-20 @min-[43rem]:sticky @min-[43rem]:top-10', !isOwn && 'sticky bottom-[calc(var(--bottom-h)+var(--float-h)+0.75rem)] @min-[43rem]:bottom-auto')}>
        <div className={cn('flex flex-col gap-3 rounded-[1.625rem] bg-surface p-2.5 shadow-[var(--shadow-lg),0_0_0_1px_var(--line)] @min-[43rem]:rounded-card @min-[43rem]:p-6 @min-[43rem]:shadow-card', isOwn && 'p-5')}>
          <p className={cn(EYEBROW, '@max-[43rem]:hidden')}>Tu decisión</p>
          {isOwn ? (
            <p>Es tu propia solicitud: tiene que revisarla otra persona de gerencia.</p>
          ) : (
            <>
              {cannotApprove ? (
                <p className="px-2 pt-1 text-base @min-[43rem]:p-0">{cannotApprove}</p>
              ) : (
                <p className="text-[0.875rem] leading-normal text-muted-ink @max-[43rem]:hidden">
                  {editing ? 'Se aprueba con tu versión del texto y se suma a tus cambios sin publicar.' : 'Si apruebas, se suma a tus cambios sin publicar. Todavía no sale en tu página.'}
                </p>
              )}
              <div className="flex flex-wrap gap-2 @min-[43rem]:flex-col">
                {!cannotApprove && (
                  <Button size="lg" className="@max-[43rem]:grow @max-[43rem]:basis-full" onClick={approve} loading={busy === 'aprobar'} disabled={busy !== null && busy !== 'aprobar'}>
                    <Check aria-hidden />
                    {busy === 'aprobar' ? 'Aprobando…' : editing ? 'Aprobar con mis ajustes' : 'Aprobar'}
                  </Button>
                )}
                {!cannotApprove && hasText && (
                  <Button id="review-edit" variant="secondary" className="flex-1 px-4 @min-[43rem]:flex-none" onClick={() => (editing ? stopEditing() : setEditing(true))} disabled={busy !== null}>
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
                  <Button variant="ghost" className="flex-1 px-4 @min-[43rem]:flex-none" onClick={() => setAsking(true)} disabled={busy !== null}>
                    Pedirle un ajuste
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </aside>

      <AdjustSheet
        open={asking}
        onOpenChange={(o) => {
          if (busy === 'ajuste') return;
          setAsking(o);
          // El mensaje se queda; el aviso de "falta" se va hasta que se intente mandar otra vez.
          if (!o) setFieldError((e) => (e.field === 'reason' ? {} : e));
        }}
        name={name}
        reason={reason}
        onReason={edit('reason', setReason)}
        error={fieldError.field === 'reason' ? fieldError.message : undefined}
        busy={busy === 'ajuste'}
        onSubmit={sendAdjust}
      />
      {/* El texto ajustado o el mensaje a medias: la ✕, el gesto y el buscador también preguntan. */}
      <PreguntaAlSalir cambios={dirty} />
    </div>
  );
}
