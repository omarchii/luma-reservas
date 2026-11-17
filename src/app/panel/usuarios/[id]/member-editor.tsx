'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ROLE_KEYS, ROLE_LABELS, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import { resendInviteAction, setActiveAction, setPermissionAction, updateMemberAction } from '../actions';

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

const NETWORK_ERROR = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.';

export function MemberEditor({ member, isSelf, catalog }: { member: MemberData; isSelf: boolean; catalog: CatalogEntry[] }) {
  const router = useRouter();

  // Datos guardados (base para saber si hay cambios sin guardar)
  const [saved, setSaved] = useState({ name: member.name, role: member.role });
  const [name, setName] = useState(member.name);
  const [role, setRole] = useState<RoleKey | null>(member.role);
  const [savingDetails, setSavingDetails] = useState(false);
  const dirty = name.trim() !== saved.name || role !== saved.role;
  const nameRef = useRef<HTMLInputElement>(null);
  const [nameError, setNameError] = useState<string | undefined>();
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

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Con cambios sin guardar, cualquier enlace de la página pregunta antes de irse.
  useEffect(() => {
    if (!dirty) return;
    const ask = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!link || (link.getAttribute('target') ?? '_self') !== '_self') return;
      const href = link.getAttribute('href') ?? '';
      if (href.startsWith('#')) return;
      if (!window.confirm('Tienes cambios sin guardar. ¿Salir de todos modos?')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener('click', ask, true);
    return () => document.removeEventListener('click', ask, true);
  }, [dirty]);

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
    if (!role || !dirty || savingDetails) return;
    const nErr = checkName();
    if (nErr) {
      setNameError(nErr);
      nameRef.current?.focus();
      return;
    }
    setNameError(undefined);
    setSavingDetails(true);
    try {
      const r = await updateMemberAction(member.id, { name, role });
      if (r.ok) {
        setSaved({ name: name.trim(), role });
        setName(name.trim());
        toast.success('Guardado');
        router.refresh();
      } else if (r.field === 'name') {
        setNameError(r.message);
        nameRef.current?.focus();
        toast.error(r.message);
      } else {
        toast.error(r.message);
      }
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setSavingDetails(false);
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
          <p className="text-sm text-muted-foreground">Cambiar el rol no cambia sus permisos.</p>
        </fieldset>
        <Button type="submit" disabled={!dirty || !name.trim() || !role || savingDetails}>
          {savingDetails ? 'Guardando…' : 'Guardar'}
        </Button>
        {!dirty && <p className="-mt-2 text-sm text-muted-foreground">Cambia algo para poder guardar.</p>}
      </form>

      <section aria-labelledby="perms-title" className="flex flex-col gap-1">
        <h2 id="perms-title" className="font-heading text-2xl">Qué puede hacer</h2>
        <p className="mb-2 text-muted-foreground">Cada cambio se guarda al momento.</p>
        {catalog.map((p) => {
          const locked = isSelf && p.key === 'cuentas.gestionar';
          return (
            <label key={p.key} className="flex min-h-12 items-start justify-between gap-4 rounded-xl px-2 py-3 hover:bg-muted">
              <span>
                <span id={`perm-${p.key}-title`} className="block font-medium">{p.label}</span>
                <span id={`perm-${p.key}-desc`} className="block text-sm text-muted-foreground">{p.description}</span>
                {locked && <span id={`perm-${p.key}-lock`} className="mt-1 block text-sm font-medium">No puedes quitarte este permiso a ti.</span>}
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
        </section>
      )}
    </div>
  );
}
