'use client';

import { Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FieldMessage } from '@/components/kit/field-message';
import { Notice } from '@/components/kit/notice';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PreguntaAlSalir } from '@/components/kit/guardar';
import { NETWORK_ERROR } from '@/lib/messages';
import { ROLES_WITH_CARD, ROLE_LABELS, ROLE_ORDER, cardHint, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import { describePermissions } from '@/lib/permissions/describe';
import { resetLinkDurationText } from '@/lib/reset-link-duration';
import { cn } from '@/lib/utils';
import { createMemberAction } from '../actions';
import { SELECT_CLASS } from '@/components/kit/select-class';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type TeamOption = { id: string; name: string };
export type NewMemberData = {
  templates: Record<RoleKey, PermissionKey[]>;
  teamOptions: TeamOption[];
  /** Lo que llega ya puesto (desde «Invitar al panel» de la ficha del equipo): su ficha elegida y su nombre escrito. */
  inicial?: { teamMemberId: string; nombre: string };
};

/** Qué podrá hacer al empezar con cada rol, según la plantilla guardada (no un texto fijo que se desfase). */
function roleHint(perms: PermissionKey[]) {
  return describePermissions('Al empezar', perms);
}

export const NEW_MEMBER_FORM_ID = 'nueva-persona';

/**
 * Agregar persona: nombre, correo y rol (el rol pone sus permisos de inicio; después se afinan en su cuenta).
 * Se usa en la hoja de Permisos y como página propia (/panel/usuarios/nueva, para el celular o un enlace directo).
 * El botón de enviar lo pone quien la usa (en la hoja va abajo, fijo), con `form={NEW_MEMBER_FORM_ID}`.
 */
export function NewMemberForm({
  templates,
  teamOptions,
  inicial,
  onPendingChange,
  onCreated,
  guardLeaving = true,
}: NewMemberData & {
  onPendingChange?: (pending: boolean) => void;
  /** Sin esto, al agregarla se abre su cuenta. */
  onCreated?: (created: { id: string; name: string; email: string; inviteSent: boolean }) => void;
  /** Avisar antes de salir con datos escritos (en la página propia; en la hoja no hace falta). */
  guardLeaving?: boolean;
}) {
  const router = useRouter();
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const teamRef = useRef<HTMLSelectElement>(null);
  const [name, setName] = useState(inicial?.nombre ?? '');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<RoleKey>('coach');
  const hasCard = ROLES_WITH_CARD.includes(role);
  const [teamMemberId, setTeamMemberId] = useState(inicial?.teamMemberId ?? '');
  const [errors, setErrors] = useState<{ name?: string; email?: string; team?: string; form?: string }>({});
  const [pending, setPendingState] = useState(false);
  const inFlight = useRef(false);
  // El foco va al campo con error después de que el error ya se ve en pantalla (así se lee junto con el campo).
  const [focusRequest, setFocusRequest] = useState<{ ref: React.RefObject<HTMLElement | null> } | null>(null);
  const formErrorRef = useRef<HTMLDivElement>(null);
  // Lo que llegó escrito no cuenta como cambio: salir sin tocar nada no pregunta.
  const dirty = !pending && (name.trim() !== (inicial?.nombre ?? '') || email.trim() !== '');

  useEffect(() => {
    focusRequest?.ref.current?.focus();
  }, [focusRequest]);

  // El error del formulario recibe el foco al aparecer, para que el lector lo diga.
  useEffect(() => {
    if (errors.form) formErrorRef.current?.focus();
  }, [errors.form]);

  function setPending(p: boolean) {
    setPendingState(p);
    onPendingChange?.(p);
  }

  const nameError = () => (name.trim() ? undefined : 'Escribe su nombre.');
  const emailError = () => (EMAIL_RE.test(email.trim()) ? undefined : 'A este correo le falta algo. Debe verse como nombre@correo.com.');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    const nErr = nameError();
    const eErr = emailError();
    if (nErr || eErr) {
      setErrors({ name: nErr, email: eErr });
      setFocusRequest({ ref: nErr ? nameRef : emailRef });
      return;
    }
    setErrors({});
    inFlight.current = true;
    setPending(true);
    try {
      const r = await createMemberAction({
        name,
        email,
        role,
        permissions: templates[role],
        teamMemberId: hasCard && teamMemberId ? teamMemberId : null,
      });
      if (!r.ok) {
        inFlight.current = false;
        setPending(false);
        if (r.field === 'email') {
          setErrors({ email: r.message });
          setFocusRequest({ ref: emailRef });
        } else if (r.field === 'name') {
          setErrors({ name: r.message });
          setFocusRequest({ ref: nameRef });
        } else if (r.field === 'teamMemberId' && hasCard) {
          setErrors({ team: r.message });
          setFocusRequest({ ref: teamRef });
        } else {
          setErrors({ form: r.message });
        }
        return;
      }
      const sentTo = email.trim();
      if (r.data.inviteSent) toast.success(`Invitación enviada a ${sentTo}. El enlace le sirve ${resetLinkDurationText()}.`);
      else toast.warning('La agregamos, pero no se pudo mandar el correo. Abre su cuenta y usa "Reenviar invitación".');
      if (onCreated) {
        inFlight.current = false;
        setPending(false);
        setName('');
        setEmail('');
        setTeamMemberId('');
        setRole('coach');
        onCreated({ id: r.data.id, name: name.trim(), email: sentTo, inviteSent: r.data.inviteSent });
      } else {
        router.push(`/panel/usuarios/${r.data.id}`); // pending sigue en true: no se puede mandar dos veces
      }
    } catch {
      inFlight.current = false;
      setPending(false);
      setErrors({ form: NETWORK_ERROR });
    }
  }

  return (
    <form id={NEW_MEMBER_FORM_ID} onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <p className="text-muted-foreground">Le llega un correo con un enlace para elegir su contraseña. Tú no necesitas saberla.</p>
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Nombre</Label>
        <Input
          id="name"
          ref={nameRef}
          value={name}
          maxLength={60}
          autoComplete="off"
          placeholder="Ej. Daniela"
          onChange={(e) => {
            setName(e.target.value);
            if (errors.name) setErrors((er) => ({ ...er, name: undefined }));
          }}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'name-error' : undefined}
        />
        <FieldMessage id="name-error">{errors.name}</FieldMessage>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Correo</Label>
        <Input
          id="email"
          ref={emailRef}
          type="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          autoComplete="off"
          placeholder="nombre@correo.com"
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((er) => ({ ...er, email: undefined }));
          }}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? 'email-error' : undefined}
        />
        <FieldMessage id="email-error">{errors.email}</FieldMessage>
      </div>

      <fieldset className="flex min-w-0 flex-col gap-2.5">
        {/* La misma letra que `Label`: es una pregunta del mismo nivel que las demás. */}
        <legend className="mb-2 text-[0.8125rem] leading-snug font-medium text-ink">¿Qué va a hacer en el panel?</legend>
        {ROLE_ORDER.map((r) => (
          <label
            key={r}
            className={cn(
              'relative flex cursor-pointer items-start gap-3.5 rounded-(--r-m) bg-surface px-4 py-3.5 shadow-[inset_0_0_0_1px_var(--field)] transition-[box-shadow,background-color] duration-(--t-fast) motion-reduce:transition-none',
              'has-checked:bg-arena has-checked:shadow-[inset_0_0_0_2px_var(--primary)] has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-(--em)',
            )}
          >
            <input
              type="radio"
              name="role"
              value={r}
              checked={role === r}
              onChange={() => setRole(r)}
              aria-labelledby={`role-${r}`}
              aria-describedby={`role-${r}-hint`}
              className="peer absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <span
              aria-hidden
              className="mt-px grid size-6 flex-none place-items-center rounded-full shadow-[inset_0_0_0_2px_var(--field)] peer-checked:shadow-[inset_0_0_0_2px_var(--primary)] after:size-3 after:scale-0 after:rounded-full after:bg-primary after:transition-transform after:content-[''] peer-checked:after:scale-100 motion-reduce:after:transition-none"
            />
            <span className="min-w-0">
              <b id={`role-${r}`} className="block font-medium">
                {ROLE_LABELS[r]}
              </b>
              <span id={`role-${r}-hint`} className="block leading-snug text-muted-foreground">
                {roleHint(templates[r])}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {hasCard && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="team-member">¿Cuál es su ficha en el equipo?</Label>
          <p id="team-member-hint" className="-mt-1 text-base text-muted-foreground">
            {teamOptions.length > 0
              ? cardHint(role)
              : 'Todas las fichas del equipo ya están ligadas a una cuenta. Puedes agregar su ficha en Equipo y elegirla después.'}
          </p>
          <select
            id="team-member"
            ref={teamRef}
            value={teamMemberId}
            onChange={(e) => {
              setTeamMemberId(e.target.value);
              setErrors((er) => ({ ...er, team: undefined }));
            }}
            aria-describedby={errors.team ? 'team-member-hint team-member-error' : 'team-member-hint'}
            aria-invalid={errors.team ? true : undefined}
            className={SELECT_CLASS}
          >
            <option value="">Todavía no tiene ficha</option>
            {teamOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <FieldMessage id="team-member-error">{errors.team}</FieldMessage>
        </div>
      )}

      <Notice tone="info">Después puedes afinar sus permisos uno por uno desde su cuenta.</Notice>
      {/* Siempre presente para que el lector anuncie el error cuando aparece; sin caja, en tierra (decisión 13). */}
      <div ref={formErrorRef} id="form-error" role="alert" tabIndex={-1} className="outline-none empty:sr-only">
        {errors.form && <Notice tone="err">{errors.form}</Notice>}
      </div>
      {guardLeaving && <PreguntaAlSalir cambios={dirty} />}
    </form>
  );
}

/** El botón que manda el formulario (va dentro de la página o fijo abajo en la hoja). */
export function SendInviteButton({ pending, className }: { pending: boolean; className?: string }) {
  return (
    <Button type="submit" form={NEW_MEMBER_FORM_ID} loading={pending} className={className}>
      {!pending && <Send className="size-4" aria-hidden />}
      {pending ? 'Mandando…' : 'Mandar invitación'}
    </Button>
  );
}

/** La versión de página completa: el formulario y su botón debajo. */
export function NewMemberPage(props: NewMemberData) {
  const [pending, setPending] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <NewMemberForm {...props} onPendingChange={setPending} />
      <SendInviteButton pending={pending} className="self-stretch sm:self-start" />
    </div>
  );
}
