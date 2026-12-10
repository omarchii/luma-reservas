'use client';

import { Eye, Lock, Mail, TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { Avatar } from '@/components/kit/avatar';
import { ConfirmDialog } from '@/components/kit/confirm-dialog';
import { FieldMessage } from '@/components/kit/field-message';
import { Notice } from '@/components/kit/notice';
import { PreguntaAlSalir } from '@/components/kit/guardar';
import { PageHead } from '@/components/kit/page-head';
import { Pill } from '@/components/kit/pill';
import { AccountStatus } from '@/components/kit/account-status';
import { showUndo } from '@/components/kit/undo-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { startViewAsAction } from '@/app/panel/ver-como/actions';
import type { ActionResult } from '@/lib/action-result';
import { describedBy } from '@/lib/aria-campo';
import { NETWORK_ERROR } from '@/lib/messages';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { pistaDeFicha, type PuestoVista } from '@/lib/puestos/nombres';
import { cn } from '@/lib/utils';
import { cambiarPuestoAction, linkTeamMemberAction, resendInviteAction, setActiveAction, updateMemberAction } from '../actions';
import { EmailEditor } from './email-editor';
import { PermissionsCard } from './permissions-card';
import { SELECT_CLASS } from '@/components/kit/select-class';

type MemberData = {
  id: string;
  name: string;
  email: string;
  role: string | null;
  active: boolean;
  invitationPending: boolean;
  permissions: PermissionKey[];
  /** "Ayer, 7:12 p. m." · "Todavía no entra" */
  lastSignIn: string;
  /** "12 de noviembre de 2026" */
  since: string;
  photoUrl: string | null;
};
type TeamOption = { id: string; name: string };
/** linked: su ficha actual; options: las fichas libres más la suya; openRequest: su ficha tiene una solicitud en revisión. */
type TeamData = { linked: TeamOption | null; options: TeamOption[]; openRequest: boolean };

// La tarjeta del kit: blanca, radio 24, sombra suave; 20 de relleno en celular y 24 en computadora (libre-d.css:5, 63).
const card = 'rounded-card bg-surface p-5 shadow-card lg:p-6';

export function MemberEditor({
  member,
  email,
  isSelf,
  canViewAs,
  templates,
  puestos,
  team,
}: {
  member: MemberData;
  /** Si quien ve la pantalla puede cambiar su correo, y el que falta confirmar. */
  email: { canChange: boolean; pending: string | null };
  isSelf: boolean;
  /** Mostrar "Ver el panel como…" (no es ella misma, la cuenta está activa y no se está usando "Ver como"). */
  canViewAs: boolean;
  /** Plantillas de puesto guardadas. */
  templates: Record<string, PermissionKey[]>;
  /** Los puestos de la tabla, ya en su orden. */
  puestos: PuestoVista[];
  team: TeamData;
}) {
  const router = useRouter();

  // ── Nombre y puesto ──────────────────────────────────────────
  const [saved, setSaved] = useState({ name: member.name, role: member.role });
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(member.name);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>();
  const [focusName, setFocusName] = useState(0); // cada error nuevo vuelve a llevar el foco al nombre
  const nameRef = useRef<HTMLInputElement>(null);
  const editNameRef = useRef<HTMLButtonElement>(null);
  const nameInFlight = useRef(false);
  const nameDirty = editingName && name.trim() !== saved.name;
  const [savingRole, setSavingRole] = useState<string | null>(null);
  const roleInFlight = useRef(false);
  /** Lo que enseñan los interruptores al empezar. Con «Su puesto» cambian todos: `vuelta` los vuelve a poner con lo del servidor. */
  const [permisos, setPermisos] = useState({ vuelta: 0, lista: member.permissions });
  const permsRef = useRef<HTMLDivElement>(null);

  // ── Cuenta ───────────────────────────────────────────────────
  const [active, setActive] = useState(member.active);
  const [confirming, setConfirming] = useState(false);
  const [changingActive, setChangingActive] = useState(false);
  const [resending, setResending] = useState(false);
  const reactivateRef = useRef<HTMLButtonElement>(null);
  const deactivateRef = useRef<HTMLButtonElement>(null);
  /** Si la última confirmación desactivó la cuenta (el foco va a "Volver a activar"). */
  const deactivated = useRef(false);
  const [permsBusy, setPermsBusy] = useState(false);
  const [correoSinMandar, setCorreoSinMandar] = useState(false);

  // ── Ficha del equipo ─────────────────────────────────────────
  const [teamChoice, setTeamChoice] = useState(team.linked?.id ?? '');
  const [savedTeam, setSavedTeam] = useState(team.linked?.id ?? '');
  const [savingTeam, setSavingTeam] = useState(false);
  const [teamError, setTeamError] = useState<string | undefined>();
  const [focusTeam, setFocusTeam] = useState(0); // cada error nuevo vuelve a llevar el foco al campo
  const teamInFlight = useRef(false);
  const teamRef = useRef<HTMLSelectElement>(null);

  // Al volver del servidor (router.refresh) la ficha ligada o la lista pueden haber cambiado, aquí o en otra pestaña.
  const linkedId = team.linked?.id ?? '';
  const [prevLinkedId, setPrevLinkedId] = useState(linkedId);
  if (linkedId !== prevLinkedId) {
    setPrevLinkedId(linkedId);
    setSavedTeam(linkedId);
    if (teamChoice === savedTeam) setTeamChoice(linkedId); // sin cambios sin guardar: muestra lo guardado
  }
  if (teamChoice && !team.options.some((t) => t.id === teamChoice)) {
    setTeamChoice(linkedId); // la ficha elegida ya no se puede elegir (otra persona la tomó)
  }

  const role = saved.role;
  const teamDirty = teamChoice !== savedTeam;
  // La solicitud abierta es de la ficha que tenía al abrir la pantalla; si ya se cambió, ya se retiró.
  const withdrawsRequest = team.openRequest && savedTeam === (team.linked?.id ?? '') && teamDirty;
  const anySaving = permsBusy || savingRole !== null;

  // Una sola pregunta al salir por pantalla (`registrarSalida` guarda una a la vez), con todo junto. Un interruptor cambia
  // antes de que el servidor conteste: mientras guarda, también pregunta.
  const sinGuardar = nameDirty || teamDirty || anySaving || correoSinMandar;

  useEffect(() => {
    if (focusTeam) teamRef.current?.focus();
  }, [focusTeam]);
  useEffect(() => {
    if (focusName) nameRef.current?.focus();
  }, [focusName]);
  useEffect(() => {
    if (editingName) nameRef.current?.focus();
  }, [editingName]);

  // ── Nombre ───────────────────────────────────────────────────
  const checkName = () => {
    const t = name.trim();
    if (!t) return 'Escribe su nombre.';
    if (t.length > 60) return 'El nombre puede tener hasta 60 letras.';
    return undefined;
  };

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (nameInFlight.current) return;
    if (!nameDirty) {
      setEditingName(false);
      return;
    }
    const nErr = checkName();
    if (nErr) {
      setNameError(nErr);
      setFocusName((n) => n + 1);
      return;
    }
    setNameError(undefined);
    nameInFlight.current = true;
    setSavingName(true);
    const sent = name.trim();
    try {
      const r = await updateMemberAction(member.id, { name: sent });
      if (r.ok) {
        setSaved((s) => ({ ...s, name: sent }));
        setName(sent);
        setEditingName(false);
        toast.success(`Listo. Ahora se llama ${sent}.`);
        setTimeout(() => editNameRef.current?.focus(), 0);
        router.refresh();
      } else if (r.field === 'name') {
        setNameError(r.message);
        setFocusName((n) => n + 1);
      } else {
        toast.error(r.message);
      }
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      nameInFlight.current = false;
      setSavingName(false);
    }
  }

  // ── Puesto: «Su puesto» de una vez; sus permisos pasan a ser los del puesto (plan de Ajustes, A6). Sin «Deshacer». ──
  async function sendRole(next: string): Promise<Awaited<ReturnType<typeof cambiarPuestoAction>>> {
    if (roleInFlight.current) return { ok: false, message: 'Espera a que termine de guardarse su puesto e intenta de nuevo.' };
    // Un permiso a medio guardar caería encima de los del puesto nuevo.
    if (permsBusy) return { ok: false, message: 'Espera a que terminen de guardarse sus permisos e intenta de nuevo.' };
    roleInFlight.current = true;
    setSavingRole(next);
    // Antes de guardar: el «Deshacer» de un permiso de antes caería encima de los del puesto nuevo. Quita todos los avisos
    // (los de los permisos los pone la tarjeta y aquí no se sabe cuáles son; B4 rehace la pantalla).
    toast.dismiss();
    try {
      const r = await cambiarPuestoAction(member.id, next);
      if (r.ok) {
        const conFoco = permsRef.current?.contains(document.activeElement);
        setSaved((s) => ({ ...s, role: next }));
        setPermisos((p) => ({ vuelta: p.vuelta + 1, lista: r.data.ahora.permisos }));
        // La tarjeta se vuelve a poner: quien estaba en la pista con el teclado sigue en su puesto elegido.
        if (conFoco) setTimeout(() => permsRef.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus(), 0);
        router.refresh();
      }
      return r;
    } catch {
      return { ok: false, message: NETWORK_ERROR };
    } finally {
      roleInFlight.current = false;
      setSavingRole(null);
    }
  }

  async function changeRole(next: string) {
    const r = await sendRole(next);
    if (!r.ok) {
      toast.error(r.message);
      return;
    }
    toast.success(`${r.data.nombre} ahora es ${r.data.puesto}. Sus permisos son los de ese puesto.`);
  }

  // ── Activa / desactivada ─────────────────────────────────────
  async function sendActive(next: boolean): Promise<ActionResult<void>> {
    try {
      const r = await setActiveAction(member.id, next);
      if (r.ok) {
        setActive(next);
        router.refresh();
      }
      return r;
    } catch {
      return { ok: false, message: NETWORK_ERROR };
    }
  }

  async function deactivate() {
    setChangingActive(true);
    const r = await sendActive(false);
    deactivated.current = r.ok; // al cerrar el diálogo, el foco va a "Volver a activar" (o se queda en "Desactivar cuenta")
    setChangingActive(false);
    setConfirming(false);
    if (!r.ok) {
      toast.error(r.message);
      return;
    }
    showUndo(`Desactivaste la cuenta de ${saved.name}.`, () => sendActive(true), `Listo. ${saved.name} puede entrar otra vez.`);
  }

  async function reactivate() {
    setChangingActive(true);
    const r = await sendActive(true);
    setChangingActive(false);
    if (r.ok) toast.success(`Listo. ${saved.name} puede entrar otra vez.`);
    else toast.error(r.message);
  }

  async function resend() {
    setResending(true);
    try {
      const r = await resendInviteAction(member.id);
      if (r.ok) toast.success('Le mandamos la invitación otra vez.');
      else toast.error(r.message);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setResending(false);
    }
  }

  const [startingViewAs, setStartingViewAs] = useState(false);
  async function viewAs() {
    setStartingViewAs(true);
    try {
      const r = await startViewAsAction(member.id);
      if (r.ok) {
        router.replace('/panel');
        router.refresh();
        return; // el botón queda ocupado hasta que cambie la pantalla
      }
      toast.error(r.message);
    } catch {
      toast.error(NETWORK_ERROR);
    }
    setStartingViewAs(false);
  }

  // ── Ficha del equipo ─────────────────────────────────────────
  async function saveTeam() {
    if (teamInFlight.current || !teamDirty) return;
    teamInFlight.current = true;
    setSavingTeam(true);
    setTeamError(undefined);
    const sent = teamChoice;
    const withdrew = withdrawsRequest;
    try {
      const r = await linkTeamMemberAction(member.id, sent || null);
      if (r.ok) {
        setSavedTeam(sent); // si eligió otra mientras se guardaba, esa queda como cambio sin guardar
        toast.success(withdrew ? 'Listo. Se retiró la solicitud que tenía en revisión.' : 'Listo, ya quedó.');
        router.refresh();
      } else if (r.field === 'teamMemberId') {
        setTeamError(r.message);
        setFocusTeam((n) => n + 1);
        router.refresh(); // trae la lista al día: la ficha que tomó otra persona sale de las opciones
      } else {
        toast.error(r.message);
      }
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      teamInFlight.current = false;
      setSavingTeam(false);
    }
  }

  const name0 = saved.name;

  return (
    <div className="@container flex flex-col gap-6.5">
      <PageHead
        eyebrow="Permisos"
        eyebrowPhoneOnly
        title="La cuenta de"
        highlight={name0}
        actions={
          canViewAs && active ? (
            <Button variant="secondary" onClick={() => void viewAs()} loading={startingViewAs}>
              {!startingViewAs && <Eye className="size-4" aria-hidden />}
              {`Ver el panel como ${name0}`}
            </Button>
          ) : undefined
        }
        description={canViewAs && active ? `Para revisar qué ve ${name0} y qué puede hacer. Mientras lo usas no se guarda nada.` : undefined}
      />

      {!active && (
        // Sin caja de color (decisión 3): el candado en tierra y la letra; el botón debajo, alineado con el texto.
        <div role="status" className="flex flex-col items-start gap-2.5">
          <Notice tone="warn" icon={Lock}>
            <b className="font-semibold text-ink">Esta cuenta está desactivada.</b> {name0} no puede entrar al panel.
            {team.linked ? ' Su ficha en tu página sigue igual.' : ''}
          </Notice>
          {!isSelf && (
            <Button ref={reactivateRef} size="sm" className="ml-7" onClick={() => void reactivate()} loading={changingActive}>
              Volver a activar
            </Button>
          )}
        </div>
      )}

      {/* Dos columnas en computadora, si caben: a 1024 con la letra más grande, una (los permisos quedaban en renglones de dos palabras). */}
      <div className="grid grid-cols-1 gap-6 lg:items-start lg:@min-[43rem]:grid-cols-[340px_minmax(0,48rem)]">
        {/* Quién es */}
        <aside className="lg:@min-[43rem]:sticky lg:@min-[43rem]:top-22">
          <section aria-label="Datos de la cuenta" className={cn(card, 'flex flex-col gap-4')}>
            {member.photoUrl ? <ArchPortrait src={member.photoUrl} alt="" className="w-28 self-center" /> : <Avatar name={name0} className="size-16 self-center text-2xl" />}
            <div className={cn('min-w-0', !editingName && 'text-center')}>
              {editingName ? (
                <form onSubmit={saveName} noValidate className="flex flex-col gap-2">
                  <Label htmlFor="name">Nombre</Label>
                  <Input
                    id="name"
                    ref={nameRef}
                    value={name}
                    maxLength={60}
                    autoComplete="off"
                    onChange={(e) => {
                      setName(e.target.value);
                      if (nameError) setNameError(undefined);
                    }}
                    aria-invalid={nameError ? true : undefined}
                    aria-describedby={nameError ? 'name-error' : undefined}
                  />
                  <FieldMessage id="name-error">{nameError}</FieldMessage>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" variant="secondary" size="sm" loading={savingName}>
                      Guardar nombre
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={savingName}
                      onClick={() => {
                        setEditingName(false);
                        setName(saved.name);
                        setNameError(undefined);
                        setTimeout(() => editNameRef.current?.focus(), 0);
                      }}
                    >
                      Cancelar
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <h2 className="flex flex-wrap items-center justify-center gap-2 text-[26px] leading-tight">
                    {name0}
                    {isSelf && <Pill className="font-sans text-sm">Tú</Pill>}
                  </h2>
                  <p className="break-words text-muted-foreground">{member.email}</p>
                  {email.pending && <p className="mt-1 text-base break-words">Falta que confirme {email.pending}</p>}
                </>
              )}
              <div className={cn('mt-2 flex flex-wrap items-center gap-x-3 gap-y-1', !editingName && 'justify-center')}>
                <AccountStatus status={!active ? 'off' : member.invitationPending ? 'invited' : 'active'} />
                {!editingName && saved.role && (
                  <Button ref={editNameRef} variant="link" onClick={() => setEditingName(true)}>
                    Cambiar nombre
                  </Button>
                )}
              </div>
            </div>
            {email.canChange && <EmailEditor memberId={member.id} name={name0} onSinMandar={setCorreoSinMandar} />}
            <dl className="grid gap-0.5">
              <dt className="text-muted-foreground">Entró por última vez</dt>
              <dd className="mb-2.5 font-medium">{member.lastSignIn}</dd>
              <dt className="text-muted-foreground">Tiene cuenta desde</dt>
              <dd className="font-medium">{member.since}</dd>
            </dl>
            {active && member.invitationPending && (
              <div className="flex flex-col gap-2.5 border-t border-border pt-4">
                <p>Todavía no elige su contraseña.</p>
                <Button variant="secondary" onClick={() => void resend()} loading={resending} className="w-full">
                  {!resending && <Mail className="size-4" aria-hidden />}
                  {resending ? 'Enviando…' : 'Reenviar invitación'}
                </Button>
              </div>
            )}
          </section>
        </aside>

        <div ref={permsRef} className="flex min-w-0 flex-col gap-6">
          <PermissionsCard
            key={permisos.vuelta}
            memberId={member.id}
            name={name0}
            role={role}
            savingRole={savingRole}
            onChangeRole={(r) => void changeRole(r)}
            initial={permisos.lista}
            templates={templates}
            puestos={puestos}
            isSelf={isSelf}
            // Mientras se guarda su puesto no se mueve ningún permiso: los del puesto nuevo los reemplazan.
            active={active && savingRole === null}
            onBusyChange={setPermsBusy}
            className={card}
          />

          <section aria-labelledby="team-title" className={cn(card, 'flex flex-col gap-3')}>
            <h2 id="team-title" className="text-2xl">
              Ficha en el equipo
            </h2>
            <div className="flex flex-col gap-2">
              <Label htmlFor="team-member">¿Cuál es su ficha en el equipo?</Label>
              <p id="team-member-hint" className="-mt-1 text-base text-muted-foreground">
                {pistaDeFicha(member.permissions.includes('perfil.proponer'))}
              </p>
              <select
                id="team-member"
                ref={teamRef}
                value={teamChoice}
                onChange={(e) => {
                  setTeamChoice(e.target.value);
                  setTeamError(undefined);
                }}
                aria-invalid={teamError ? true : undefined}
                aria-describedby={describedBy('team-member-hint', withdrawsRequest && 'team-member-warning', teamError && 'team-member-error')}
                className={SELECT_CLASS}
              >
                <option value="">Todavía no tiene ficha</option>
                {team.options.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <FieldMessage id="team-member-error">{teamError}</FieldMessage>
              {/* Siempre presente para que el lector de pantalla anuncie el aviso cuando aparece. */}
              <div id="team-member-warning" role="status">
                {withdrawsRequest && (
                  <Notice tone="warn" icon={TriangleAlert}>
                    Si cambias su ficha, se retira la solicitud que tiene en revisión.
                  </Notice>
                )}
              </div>
            </div>
            <Button variant="secondary" className="self-start" onClick={() => void saveTeam()} loading={savingTeam} disabled={!teamDirty}>
              Guardar ficha
            </Button>
          </section>

          {!isSelf && active && (
            <section aria-labelledby="off-title" className="flex flex-col items-start gap-3.5 rounded-card bg-surface p-5 shadow-line-ring lg:flex-row lg:items-center lg:justify-between lg:p-6">
              <div>
                <h2 id="off-title" className="font-sans text-lg font-medium">
                  Desactivar su cuenta
                </h2>
                <p className="text-muted-foreground">{name0} ya no podrá entrar. No se borra nada y la puedes activar otra vez cuando quieras.</p>
              </div>
              <Button
                ref={deactivateRef}
                variant="destructive"
                size="sm"
                className="shrink-0"
                onClick={() => {
                  deactivated.current = false;
                  setConfirming(true);
                }}
              >
                Desactivar cuenta
              </Button>
            </section>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        title={`¿Desactivar la cuenta de ${name0}?`}
        body={`${name0} ya no podrá entrar. Puedes reactivarla cuando quieras.`}
        confirmLabel="Sí, desactivar"
        confirming={changingActive}
        onConfirm={() => void deactivate()}
        onCancel={() => setConfirming(false)}
        finalFocus={() => (deactivated.current ? reactivateRef.current : deactivateRef.current)}
      />
      <PreguntaAlSalir cambios={sinGuardar} />
    </div>
  );
}
