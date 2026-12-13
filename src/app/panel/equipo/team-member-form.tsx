'use client';

import { Calendar, CircleAlert, Eye, EyeOff, Globe, Lock, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConflictNotice } from '@/components/conflict-notice';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { ConLado } from '@/components/kit/con-lado';
import { Entra } from '@/components/kit/entra';
import { FieldMessage } from '@/components/kit/field-message';
import { BotonGuardar, PreguntaAlSalir } from '@/components/kit/guardar';
import { Notice } from '@/components/kit/notice';
import { PageHead } from '@/components/kit/page-head';
import { RenglonLiga } from '@/components/kit/renglon-liga';
import { Sheet } from '@/components/kit/sheet';
import { SELECT_CLASS } from '@/components/kit/select-class';
import { dismissUndo, showUndo } from '@/components/kit/undo-toast';
import { LimitedField, isFormOverLimit } from '@/components/limited-field';
import { PhotoPicker, type PhotoSources, type UploadedPhoto, type PhotoChange, recropOf } from '@/components/photo-picker';
import { useListoPublicar } from '@/components/publish/use-listo-publicar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { type TeamCardField, WebTeamCard } from '@/components/web-preview/team-card';
import type { ActionResult } from '@/lib/action-result';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useVersionedForm } from '@/lib/hooks/use-versioned-form';
import { NETWORK_ERROR } from '@/lib/messages';
import { cuentaDeFicha, type CuentaFicha } from '@/lib/team/cuenta-ficha';
import { TEAM_KINDS, TEAM_ROLES, roleOfKind, type TeamKind } from '@/lib/team/schemas';
import { cn } from '@/lib/utils';
import { createTeamMemberAction, getTeamMemberAction, removeTeamMemberAction, setTeamVisibleAction, updateTeamMemberAction } from './actions';
import { avisoMostrar, avisoQuitar } from './avisos';
import { siRedirige } from '@/lib/panel/sin-sesion';

/** Sin `role`: sale de `kind` ("Qué es en LÜMA"), en el servidor y en la vista previa. */
export type TeamFormValues = { name: string; certification: string; bio: string; kind: TeamKind; photoId: string | null };
type Existing = {
  id: string;
  version: number;
  visible: boolean;
  photoUrl: string | null;
  /** Las versiones de la foto guardada que usa "Acomodar". */
  photoSources: PhotoSources | null;
  /** Su cuenta del panel, con el nombre de su puesto (null si la cuenta no tiene uno conocido). */
  linkedAccount: { id: string; puesto: string | null } | null;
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
const PHOTO_HINT = 'De pie o de medio cuerpo, con buena luz.';
/** Título de tarjeta (`d-et`): 12, seminegrita, espaciado .2em, en mayúsculas. */
const TITULO_TARJETA = 'font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase';
/** La foto de la ficha (`d-ft.xl`, libre-d.css:310-313): 96×124 en celular, 84×108 en computadora, arco con esquinas de 14. */
const FOTO_FICHA = 'h-[7.75rem] w-24 rounded-[999px_999px_14px_14px] lg:h-[6.75rem] lg:w-[5.25rem]';

/** Ficha de una persona del equipo, con su tarjeta de la web al lado. Sin `existing`, agrega a alguien nuevo. */
export function TeamMemberForm({ initial, existing, puedeCuentas = false }: { initial?: TeamFormValues; existing?: Existing; puedeCuentas?: boolean }) {
  return existing ? <Ficha initial={initial ?? EMPTY} existing={existing} puedeCuentas={puedeCuentas} /> : <NewMember />;
}

type FieldsProps = {
  values: TeamFormValues;
  errors: Record<string, string>;
  saving: boolean;
  locked?: boolean;
  set: <F extends keyof TeamFormValues>(field: F, v: TeamFormValues[F]) => void;
};

/**
 * Nombre, qué es en LÜMA, certificación y presentación (`b5-fm`, p5-linea.css:94: uno debajo del otro): lo mismo al agregar
 * y en la ficha. Sin renglones de apoyo: la pista va de ejemplo dentro del campo (p5-linea.js:175).
 */
function CardFields({ values, errors, saving, locked, set }: FieldsProps) {
  return (
    <>
      <LimitedField id="team-name" label="Nombre" max={TEXT_LIMITS.teamName} value={values.name} error={errors.name} busy={saving} readOnly={locked} onChange={(v) => set('name', v)} placeholder="Como le dicen en el estudio" />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="team-kind">Qué es en LÜMA</Label>
        <select
          id="team-kind"
          value={values.kind}
          onChange={(e) => set('kind', e.target.value as TeamKind)}
          // Mientras guarda se queda con su color (dibujo del bloque 12, paso 2 y 3): solo el alta la bloquea.
          disabled={locked}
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
        <FieldMessage id="team-kind-error">{errors.kind}</FieldMessage>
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
        placeholder="Pilates Reformer"
      />
      <LimitedField
        id="team-bio"
        label="Presentación"
        multiline
        max={TEXT_LIMITS.bio}
        value={values.bio}
        error={errors.bio}
        busy={saving}
        readOnly={locked}
        onChange={(v) => set('bio', v)}
        overMessage={BIO_OVER}
        placeholder="Dos o tres renglones sobre cómo da su clase"
      />
    </>
  );
}

/**
 * El error del selector (foto muy chica, pesada, no es foto, sin internet), que va en la tarjeta en lugar del renglón de
 * apoyo (D-54). `vez` cambia en cada error: se vuelve a anunciar aunque diga lo mismo.
 */
function useFotoError() {
  const [fotoError, setFotoError] = useState<{ texto: string; vez: number } | null>(null);
  const onError = useCallback((texto: string | null, vez: number) => setFotoError(texto ? { texto, vez } : null), []);
  return { fotoError, onError };
}

/** El error de la foto, como el de un campo (FieldMessage), pero enfocable: ahí manda el foco el formulario (`team-photoId`). */
function PhotoError({ message }: { message?: string }) {
  return message ? (
    <p id="team-photoId" tabIndex={-1} role="alert" className="mece flex items-start gap-2 text-[0.875rem] leading-[1.35] font-medium text-em outline-none">
      <CircleAlert aria-hidden className="size-5 shrink-0" />
      <span>{message}</span>
    </p>
  ) : null;
}

/** La tarjeta de la foto (`b5-fo`, p5-linea.css:90-93): el arco a la izquierda; el botón y su renglón (o el error, que va solo) a la derecha; sin lugar (letra grande, 360), abajo. */
function FotoCard({ photoUrl, nombre, error, vez, children }: { photoUrl: string | null; nombre: string; error?: string; vez?: number; children: React.ReactNode }) {
  return (
    <Card className="px-5 lg:px-6">
      <div className="@container">
        <div className="flex items-center gap-[1.125rem] @max-[17.5rem]:flex-col @max-[17.5rem]:items-start">
          <ArchPortrait src={photoUrl} alt="" nombre={nombre} className={FOTO_FICHA} />
          <div className="flex min-w-0 flex-col items-start gap-2">
            {children}
            <PhotoError key={vez} message={error} />
          </div>
        </div>
      </div>
    </Card>
  );
}

/** La columna de la derecha: su tarjeta como sale en la página (`b5h-pvh`). */
function LadoTarjeta({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className={TITULO_TARJETA}>Su tarjeta en tu página</h2>
        <small className="text-[0.8125rem] text-muted-ink">Vista previa</small>
      </div>
      {children}
    </>
  );
}

/** El error que no es de un campo (sin caja: ícono y letra en tierra, D-54). */
function ErrorSuelto({ message }: { message: string | null }) {
  return message ? (
    <div role="alert" className="flex justify-center">
      <Notice tone="err">{message}</Notice>
    </div>
  ) : null;
}

/** Agregar a alguien (dibujo `ficha5`, paso `nueva`): la foto, lo que dice su tarjeta y un botón; al guardar se pasa a su ficha. */
function NewMember() {
  const router = useRouter();
  const listo = useListoPublicar();
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const form = useVersionedForm<TeamFormValues>({
    initial: { value: EMPTY, version: 0 },
    same,
    fieldId: (field) => (Object.hasOwn(EMPTY, field) ? `team-${field}` : null),
    // Sin nombre el botón va apagado; con nombre se manda aunque falte otra cosa: el servidor dice qué.
    canSaveUnchanged: true,
    save: async (v) => {
      const r = await createTeamMemberAction(v);
      if (!r.ok) return r;
      router.push(`/panel/equipo/${r.data.id}`);
      // El «Listo» con «Publicar» (decisión 4) en lugar del aviso del formulario.
      listo(`Listo. Agregaste a ${v.name.trim()}.`);
      // Se queda bloqueado hasta pasar a su ficha, para no agregarla dos veces.
      return { ok: true, data: { value: v, version: null, leaving: true, message: null } };
    },
    load: async () => ({ ok: true, data: null }),
  });
  const { value: values, errors, formError, saving, dirty } = form;
  const { fotoError, onError } = useFotoError();
  const errorFoto = fotoError?.texto ?? errors.photoId;
  // Lo escrito mientras se guarda no llegaría a su ficha: se bloquea hasta pasar a ella.
  const locked = saving;
  const conNombre = values.name.trim() !== '';
  const set: FieldsProps['set'] = (field, v) => form.update((cur) => ({ ...cur, [field]: v }), field);

  return (
    <>
      <ConLado
        ladoLabel="Su tarjeta en tu página"
        enAngosto="no"
        lado={
          <LadoTarjeta>
            <CardPreview visible values={values} photoUrl={photoUrl} changed={[]} flashKey={0} />
          </LadoTarjeta>
        }
      >
        {/* En celular, «Ajustes» arriba del título (decisión 10). Sin renglón de apoyo (D-54). */}
        <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Agregar al" highlight="equipo" />
        <form
          ref={formRef}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            // `save` marca que está guardando antes de su primer `await`: dos envíos seguidos no agregan dos veces.
            if (conNombre && !saving) void form.save();
          }}
          className="flex min-w-0 flex-col gap-4"
        >
          <Entra>
            <FotoCard photoUrl={photoUrl} nombre="" error={errorFoto} vez={fotoError?.vez}>
              <PhotoPicker
                purpose="equipo"
                aspect={3 / 4}
                label="Foto"
                labelHidden
                hidePreview
                hint={errorFoto ? '' : PHOTO_HINT}
                onError={onError}
                currentUrl={photoUrl}
                disabled={locked}
                onUploaded={(p) => {
                  set('photoId', p.id);
                  setPhotoUrl(p.url);
                }}
              />
            </FotoCard>
          </Entra>
          <Entra i={1}>
            <Card className="gap-3 px-5 lg:px-6">
              <h2 className={TITULO_TARJETA}>Lo que dice su tarjeta</h2>
              <CardFields values={values} errors={errors} saving={saving} locked={locked} set={set} />
            </Card>
          </Entra>
          <ErrorSuelto message={formError} />
          <BotonGuardar cambios={conNombre} guardando={saving} texto="Agregar al equipo" textoGuardando="Agregando…" sinCambios="Ponle nombre primero" />
        </form>
      </ConLado>
      {/* Con algo escrito, salir pregunta (4.8; duda 6). Ctrl S / ⌘ S agrega. */}
      <PreguntaAlSalir cambios={dirty} form={formRef} />
    </>
  );
}

/** Ficha de alguien que ya está en el equipo (dibujo `ficha5`): foto, lo que dice su tarjeta, si se muestra y su cuenta; a la derecha su tarjeta con destello. */
function Ficha({ initial, existing, puedeCuentas }: { initial: TeamFormValues; existing: Existing; puedeCuentas: boolean }) {
  const router = useRouter();
  const listo = useListoPublicar();
  const formRef = useRef<HTMLFormElement>(null);
  const [photoUrl, setPhotoUrl] = useState(existing.photoUrl);
  // La foto a la vista, para que Deshacer de «Foto acomodada.» sepa cuál había. Se pone junto con setPhotoUrl (showPhoto).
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
  const [visible, setVisible] = useState(existing.visible);
  // Lo que se está guardando (null si nada): el interruptor ya lo muestra y dice "Guardando…".
  const [pendingVisible, setPendingVisible] = useState<boolean | null>(null);

  const form = useVersionedForm<TeamFormValues>({
    initial: { value: initial, version: existing.version },
    same,
    fieldId: (field) => (Object.hasOwn(EMPTY, field) ? `team-${field}` : null),
    save: async (v, version, force) => {
      const r = await updateTeamMemberAction(existing.id, v, version ?? 0, force);
      if (!r.ok) return r;
      dropPhotoUndo();
      router.refresh();
      // El «Listo» con «Publicar» (decisión 4); `message: null` quita el aviso del formulario.
      listo('Listo.');
      return { ok: true, data: { value: pick(r.data.value), version: r.data.version, message: null } };
    },
    load: async () => {
      const r = await getTeamMemberAction(existing.id);
      if (!r.ok) return r;
      if (r.data.photo) remember(r.data.photo.id, { large: r.data.photo.large, original: r.data.photo.original, crop: r.data.photo.crop });
      dropPhotoUndo();
      showPhoto(r.data.photo?.small ?? null);
      setVisible(r.data.visible);
      return { ok: true, data: { value: pick(r.data), version: r.data.version } };
    },
  });
  const { value: values, saved, errors, formError, conflict, saving, dirty } = form;
  const { fotoError, onError } = useFotoError();
  const errorFoto = fotoError?.texto ?? errors.photoId;
  const set: FieldsProps['set'] = (field, v) => form.update((cur) => ({ ...cur, [field]: v }), field);

  const hasFieldError = Object.keys(errors).length > 0;
  // Con choque, lo dice `ConflictNotice` (y toma el foco); si no, el error va solo, al final (D-54).
  const formAlert = formError ?? (hasFieldError ? 'Revisa lo marcado y vuelve a guardar.' : null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // `save` marca que está guardando antes de su primer `await`: dos envíos seguidos guardan una vez.
    if (!dirty || saving || pendingVisible !== null) return;
    await form.save();
    // Si quedó un campo marcado, el foco va a él tras pintar (el gancho ya lo pide; esto cubre el que marca el navegador).
    // Con choque no hay campo marcado y `ConflictNotice` se enfoca solo.
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  }

  function onPhoto(p: UploadedPhoto, how: PhotoChange) {
    remember(p.id, { large: p.large, original: p.original, crop: p.crop });
    dropPhotoUndo();
    const before = { id: values.photoId, url: photoUrlRef.current };
    set('photoId', p.id);
    showPhoto(p.url);
    // Queda como cambio sin guardar; Deshacer vuelve a la foto de antes en el formulario.
    if (how === 'acomodada') {
      photoUndo.current = showUndo('Foto acomodada.', async () => {
        photoUndo.current = null;
        set('photoId', before.id);
        showPhoto(before.url);
        return { ok: true, data: undefined };
      });
    }
  }

  // ── Se muestra en tu página: se guarda al momento, con Deshacer. ──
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
      } catch (e) {
        await siRedirige(e);
        return { ok: false, message: NETWORK_ERROR };
      } finally {
        setPendingVisible(null);
      }
    };
    const p = chain.current.then(run);
    chain.current = p;
    return p;
  }

  // El último aviso con Deshacer de "Se muestra en tu página", para quitarlo si se quita la ficha.
  const visibleUndo = useRef<string | null>(null);
  async function toggleVisible(next: boolean) {
    const name = saved.name.trim();
    // El aviso con Deshacer sale cuando ya quedó guardado.
    const r = await applyVisible(next);
    if (!r.ok) {
      toast.error(r.message);
      return;
    }
    visibleUndo.current = showUndo(avisoMostrar(name, next, existing.publicada), () => applyVisible(!next));
  }

  const shownVisible = pendingVisible ?? visible;
  // Hoy sale en la página (está en lo publicado y no está escondida): quitarla la saca al momento (avisos.ts).
  const salia = existing.publicada && shownVisible;

  // ── Quitar del equipo: pregunta en una hoja (duda 7). ──
  const [quitando, setQuitando] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  // Mientras guarda, «Quitar del equipo» se ve como siempre (dibujo del bloque 12): tocarlo se recuerda y la pregunta se
  // abre al terminar de guardar, si ya no queda nada sin guardar.
  const [quitarAlGuardar, setQuitarAlGuardar] = useState(false);
  function abrirQuitar() {
    if (saving) return setQuitarAlGuardar(true);
    if (dirty) return;
    setRemoveError(null);
    setQuitando(true);
  }
  // Se ajusta al pintar (no en un efecto): al terminar de guardar, en el mismo render.
  if (quitarAlGuardar && !saving) {
    setQuitarAlGuardar(false);
    if (!dirty) {
      setRemoveError(null);
      setQuitando(true);
    }
  }
  async function removeFromTeam() {
    if (removing || saving || dirty) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      const r = await removeTeamMemberAction(existing.id, form.savedVersion ?? existing.version);
      if (!r.ok) {
        if (r.code !== 'conflict') {
          setRemoveError(r.message);
          return;
        }
        // Otra persona la cambió (aquí no hay nada escrito: con cambios el botón va apagado). Atrás se trae cómo quedó;
        // «Sí, quitar del equipo» otra vez ya usa la versión nueva.
        setRemoveError('Alguien más cambió esta ficha hace un momento. Revisa cómo quedó antes de quitar del equipo.');
        void form.loadLatest();
        return;
      }
      // El aviso de "Ocultaste a…" ya no sirve: su Deshacer chocaría con una ficha que no está.
      if (visibleUndo.current) dismissUndo(visibleUndo.current);
      dropPhotoUndo();
      setQuitando(false);
      router.push('/panel/equipo');
      // Si salía en la página, sale de ella al momento (no espera a «Publicar»): el aviso lo dice y no trae el botón.
      toast.success(`Listo. ${avisoQuitar(r.data.name, salia)}`);
    } catch (e) {
      await siRedirige(e);
      setRemoveError(NETWORK_ERROR);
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

  const cuenta = cuentaDeFicha({ cuenta: existing.linkedAccount, fichaId: existing.id, puedeCuentas });
  return (
    <>
      <ConLado
        ladoLabel="Su tarjeta en tu página"
        enAngosto="no"
        lado={
          <LadoTarjeta>
            <CardPreview visible={shownVisible} values={values} photoUrl={photoUrl} changed={flash.changed} flashKey={flash.key} />
          </LadoTarjeta>
        }
      >
        {/* Un nombre largo se parte; nunca se sale. */}
        <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title={saved.name} className="[overflow-wrap:anywhere]" />
        <form ref={formRef} noValidate onSubmit={(e) => void onSubmit(e)} className="flex min-w-0 flex-col gap-4">
          <Entra>
            <FotoCard photoUrl={photoUrl} nombre={saved.name} error={errorFoto} vez={fotoError?.vez}>
              <PhotoPicker
                purpose="equipo"
                aspect={3 / 4}
                label="Foto"
                labelHidden
                hidePreview
                hint={errorFoto ? '' : PHOTO_HINT}
                onError={onError}
                currentUrl={photoUrl}
                recrop={recropOf(values.photoId, values.photoId ? sources[values.photoId] : null)}
                sheetEyebrow={saved.name}
                onUploaded={onPhoto}
              />
            </FotoCard>
          </Entra>
          <Entra i={1}>
            <Card className="gap-3 px-5 lg:px-6">
              <h2 className={TITULO_TARJETA}>Lo que dice su tarjeta</h2>
              <CardFields values={values} errors={errors} saving={saving} set={set} />
            </Card>
          </Entra>
          <Entra i={2}>
            {/* `d-tj b3-tj` (p3-linea.css:41-42): 8 arriba y abajo, 20 de lado; en computadora 10 y 24. */}
            <Card className="gap-0 px-5 py-2 lg:px-6 lg:py-2.5">
              <div className="flex min-h-16 items-center gap-3 py-2">
                <IconoCirculo>{shownVisible ? <Eye /> : <EyeOff />}</IconoCirculo>
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <b className="text-base leading-[1.3] font-medium">{shownVisible ? 'Se muestra en tu página' : 'No se muestra en tu página'}</b>
                  <span className="text-[0.875rem] leading-[1.35] text-muted-ink" aria-live="polite">
                    {pendingVisible !== null ? 'Guardando…' : shownVisible ? '' : 'Su tarjeta se queda guardada'}
                  </span>
                </span>
                {/* Mientras guarda la ficha no se mueve, pero sin apagarse ni candado (dibujo del bloque 12). */}
                <Switch aria-label="Se muestra en tu página" checked={shownVisible} disabled={pendingVisible !== null} readOnly={saving} onCheckedChange={(on) => void toggleVisible(on)} />
              </div>
              <CuentaFila {...cuenta} />
            </Card>
          </Entra>
          {conflict > 0 ? (
            <ConflictNotice
              key={conflict}
              busy={saving}
              onReload={() => void form.loadLatest()}
              onForce={() => (isFormOverLimit(formRef.current) ? formRef.current!.requestSubmit() : void form.save(true))}
            />
          ) : (
            <ErrorSuelto message={formAlert} />
          )}
          {/* La pieza de la 4.8 (duda 6): al final, al centro, apagada con «Cambia algo primero» sin cambios; sin «Descartar». */}
          <BotonGuardar cambios={dirty} guardando={saving} apagado={pendingVisible !== null} />
          {/* Lo que no tiene vuelta, en texto rojo (`c-tx rojo b5-qt`, p5-linea.css:59). Con cambios va apagado (sigue al alcance del Tab) y dice por qué. */}
          <Button
            type="button"
            variant="link"
            className="self-center text-irreversible not-disabled:not-aria-busy:hover:text-irreversible"
            disabled={pendingVisible !== null}
            aria-disabled={(dirty && !saving) || undefined}
            aria-describedby={dirty && !saving ? 'team-remove-dirty' : undefined}
            onClick={abrirQuitar}
          >
            Quitar del equipo
          </Button>
          {/* Mientras guarda, ni el renglón ni la liga apagada: la espera se ve igual que en el dibujo del bloque 12. */}
          {dirty && !saving && (
            <p id="team-remove-dirty" className="-mt-3 text-center text-[0.875rem] text-muted-ink">
              Guarda tus cambios antes de quitar del equipo.
            </p>
          )}
        </form>
      </ConLado>
      <QuitarHoja open={quitando} name={saved.name} salia={salia} busy={removing} trayendo={saving} error={removeError} onYes={() => void removeFromTeam()} onNo={() => setQuitando(false)} />
      {/* Con cambios sin guardar, salir pregunta (4.8; duda 6). Ctrl S / ⌘ S guarda. */}
      <PreguntaAlSalir cambios={dirty} form={formRef} />
    </>
  );
}

/** Ícono en círculo (dibujo `d-ci`, libre-d.css:20-21: 40, marfil, línea fina; ícono de 20 en tierra). */
function IconoCirculo({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-em shadow-[inset_0_0_0_1px_var(--line)] [&_svg]:size-5">
      {children}
    </span>
  );
}

/** El renglón de su cuenta (cuentaDeFicha; `b3-r`, p3-linea.css:44-48). Con liga, es `RenglonLiga` del kit (se pinta y su flecha avanza). */
function CuentaFila({ titulo, href, invitar }: CuentaFicha) {
  const candado = (
    <IconoCirculo>
      <Lock />
    </IconoCirculo>
  );
  if (href) return <RenglonLiga href={href} className="border-t border-line" icono={candado} titulo={titulo} />;
  return (
    <div className="@container border-t border-line">
      <div className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 py-2">
        {candado}
        <b className="min-w-0 flex-1 text-base leading-[1.3] font-medium">{titulo}</b>
        {invitar && (
          <Link href={invitar} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'ml-auto gap-0')}>
            {/* Angosta, el botón dice solo «Invitar» para que el título quede en un renglón; el lector lee el nombre completo. */}
            Invitar<span className="whitespace-pre @max-[21rem]:sr-only"> al panel</span>
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * «¿Quitar a … del equipo?» (dibujo, p5-linea.js:179). Con error, el error toma el lugar de los renglones (D-54).
 * `trayendo`: llega cómo quedó la ficha tras un choque; el «Sí» espera, para no mandar la versión vieja.
 */
function QuitarHoja({ open, name, salia, busy, trayendo, error, onYes, onNo }: { open: boolean; name: string; salia: boolean; busy: boolean; trayendo: boolean; error: string | null; onYes: () => void; onNo: () => void }) {
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && !busy && onNo()}
      // El nombre no se parte en dos renglones si cabe; si es muy largo, se parte donde sea (nunca se sale).
      title={<span className="[overflow-wrap:anywhere]">{`¿Quitar a ${name.trim().replace(/ /g, ' ')} del equipo?`}</span>}
      icon={<TriangleAlert />}
      footer={
        // En celular, uno sobre otro al centro, de 230; desde 600 (ventana, D-66), en un renglón (`d-seg-b`, libre-d.css:610-614).
        // Sin ✕: trae «No» (D-67).
        <div className="flex w-full flex-col items-center gap-2.5 max-ventana:[&>button]:min-w-[14.375rem] ventana:flex-row-reverse ventana:justify-center ventana:gap-3">
          <Button onClick={onYes} loading={busy} disabled={trayendo} focusableWhenDisabled>
            {busy ? 'Quitando…' : 'Sí, quitar del equipo'}
          </Button>
          {!busy && (
            <Button variant="secondary" onClick={onNo}>
              No
            </Button>
          )}
        </div>
      }
    >
      {error ? (
        <div role="alert">
          <Notice tone="err">{error}</Notice>
        </div>
      ) : (
        <div className="flex flex-col gap-2 text-[0.875rem] text-muted-ink">
          {/* Si hoy sale, sale de la página al momento (no espera a «Publicar»); si no sale, no hay nada que decir de la página. */}
          {salia && (
            <p className="flex items-center gap-2">
              <Globe aria-hidden className="size-4 shrink-0 text-em" /> Su tarjeta deja de salir en tu página en unos minutos.
            </p>
          )}
          <p className="flex items-center gap-2">
            <Calendar aria-hidden className="size-4 shrink-0 text-em" /> Sus clases y su cuenta del panel no cambian.
          </p>
        </div>
      )}
    </Sheet>
  );
}

/** Su tarjeta como sale en la página, en la tarjeta blanca del panel y sin pie: que falta publicar lo dice el «Listo» (D-54). */
function CardPreview({
  visible,
  values,
  photoUrl,
  changed,
  flashKey,
}: {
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
          enTarjeta
          caption={null}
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
