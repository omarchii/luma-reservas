'use client';

import { Eye, Lock, Mail, TriangleAlert, Undo2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { Avatar } from '@/components/kit/avatar';
import { ConfirmDialog } from '@/components/kit/confirm-dialog';
import { FieldMessage } from '@/components/kit/field-message';
import { PageHead } from '@/components/kit/page-head';
import { Pill } from '@/components/kit/pill';
import { Segmented } from '@/components/kit/segmented';
import { AccountStatus } from '@/components/kit/account-status';
import { showUndo } from '@/components/kit/undo-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { startViewAsAction } from '@/app/panel/ver-como/actions';
import type { ActionResult } from '@/lib/action-result';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { NETWORK_ERROR } from '@/lib/messages';
import { ROLE_LABELS, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import { describePermissions, extrasForRole, missingForRole, permissionPhrase } from '@/lib/permissions/describe';
import { cn } from '@/lib/utils';
import { ROLE_ORDER } from '../nueva/new-member-form';
import { linkTeamMemberAction, resendInviteAction, setActiveAction, setPermissionAction, updateMemberAction } from '../actions';

type MemberData = {
  id: string;
  name: string;
  email: string;
  role: RoleKey | null;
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

/** Los permisos en grupos, con las palabras de esta pantalla. Cubren todo el catálogo. */
const GROUPS: { title: string; items: { key: PermissionKey; label: string; description: string }[] }[] = [
  {
    title: 'Su perfil',
    items: [{ key: 'perfil.proponer', label: 'Proponer cambios a su perfil', description: 'Su foto y su texto. Una dueña los revisa antes de publicarse.' }],
  },
  {
    title: 'Tu página',
    items: [
      { key: 'estudio.ver', label: 'Ver los datos del estudio', description: 'Teléfono, dirección y horarios, sin cambiarlos.' },
      { key: 'estudio.editar', label: 'Editar los datos del estudio', description: 'Horario, dirección, contacto y redes.' },
      { key: 'equipo.editar', label: 'Editar el equipo', description: 'Fichas de todas, orden y quién se muestra.' },
      { key: 'galeria.editar', label: 'Editar la galería', description: 'Las 3 fotos del estudio y sus descripciones.' },
      // Sin "guardados": esa palabra es la señal de que algo terminó de guardarse.
      { key: 'web.publicar', label: 'Publicar', description: 'Mandar a lumapilates.mx los cambios que ya están listos.' },
    ],
  },
  {
    title: 'Accesos',
    items: [
      { key: 'perfil.aprobar', label: 'Aprobar lo que proponen las coaches', description: 'Revisar, ajustar, aprobar o regresar solicitudes.' },
      { key: 'cuentas.gestionar', label: 'Decidir quién entra al panel', description: 'Invitar, cambiar permisos y desactivar cuentas.' },
    ],
  },
];

/** "una coach" · "una dueña" · "recepción", para "Extra para …" y "Volver a lo normal de …". */
const ROLE_NORMAL: Record<RoleKey, string> = { coach: 'una coach', duena: 'una dueña', recepcion: 'recepción' };

const card = 'rounded-lg bg-surface p-5 shadow-[0_0_0_1px_var(--line)] md:p-6';

export function MemberEditor({
  member,
  isSelf,
  canViewAs,
  templates,
  team,
}: {
  member: MemberData;
  isSelf: boolean;
  /** Mostrar "Ver el panel como…" (no es ella misma, la cuenta está activa y no se está usando "Ver como"). */
  canViewAs: boolean;
  /** Plantillas de rol guardadas. */
  templates: Record<RoleKey, PermissionKey[]>;
  team: TeamData;
}) {
  const router = useRouter();

  // ── Nombre y rol ─────────────────────────────────────────────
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
  const [savingRole, setSavingRole] = useState<RoleKey | null>(null);
  const roleInFlight = useRef(false);

  // ── Permisos ─────────────────────────────────────────────────
  const [perms, setPerms] = useState<Set<PermissionKey>>(new Set(member.permissions));
  /** Cuántos guardados hay en curso por permiso (un permiso no manda dos a la vez: van en fila). */
  const [saving, setSaving] = useState<Partial<Record<PermissionKey, number>>>({});
  const chains = useRef(new Map<PermissionKey, Promise<unknown>>());
  const [resetting, setResetting] = useState(false);

  // ── Cuenta ───────────────────────────────────────────────────
  const [active, setActive] = useState(member.active);
  const [confirming, setConfirming] = useState(false);
  const [changingActive, setChangingActive] = useState(false);
  const [resending, setResending] = useState(false);
  const reactivateRef = useRef<HTMLButtonElement>(null);
  const deactivateRef = useRef<HTMLButtonElement>(null);
  const [focusReactivate, setFocusReactivate] = useState(0);

  // ── Ficha del equipo ─────────────────────────────────────────
  const [teamChoice, setTeamChoice] = useState(team.linked?.id ?? '');
  const [savedTeam, setSavedTeam] = useState(team.linked?.id ?? '');
  const [savingTeam, setSavingTeam] = useState(false);
  const [teamError, setTeamError] = useState<string | undefined>();
  const [focusTeam, setFocusTeam] = useState(0); // cada error nuevo vuelve a llevar el foco al campo
  const teamInFlight = useRef(false);
  const teamRef = useRef<HTMLSelectElement>(null);
  const permsTitleRef = useRef<HTMLHeadingElement>(null);
  const focusAfterUnlink = useRef(false);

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
  const showTeam = role === 'coach' || team.linked !== null;
  const teamDirty = showTeam && teamChoice !== savedTeam;
  // La solicitud abierta es de la ficha que tenía al abrir la pantalla; si ya se cambió, ya se retiró.
  const withdrawsRequest = team.openRequest && savedTeam === (team.linked?.id ?? '') && teamDirty;
  const anySaving = Object.values(saving).some((n) => (n ?? 0) > 0) || resetting || savingRole !== null;

  // Un interruptor cambia antes de que el servidor conteste: mientras guarda, se avisa antes de salir.
  useUnsavedGuard(nameDirty || teamDirty || anySaving);

  useEffect(() => {
    if (focusTeam) teamRef.current?.focus();
  }, [focusTeam]);
  useEffect(() => {
    if (focusName) nameRef.current?.focus();
  }, [focusName]);
  useEffect(() => {
    if (editingName) nameRef.current?.focus();
  }, [editingName]);
  useEffect(() => {
    if (focusReactivate) reactivateRef.current?.focus();
  }, [focusReactivate]);
  // Si al quitar la ficha la sección desaparece (ya no es coach), el foco pasa al título siguiente.
  useEffect(() => {
    if (!showTeam && focusAfterUnlink.current) {
      focusAfterUnlink.current = false;
      permsTitleRef.current?.focus();
    }
  }, [showTeam]);

  // ── Nombre ───────────────────────────────────────────────────
  const checkName = () => {
    const t = name.trim();
    if (!t) return 'Escribe su nombre.';
    if (t.length > 60) return 'El nombre puede tener hasta 60 letras.';
    return undefined;
  };

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (!saved.role || nameInFlight.current) return;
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
      const r = await updateMemberAction(member.id, { name: sent, role: saved.role });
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

  // ── Rol (se guarda solo, con Deshacer) ───────────────────────
  async function sendRole(next: RoleKey): Promise<ActionResult<void>> {
    roleInFlight.current = true;
    setSavingRole(next);
    try {
      const r = await updateMemberAction(member.id, { name: saved.name, role: next });
      if (r.ok) {
        setSaved((s) => ({ ...s, role: next }));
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

  async function changeRole(next: RoleKey) {
    if (roleInFlight.current) return;
    const before = saved.role;
    const r = await sendRole(next);
    if (!r.ok) {
      toast.error(r.message);
      return;
    }
    if (before) showUndo(`${saved.name} ahora es ${ROLE_LABELS[next]}. Sus permisos no cambiaron.`, () => sendRole(before));
    else toast.success(`${saved.name} ahora es ${ROLE_LABELS[next]}.`);
  }

  // ── Permisos (cada uno se guarda solo, con Deshacer) ─────────
  const bump = useCallback((key: PermissionKey, by: 1 | -1) => {
    setSaving((s) => ({ ...s, [key]: Math.max(0, (s[key] ?? 0) + by) }));
  }, []);

  /** Guarda un permiso. Si ese permiso ya se está guardando, espera a que termine (nunca dos a la vez). */
  function savePerm(key: PermissionKey, on: boolean): Promise<ActionResult<void>> {
    bump(key, 1);
    const prev = chains.current.get(key) ?? Promise.resolve();
    const run = prev.then(async (): Promise<ActionResult<void>> => {
      setPerms((p) => withKey(p, key, on)); // se ve al momento; si falla, regresa
      let r: ActionResult<void>;
      try {
        r = await setPermissionAction(member.id, key, on);
      } catch {
        r = { ok: false, message: NETWORK_ERROR };
      }
      if (!r.ok) setPerms((p) => withKey(p, key, !on));
      return r;
    });
    const settled = run.finally(() => bump(key, -1));
    chains.current.set(key, settled.catch(() => undefined));
    return settled;
  }

  async function togglePermission(key: PermissionKey, on: boolean) {
    if ((saving[key] ?? 0) > 0) return;
    const r = await savePerm(key, on);
    if (!r.ok) {
      toast.error(r.message);
      return;
    }
    // El Deshacer aparece cuando el primer guardado ya terminó: el contrario nunca se le adelanta.
    showUndo(`Listo. ${saved.name} ${on ? 'ya' : 'ya no'} puede ${permissionPhrase(key)}.`, () => savePerm(key, !on));
  }

  const locked = (key: PermissionKey) => isSelf && key === 'cuentas.gestionar';
  const template = role ? templates[role] : null;
  const extras = new Set(role ? extrasForRole(role, perms, template!) : []);
  // A ella misma no se le quita "Decidir quién entra" (el servidor tampoco lo deja).
  const toAdd = role ? missingForRole(role, perms, template!) : [];
  const toRemove = [...extras].filter((k) => !locked(k));
  const differs = toAdd.length + toRemove.length > 0;

  /** Cambia varios permisos (cada uno en su fila) y dice si todos salieron bien. */
  async function applyMany(changes: { key: PermissionKey; on: boolean }[]): Promise<ActionResult<void>> {
    const results = await Promise.all(changes.map((c) => savePerm(c.key, c.on)));
    return results.find((r) => !r.ok) ?? { ok: true, data: undefined };
  }

  async function backToNormal() {
    if (!role || resetting) return;
    const changes = [...toRemove.map((key) => ({ key, on: false })), ...toAdd.map((key) => ({ key, on: true }))];
    setResetting(true);
    const r = await applyMany(changes);
    setResetting(false);
    if (!r.ok) {
      toast.error(r.message);
      return;
    }
    showUndo(`Listo. ${saved.name} quedó con lo normal de ${ROLE_NORMAL[role]}.`, () => applyMany(changes.map((c) => ({ key: c.key, on: !c.on }))));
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
    setChangingActive(false);
    setConfirming(false);
    if (!r.ok) {
      toast.error(r.message);
      return;
    }
    setFocusReactivate((n) => n + 1); // el foco pasa a "Volver a activar"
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
        if (!sent && role !== 'coach') focusAfterUnlink.current = true;
        toast.success(withdrew ? 'Guardado. Se retiró la solicitud que tenía en revisión.' : 'Guardado');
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
    <div className="mx-auto flex max-w-6xl flex-col gap-6.5">
      <PageHead
        eyebrow="Usuarios"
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
        <div role="status" className="flex items-start gap-3 rounded-(--r-m) bg-warn-soft px-4 py-3.5 text-warn">
          <Lock className="mt-1 size-5 shrink-0" aria-hidden />
          <div>
            <p className="text-ink">
              <b className="font-semibold">Esta cuenta está desactivada.</b> {name0} no puede entrar al panel.
              {team.linked ? ' Su ficha en tu página sigue igual.' : ''}
            </p>
            {!isSelf && (
              <Button ref={reactivateRef} size="sm" className="mt-2.5" onClick={() => void reactivate()} loading={changingActive}>
                Volver a activar
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
        {/* Quién es */}
        <aside className="lg:sticky lg:top-22">
          <section aria-label="Datos de la cuenta" className={cn(card, 'flex flex-col gap-4')}>
            {member.photoUrl ? <ArchPortrait src={member.photoUrl} alt="" className="w-28" /> : <Avatar name={name0} className="size-16 text-2xl" />}
            <div className="min-w-0">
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
                  <h2 className="flex flex-wrap items-center gap-2 text-[26px] leading-tight">
                    {name0}
                    {isSelf && <Pill className="font-sans text-sm">Tú</Pill>}
                  </h2>
                  <p className="break-words text-muted-foreground">{member.email}</p>
                </>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <AccountStatus status={!active ? 'off' : member.invitationPending ? 'invited' : 'active'} />
                {!editingName && saved.role && (
                  <Button ref={editNameRef} variant="link" onClick={() => setEditingName(true)}>
                    Cambiar nombre
                  </Button>
                )}
              </div>
            </div>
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

        <div className="flex min-w-0 flex-col gap-6">
          {/* Qué puede hacer */}
          <section aria-labelledby="perms-title" className={card}>
            <h2 id="perms-title" ref={permsTitleRef} tabIndex={-1} className="mb-3.5 text-2xl outline-none">
              Qué puede hacer
            </h2>
            <div className="flex flex-col gap-2">
              <span id="role-label" className="text-[15px] font-medium">
                Su rol
              </span>
              <Segmented
                labelledBy="role-label"
                options={ROLE_ORDER.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
                value={(savingRole ?? role ?? '') as RoleKey}
                busyValue={savingRole}
                disabled={savingRole !== null}
                onChange={(r) => void changeRole(r)}
                className="self-start"
              />
              {!role && <p className="text-muted-foreground">Todavía no tiene rol. Elige uno.</p>}
            </div>

            <div className="mt-3 flex flex-col items-start gap-1 rounded-(--r-m) bg-tint px-4.5 py-4">
              <span className="text-[13px] font-medium tracking-[.16em] text-muted-foreground uppercase">En pocas palabras</span>
              <p aria-live="polite" className="text-lg leading-snug">
                {describePermissions(name0, perms)}
              </p>
              {role && differs && active && (
                <Button variant="link" onClick={() => void backToNormal()} loading={resetting}>
                  {!resetting && <Undo2 className="size-4" aria-hidden />}
                  {`Volver a lo normal de ${ROLE_NORMAL[role]}`}
                </Button>
              )}
            </div>

            {GROUPS.map((g) => (
              <div key={g.title} role="group" aria-labelledby={`g-${g.title}`}>
                <h3 id={`g-${g.title}`} className="mt-5.5 mb-0.5 border-t border-border pt-4.5 text-sm leading-tight font-medium tracking-[.14em] text-muted-foreground uppercase">
                  {g.title}
                </h3>
                {g.items.map((p, i) => {
                  const isLocked = locked(p.key);
                  const busy = (saving[p.key] ?? 0) > 0;
                  const extra = extras.has(p.key) && role;
                  return (
                    <div key={p.key} className={cn('flex min-h-16 items-center justify-between gap-4 py-3', i > 0 && 'border-t border-border')}>
                      <div className="min-w-0">
                        <p className="flex flex-col gap-1 lg:flex-row lg:flex-wrap lg:items-center lg:gap-2">
                          <b id={`perm-${p.key}-title`} className="font-medium">
                            {p.label}
                          </b>
                          {extra && (
                            <Pill className="min-h-[22px] w-max bg-[var(--hi)] px-2.5 py-px text-[var(--on-hi)]">{`Extra para ${ROLE_NORMAL[role]}`}</Pill>
                          )}
                        </p>
                        <p id={`perm-${p.key}-desc`} className="text-muted-foreground">
                          {p.description}
                        </p>
                        {isLocked && (
                          <p id={`perm-${p.key}-lock`} className="mt-1 font-medium">
                            No puedes quitarte este permiso a ti.
                          </p>
                        )}
                      </div>
                      <span className="flex shrink-0 items-center gap-2.5">
                        {busy && (
                          <span aria-hidden className="text-base text-muted-foreground">
                            Guardando…
                          </span>
                        )}
                        <Switch
                          aria-labelledby={`perm-${p.key}-title`}
                          aria-describedby={isLocked ? `perm-${p.key}-desc perm-${p.key}-lock` : `perm-${p.key}-desc`}
                          aria-busy={busy || undefined}
                          checked={perms.has(p.key)}
                          disabled={isLocked || !active}
                          readOnly={busy}
                          onCheckedChange={(checked) => void togglePermission(p.key, checked)}
                        />
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
            {/* El lector oye cuándo terminó: el texto visible "Guardando…" va escondido para no repetirse. */}
            <p role="status" className="sr-only">
              {anySaving ? 'Guardando…' : ''}
            </p>
          </section>

          {showTeam && (
            <section aria-labelledby="team-title" className={cn(card, 'flex flex-col gap-3')}>
              <h2 id="team-title" className="text-2xl">
                Ficha en el equipo
              </h2>
              <div className="flex flex-col gap-2">
                <Label htmlFor="team-member">¿Cuál es su ficha en el equipo?</Label>
                <p id="team-member-hint" className="-mt-1 text-base text-muted-foreground">
                  {team.linked && role !== 'coach'
                    ? `Sigue ligada a la ficha de ${team.linked.name} aunque ya no sea coach.`
                    : 'Así podrá proponer cambios a su bio y su foto.'}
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
                  aria-describedby={['team-member-hint', withdrawsRequest && 'team-member-warning', teamError && 'team-member-error'].filter(Boolean).join(' ')}
                  className="h-12 w-full rounded-(--r-m) border-[1.5px] border-(--field) bg-surface px-3 text-base focus-visible:border-ink focus-visible:shadow-[0_0_0_3px_var(--bg),0_0_0_6px_var(--em)] focus-visible:outline-none aria-invalid:border-err"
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
                    <p className="flex items-start gap-2 rounded-(--r-m) bg-warn-soft p-3 font-medium text-warn">
                      <TriangleAlert className="mt-1 size-5 shrink-0" aria-hidden />
                      Si cambias su ficha, se retira la solicitud que tiene en revisión.
                    </p>
                  )}
                </div>
              </div>
              <Button variant="secondary" className="self-start" onClick={() => void saveTeam()} loading={savingTeam} disabled={!teamDirty}>
                Guardar ficha
              </Button>
            </section>
          )}

          {!isSelf && active && (
            <section aria-labelledby="off-title" className="flex flex-col items-start gap-3.5 rounded-lg p-5 shadow-[inset_0_0_0_1px_var(--line)] md:p-6 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 id="off-title" className="font-sans text-lg font-medium">
                  Desactivar su cuenta
                </h2>
                <p className="text-muted-foreground">{name0} ya no podrá entrar. No se borra nada y la puedes activar otra vez cuando quieras.</p>
              </div>
              <Button
                ref={deactivateRef}
                variant="outline"
                size="sm"
                className="shrink-0 text-err shadow-[inset_0_0_0_1.5px_var(--err)] not-disabled:hover:bg-err not-disabled:hover:text-white"
                onClick={() => setConfirming(true)}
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
      />
    </div>
  );
}

function withKey(set: Set<PermissionKey>, key: PermissionKey, on: boolean) {
  const next = new Set(set);
  if (on) next.add(key);
  else next.delete(key);
  return next;
}
