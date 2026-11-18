'use client';

import { Check, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { ROLE_KEYS, ROLE_LABELS, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import { startViewAsAction } from '@/app/panel/ver-como/actions';
import { linkTeamMemberAction, resendInviteAction, setActiveAction, setPermissionAction, updateMemberAction } from '../actions';
import { NETWORK_ERROR } from '@/lib/messages';

type CatalogEntry = { key: PermissionKey; label: string; description: string };
type MemberData = {
  id: string;
  name: string;
  email: string;
  role: RoleKey | null;
  active: boolean;
  invitationPending: boolean;
  permissions: PermissionKey[];
};
type TeamOption = { id: string; name: string };
/** linked: su ficha actual; options: las fichas libres más la suya; openRequest: su ficha tiene una solicitud en revisión. */
type TeamData = { linked: TeamOption | null; options: TeamOption[]; openRequest: boolean };

export function MemberEditor({
  member,
  isSelf,
  canViewAs,
  catalog,
  team,
}: {
  member: MemberData;
  isSelf: boolean;
  /** Mostrar "Ver el sistema como…" (no es ella misma, la cuenta está activa y no se está usando "Ver como"). */
  canViewAs: boolean;
  catalog: CatalogEntry[];
  team: TeamData;
}) {
  const router = useRouter();

  // Datos guardados (base para saber si hay cambios sin guardar)
  const [saved, setSaved] = useState({ name: member.name, role: member.role });
  const [name, setName] = useState(member.name);
  const [role, setRole] = useState<RoleKey | null>(member.role);
  const [savingDetails, setSavingDetails] = useState(false);
  const dirty = name.trim() !== saved.name || role !== saved.role;
  const nameRef = useRef<HTMLInputElement>(null);
  const [nameError, setNameError] = useState<string | undefined>();
  const [focusName, setFocusName] = useState(0); // cada error nuevo vuelve a llevar el foco al nombre
  const detailsInFlight = useRef(false);
  const checkName = () => {
    const t = name.trim();
    if (!t) return 'Escribe su nombre.';
    if (t.length > 60) return 'El nombre puede tener hasta 60 letras.';
    return undefined;
  };

  const [perms, setPerms] = useState<Set<PermissionKey>>(new Set(member.permissions));
  const [busyPerms, setBusyPerms] = useState<Set<PermissionKey>>(new Set());

  const [active, setActive] = useState(member.active);
  const [confirming, setConfirming] = useState(false);
  const [changingActive, setChangingActive] = useState(false);
  const [resending, setResending] = useState(false);
  const confirmRef = useRef<HTMLParagraphElement>(null);
  const deactivateRef = useRef<HTMLButtonElement>(null);
  const reactivateRef = useRef<HTMLButtonElement>(null);
  const focusReactivate = useRef(false);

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

  const showTeam = role === 'coach' || team.linked !== null;
  const teamDirty = showTeam && teamChoice !== savedTeam;
  // La solicitud abierta es de la ficha que tenía al abrir la pantalla; si ya se cambió, ya se retiró.
  const withdrawsRequest = team.openRequest && savedTeam === (team.linked?.id ?? '') && teamDirty;

  useUnsavedGuard(dirty || teamDirty);

  useEffect(() => {
    if (focusTeam) teamRef.current?.focus();
  }, [focusTeam]);

  useEffect(() => {
    if (focusName) nameRef.current?.focus();
  }, [focusName]);

  // Si al quitar la ficha la sección desaparece (ya no es coach), el foco pasa al título siguiente.
  useEffect(() => {
    if (!showTeam && focusAfterUnlink.current) {
      focusAfterUnlink.current = false;
      permsTitleRef.current?.focus();
    }
  }, [showTeam]);

  useEffect(() => {
    if (focusReactivate.current && !active && !changingActive) {
      focusReactivate.current = false;
      reactivateRef.current?.focus();
    }
  }, [active, changingActive]);

  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    if (!role || !dirty || detailsInFlight.current) return;
    const nErr = checkName();
    if (nErr) {
      setNameError(nErr);
      setFocusName((n) => n + 1);
      return;
    }
    setNameError(undefined);
    detailsInFlight.current = true;
    setSavingDetails(true);
    const sentName = name;
    const sentRole = role;
    try {
      const r = await updateMemberAction(member.id, { name: sentName, role: sentRole });
      if (r.ok) {
        setSaved({ name: sentName.trim(), role: sentRole });
        // Si siguió escribiendo mientras se guardaba, se conserva lo nuevo como cambio sin guardar.
        setName((cur) => (cur === sentName ? sentName.trim() : cur));
        toast.success('Guardado');
        router.refresh();
      } else if (r.field === 'name') {
        setNameError(r.message);
        setFocusName((n) => n + 1);
        toast.error(r.message);
      } else {
        toast.error(r.message);
      }
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      detailsInFlight.current = false;
      setSavingDetails(false);
    }
  }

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

  async function togglePermission(key: PermissionKey, on: boolean) {
    if (busyPerms.has(key)) return;
    setBusyPerms((b) => new Set(b).add(key));
    setPerms((p) => {
      const next = new Set(p);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
    let failure: string | null = null;
    try {
      const r = await setPermissionAction(member.id, key, on);
      if (!r.ok) failure = r.message;
    } catch {
      failure = NETWORK_ERROR;
    }
    if (failure) {
      setPerms((p) => {
        const next = new Set(p);
        if (on) next.delete(key);
        else next.add(key);
        return next;
      });
      toast.error(failure);
    } else {
      toast.success('Guardado');
    }
    setBusyPerms((b) => {
      const next = new Set(b);
      next.delete(key);
      return next;
    });
  }

  async function changeActive(next: boolean): Promise<boolean> {
    try {
      const r = await setActiveAction(member.id, next);
      if (!r.ok) {
        toast.error(r.message);
        return false;
      }
      setActive(next);
      router.refresh();
      return true;
    } catch {
      toast.error(NETWORK_ERROR);
      return false;
    }
  }

  async function deactivate() {
    setChangingActive(true);
    focusReactivate.current = true; // al desactivar, el foco pasa a "Reactivar cuenta"
    const ok = await changeActive(false);
    setChangingActive(false);
    setConfirming(false);
    if (!ok) focusReactivate.current = false;
    if (ok) {
      toast(`Desactivaste a ${saved.name}. Ya no puede entrar.`, {
        duration: 10000,
        action: { label: 'Deshacer', onClick: () => void reactivate() },
      });
    }
  }

  async function reactivate() {
    setChangingActive(true);
    const ok = await changeActive(true);
    setChangingActive(false);
    if (ok) toast.success(`Reactivaste a ${saved.name}.`);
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

  const pill =
    'group/pill flex min-h-12 cursor-pointer items-center rounded-full border border-border bg-card px-5 text-base has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50';

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8">
      <header>
        <Link href="/panel/usuarios" className="mb-4 inline-flex min-h-12 items-center text-primary hover:underline">
          ← Usuarios
        </Link>
        <h1 className="font-heading text-4xl">{saved.name}</h1>
        <p className="text-muted-foreground">{member.email}</p>
        {!active && <p className="mt-2 font-medium text-destructive">Esta cuenta está desactivada.</p>}
      </header>

      {active && member.invitationPending && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary p-5">
          <p>Todavía no elige su contraseña.</p>
          <Button variant="outline" onClick={resend} disabled={resending}>
            {resending ? 'Enviando…' : 'Reenviar invitación'}
          </Button>
        </div>
      )}

      <form onSubmit={saveDetails} className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6" noValidate>
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Nombre</Label>
          <Input
            id="name"
            ref={nameRef}
            value={name}
            maxLength={60}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setNameError(checkName())}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? 'name-error' : undefined}
          />
          {nameError && <p id="name-error" className="text-destructive">{nameError}</p>}
        </div>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-base font-medium">Rol</legend>
          <div className="flex flex-wrap gap-3">
            {ROLE_KEYS.map((r) => (
              <label key={r} className={pill}>
                <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="sr-only" />
                <Check className="mr-2 hidden size-4 group-has-[:checked]/pill:block" aria-hidden />
                {ROLE_LABELS[r]}
              </label>
            ))}
          </div>
          <p className="text-base text-muted-foreground">Cambiar el rol no cambia sus permisos.</p>
        </fieldset>
        <Button type="submit" disabled={!dirty || !name.trim() || !role || savingDetails}>
          {savingDetails ? 'Guardando…' : 'Guardar'}
        </Button>
        {!dirty && <p className="-mt-2 text-base text-muted-foreground">Cambia algo para poder guardar.</p>}
      </form>

      {showTeam && (
        <section aria-labelledby="team-title" className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6">
          <h2 id="team-title" className="font-heading text-2xl">Ficha en el equipo</h2>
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
              className="h-12 w-full rounded-lg border border-input bg-card px-3 text-base focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-invalid:border-destructive"
            >
              <option value="">Todavía no tiene ficha</option>
              {team.options.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            {teamError && <p id="team-member-error" className="text-destructive">{teamError}</p>}
            {/* Siempre presente para que el lector de pantalla anuncie el aviso cuando aparece. */}
            <div id="team-member-warning" role="status">
              {withdrawsRequest && (
                <p className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 font-medium text-destructive">
                  <TriangleAlert className="mt-1 size-5 shrink-0" aria-hidden />
                  Si cambias su ficha, se retira la solicitud que tiene en revisión.
                </p>
              )}
            </div>
          </div>
          <Button variant="outline" className="self-start" onClick={() => void saveTeam()} disabled={savingTeam || !teamDirty}>
            {savingTeam ? 'Guardando…' : 'Guardar ficha'}
          </Button>
        </section>
      )}

      <section aria-labelledby="perms-title" className="flex flex-col gap-1">
        <h2 id="perms-title" ref={permsTitleRef} tabIndex={-1} className="font-heading text-2xl outline-none">Qué puede hacer</h2>
        <p className="mb-2 text-muted-foreground">Cada cambio se guarda al momento.</p>
        {catalog.map((p) => {
          const locked = isSelf && p.key === 'cuentas.gestionar';
          return (
            <label key={p.key} className="flex min-h-12 items-start justify-between gap-4 rounded-xl px-2 py-3 hover:bg-muted">
              <span>
                <span id={`perm-${p.key}-title`} className="block font-medium">{p.label}</span>
                <span id={`perm-${p.key}-desc`} className="block text-base text-muted-foreground">{p.description}</span>
                {locked && <span id={`perm-${p.key}-lock`} className="mt-1 block text-base font-medium">No puedes quitarte este permiso a ti.</span>}
              </span>
              <Switch
                showState
                aria-labelledby={`perm-${p.key}-title`}
                aria-describedby={locked ? `perm-${p.key}-desc perm-${p.key}-lock` : `perm-${p.key}-desc`}
                checked={perms.has(p.key)}
                disabled={locked || busyPerms.has(p.key)}
                onCheckedChange={(checked) => void togglePermission(p.key, checked)}
                className="mt-1"
              />
            </label>
          );
        })}
      </section>

      {!isSelf && (
        <section className="flex flex-col gap-3 border-t border-border pt-6">
          {active ? (
            confirming ? (
              <div className="flex flex-col gap-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-5">
                <p ref={confirmRef} tabIndex={-1} className="outline-none">
                  ¿Desactivar a {saved.name}? Ya no podrá entrar. Puedes reactivarla cuando quieras.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button variant="destructive" onClick={deactivate} disabled={changingActive}>
                    {changingActive ? 'Desactivando…' : 'Sí, desactivar'}
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={changingActive}
                    onClick={() => {
                      setConfirming(false);
                      setTimeout(() => deactivateRef.current?.focus(), 0);
                    }}
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            ) : (
              <Button ref={deactivateRef} variant="outline" onClick={() => setConfirming(true)} className="self-start">
                Desactivar cuenta
              </Button>
            )
          ) : (
            <Button ref={reactivateRef} variant="outline" onClick={reactivate} disabled={changingActive} className="self-start">
              {changingActive ? 'Reactivando…' : 'Reactivar cuenta'}
            </Button>
          )}
          {canViewAs && active && !confirming && (
            <div className="flex flex-col gap-1">
              <Button variant="ghost" className="self-start" onClick={() => void viewAs()} disabled={startingViewAs}>
                {startingViewAs ? 'Abriendo…' : `Ver el sistema como ${saved.name}`}
              </Button>
              <p className="text-base text-muted-foreground">Para revisar qué ve y qué puede hacer. Mientras lo usas no se guarda nada.</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
