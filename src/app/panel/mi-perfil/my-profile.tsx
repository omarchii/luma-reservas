'use client';

import { CircleAlert, CircleCheck, Clock, Eye, Globe } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { ConLado } from '@/components/kit/con-lado';
import { BotonGuardar, enfocarElError, PreguntaAlSalir } from '@/components/kit/guardar';
import { PageHead } from '@/components/kit/page-head';
import { ProposalSteps, type ProposalStage } from '@/components/kit/proposal-steps';
import { Sheet } from '@/components/kit/sheet';
import { dismissUndo, showUndo } from '@/components/kit/undo-toast';
import { LimitedField } from '@/components/limited-field';
import { LIGA, RenglonDato, TITULO_TARJETA } from '@/components/kit/renglon-dato';
import { PhotoPicker } from '@/components/photo-picker';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { ActionResult } from '@/lib/action-result';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { NETWORK_ERROR } from '@/lib/messages';
import { SITE_URL } from '@/lib/site-url';
import { cn } from '@/lib/utils';
import { submitProfileAction, withdrawProfileAction } from './actions';
import { AdjustNotice } from './adjust-notice';
import { CardPreview, sameValues as same, type Values } from './card-preview';
import type { ProfileData } from './profile-data';
import { siRedirige } from '@/lib/panel/sin-sesion';

const FIELDS = ['bio', 'certification', 'photoId'] as const;
const SEND_FAILED = 'No se pudo mandar. Lo que escribiste sigue aquí. Intenta de nuevo.';
const UNDO_LATE = 'Ya mandaste otra propuesta; no hace falta deshacer.';

/** «Ver mi página» (`.b5-vp`): la web en otra pestaña. */
function VerMiPagina() {
  return (
    <a href={SITE_URL} target="_blank" rel="noopener" className={LIGA}>
      <Globe aria-hidden className="size-[1.125rem]" />
      Ver mi página
      <span className="sr-only"> (se abre en otra pestaña)</span>
    </a>
  );
}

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

export function MyProfile({ initial }: { initial: ProfileData }) {
  const [profile, setProfile] = useState(initial);
  const [values, setValues] = useState(() => startOf(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusyState] = useState<'enviar' | 'retirar' | null>(null);
  // Copias al día de `profile` y `busy` para el Deshacer de retirar, que corre después (fuera del render).
  const profileRef = useRef(profile);
  const busyRef = useRef(busy);
  const setBusy = (v: typeof busy) => {
    busyRef.current = v;
    setBusyState(v);
  };
  // El aviso de Deshacer de retirar, para quitarlo si después manda otra propuesta.
  const undoId = useRef<string | null>(null);
  // "Corregir y mandar otra vez": el botón de mandar se prende aunque no cambie nada, para mandarla tal cual.
  const [resend, setResend] = useState(false);
  const [show, setShow] = useState<'hoy' | 'nueva'>('nueva');
  const [sheetOpen, setSheetOpen] = useState(false);
  // El error de la foto (muy chica, pesada, sin internet, o el del servidor) toma el lugar de su renglón de apoyo (D-54).
  const [fotoError, setFotoError] = useState<{ texto: string; vez: number } | null>(null);
  const onFotoError = useCallback((texto: string | null, vez: number) => setFotoError(texto ? { texto, vez } : null), []);
  const errorFoto = fotoError?.texto ?? errors.photoId;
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
  // Lo que anuncia el lector cuando cambia el aviso. Va en un solo lugar que siempre existe (un role="status"
  // que aparece junto con su texto no siempre se lee) y con otras palabras que el titular que se ve.
  const statusText = open
    ? 'Tu propuesta va en el paso 2: gerencia la revisa.'
    : adjust
      ? `Te pidieron un ajuste${adjust.reviewer ? ` (${adjust.reviewer.name})` : ''}. Lee su mensaje abajo.`
      : approved
        ? 'Tu cambio ya está aprobado: sale cuando gerencia publique.'
        : '';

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
  useLayoutEffect(() => {
    profileRef.current = profile;
  }, [profile]);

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
        if (undoId.current) {
          dismissUndo(undoId.current);
          undoId.current = null;
        }
        toast.success(r.data.replaced ? 'Listo, corregiste tu propuesta. Gerencia la revisará.' : 'Propuesta mandada. Te avisamos cuando la revisen.');
        return true;
      }
      if (r.field && (FIELDS as readonly string[]).includes(r.field)) {
        setErrors({ [r.field]: r.message });
        setFocusRequest({ id: `perfil-${r.field}` });
      }
      setFormError(r.message);
      return false;
    } catch (e) {
      await siRedirige(e);
      setFormError(`${SEND_FAILED} ${NETWORK_ERROR}`);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // `busyRef` y no `busy`: dos envíos seguidos (Ctrl S y clic) ven el primero aunque aún no se pinte.
    if (!dirty || busyRef.current !== null) return;
    // Si no se mandó, el foco va al campo con el error (o al botón): `send` ya pidió el del campo si lo dijo el servidor.
    if (!(await send())) enfocarElError();
  }

  /**
   * Retirar es al momento, con Deshacer: vuelve a mandar la misma propuesta. La foto que propuso no se
   * borra al retirar (la solicitud retirada la sigue usando), así que se puede volver a mandar igual.
   */
  async function withdraw() {
    if (!open || withdrawing.current || busyRef.current) return;
    withdrawing.current = true;
    setBusy('retirar');
    // Lo que tenía la propuesta al retirarla (no lo que haya en el formulario después): Deshacer manda
    // exactamente eso. Lo que no pedía cambiar va con su valor de hoy, que el servidor lee como "sin cambio".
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
        undoId.current = showUndo('Retiraste tu propuesta. Tu perfil queda como estaba.', () => undoWithdraw(again), 'Listo, tu propuesta volvió a revisión.');
      } else toast.error(r.message);
    } catch (e) {
      await siRedirige(e);
      toast.error(NETWORK_ERROR);
    } finally {
      withdrawing.current = false;
      setBusy(null);
    }
  }

  /** Deshacer de retirar: vuelve a mandar la misma propuesta, salvo que ya haya otra en camino. */
  async function undoWithdraw(again: { bio: string; certification: string; photoId: string | null }): Promise<ActionResult<unknown>> {
    undoId.current = null;
    if (profileRef.current.open || busyRef.current) return { ok: false, message: UNDO_LATE };
    setBusy('enviar');
    const sent = latest.current;
    // Si escribió algo sin mandar, se queda en el formulario: solo se toma la propuesta que regresó.
    const hadEdits = !same(sent, startOf(profileRef.current));
    try {
      const back = await submitProfileAction(again);
      if (back.ok && back.data.profile) {
        if (hadEdits) setProfile(back.data.profile);
        else accept(back.data.profile, sent);
      }
      return back;
    } finally {
      setBusy(null);
    }
  }

  function correct() {
    setResend(true);
    setShow('nueva');
    setFocusRequest({ id: 'perfil-bio' });
  }

  const estado = open ? (
    <RenglonDato
      icono={<Clock />}
      titulo="Gerencia lo está revisando"
      // Qué cambio mandó y cuándo (duda 25: se queda, con las palabras de hoy). `formatWhen`: «hoy, 10:42», «3 dic, 10:42».
      apoyo={`Pediste cambiar ${open.changes} (${open.when}). Te avisamos en la campana.`}
      accion={
        <button type="button" className={LIGA} onClick={() => void withdraw()} disabled={busy !== null} aria-busy={busy === 'retirar' || undefined}>
          {busy === 'retirar' ? 'Cancelando…' : 'Cancelarlo'}
        </button>
      }
    />
  ) : adjust ? (
    <AdjustNotice adjust={adjust} disabled={busy !== null} onCorrect={correct} />
  ) : approved ? (
    <RenglonDato icono={<CircleCheck />} titulo="Gerencia aceptó tus cambios" apoyo={`Tu cambio de ${approved.changes} sale en la página cuando la publique.`} />
  ) : null;

  return (
    <>
      {/*
        La columna derecha es `ConLado` de la 5.1 (404 con línea fina, libre-d.css:52-54), con la cabeza de la página
        adentro. Decide por el ancho del contenido (`@min-[56rem]`), no por el de la ventana: a 1024 el contenido mide unos
        712 con el menú abierto y 848 con el menú cerrado, los dos bajo 56rem (896), así que ahí la columna no sale y la
        tarjeta queda a un toque en «Ver mi tarjeta» y en «Ver mi página» de abajo, que siguen la misma regla.
      */}
      <AnchoPagina>
        <ConLado
          enAngosto="no"
          ladoLabel="Tu tarjeta"
          lado={
            <>
              <CardPreview profile={profile} values={values} show={show} onShow={setShow} headingId="perfil-tarjeta-title" />
              <div className="flex justify-center">
                <VerMiPagina />
              </div>
            </>
          }
        >
          <PageHead
            id="mi-perfil-title"
            eyebrow="Mi perfil"
            title="Así te ven en LÜMA"
            className="rise"
            actions={
              <Button type="button" variant="outline" className="@min-[56rem]:hidden" onClick={() => setSheetOpen(true)}>
                <Eye aria-hidden />
                Ver mi tarjeta
              </Button>
            }
          />
          <section aria-label="Tu propuesta" className="rise flex max-w-3xl flex-col gap-4" style={{ '--i': 1 } as React.CSSProperties}>
            <ProposalSteps stage={stage} />
            <span role="status" className="sr-only">
              {statusText}
            </span>
            {/* La nota de lo que va en camino, en tarjeta blanca (`d-tj b3-tj b5-av1`), sin caja de color. */}
            {estado && <Card className="gap-0 px-5 py-2 lg:px-6 lg:py-2.5">{estado}</Card>}
          </section>

          <form ref={formRef} onSubmit={(e) => void onSubmit(e)} noValidate className="flex max-w-3xl min-w-0 flex-col gap-4">
            <Card className="rise gap-2 p-5 lg:p-6" style={{ '--i': 2 } as React.CSSProperties}>
              <div id="perfil-photo">
                <PhotoPicker
                  purpose="equipo"
                  aspect={3 / 4}
                  label="Tu foto"
                  labelHidden
                  hint={
                    errorFoto ? (
                      <div key={fotoError?.vez} role="alert">
                        <p id="perfil-photoId" tabIndex={-1} aria-invalid="true" className="mece flex items-start gap-2 leading-[1.35] font-medium text-em outline-none">
                          <CircleAlert aria-hidden className="size-5 shrink-0" />
                          <span>{errorFoto}</span>
                        </p>
                      </div>
                    ) : (
                      'De pie o de medio cuerpo, con buena luz.'
                    )
                  }
                  onError={onFotoError}
                  currentUrl={values.photoUrl}
                  disabled={busy !== null}
                  onUploaded={(p) => setPhoto(p.id, p.url)}
                />
              </div>
              {values.photoId !== null && (
                <button
                  type="button"
                  className={cn(LIGA, 'self-start')}
                  disabled={busy !== null}
                  onClick={() => {
                    setPhoto(null, member.photoUrl);
                    setFocusRequest({ id: 'perfil-photo' });
                  }}
                >
                  Dejar mi foto actual
                </button>
              )}
            </Card>

            <Card className="rise gap-3 p-5 lg:p-6" style={{ '--i': 3 } as React.CSSProperties}>
              <h2 id="perfil-texto-title" className={cn(TITULO_TARJETA, 'pt-0')}>
                Lo que dice tu tarjeta
              </h2>
              <p className="text-sm leading-[1.4] text-muted-ink">
                Sales como{' '}
                <b className="font-semibold text-ink">
                  {member.name}, {member.role}
                </b>
                . Tu nombre y lo que eres en LÜMA los cambia Gerencia.
              </p>
              <LimitedField
                id="perfil-certification"
                label="Certificación"
                max={TEXT_LIMITS.certification}
                value={values.certification}
                error={errors.certification}
                busy={busy === 'enviar'}
                onChange={(v) => set('certification', v)}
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
              />
            </Card>

            {/* Lo que antes decía la barra cuando falla sin campo (sin internet, por ejemplo). Con error en un campo, va solo
                ese (D-54). */}
            {formError && Object.keys(errors).length === 0 && (
              <p role="alert" className="text-center font-medium text-em">
                {formError}
              </p>
            )}
            {/* Al final, al centro (duda 6; `p5-linea.js:236`): apagado con «Cambia algo primero» sin cambios. */}
            <BotonGuardar
              cambios={dirty}
              guardando={busy === 'enviar'}
              apagado={busy === 'retirar'}
              texto={open ? 'Mandar corrección' : 'Mandar a revisión'}
              textoGuardando="Mandando…"
            />
          </form>
          <PreguntaAlSalir cambios={dirty} form={formRef} />

          <div className="flex justify-center @min-[56rem]:hidden">
            <VerMiPagina />
          </div>
        </ConLado>
      </AnchoPagina>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title="Tu tarjeta" sinSalida>
        <CardPreview profile={profile} values={values} show={show} onShow={setShow} />
      </Sheet>
    </>
  );
}
