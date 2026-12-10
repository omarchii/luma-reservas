'use client';

import { Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Pill } from '@/components/kit/pill';
import { Pista } from '@/components/kit/pista';
import { showUndo } from '@/components/kit/undo-toast';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { ActionResult } from '@/lib/action-result';
import { describedBy } from '@/lib/aria-campo';
import { NETWORK_ERROR } from '@/lib/messages';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { describePermissions, extrasForRole, missingForRole, permissionPhrase } from '@/lib/permissions/describe';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import type { PuestoVista } from '@/lib/puestos/nombres';
import { cn } from '@/lib/utils';
import { setPermissionAction } from '../actions';

/** Los permisos en grupos, con las palabras de esta pantalla. Cubren todo el catálogo. */
const GROUPS = PERMISSION_GROUPS;

/** "una coach" · "gerencia" · "recepción", para "Extra para …" y "Volver a lo normal de …"; un agregado, su nombre. */
const ROLE_NORMAL: Partial<Record<string, string>> = { coach: 'una coach', duena: 'gerencia', recepcion: 'recepción' };

type Change = { key: PermissionKey; on: boolean };

function withKey(set: ReadonlySet<PermissionKey>, key: PermissionKey, on: boolean) {
  const next = new Set(set);
  if (on) next.add(key);
  else next.delete(key);
  return next;
}

/**
 * Los permisos de una persona, guardados uno por uno al momento.
 * - El interruptor cambia en cuanto se toca; si el servidor no lo acepta, regresa.
 * - Los guardados de un mismo permiso van en fila: nunca hay dos a la vez (así un Deshacer no se adelanta).
 * - `isBusy` lee una ref (no el estado de React), para que dos toques seguidos no pasen los dos.
 */
export function usePermissionQueue(memberId: string, initial: readonly PermissionKey[]) {
  const [perms, setPerms] = useState<ReadonlySet<PermissionKey>>(() => new Set(initial));
  const counts = useRef(new Map<PermissionKey, number>());
  const chains = useRef(new Map<PermissionKey, Promise<unknown>>());
  const [busy, setBusy] = useState<ReadonlySet<PermissionKey>>(new Set());

  function bump(key: PermissionKey, by: 1 | -1) {
    const n = (counts.current.get(key) ?? 0) + by;
    if (n > 0) counts.current.set(key, n);
    else counts.current.delete(key);
    setBusy(new Set(counts.current.keys()));
  }

  function save(key: PermissionKey, on: boolean): Promise<ActionResult<void>> {
    bump(key, 1);
    const prev = chains.current.get(key) ?? Promise.resolve();
    const run = prev.then(async (): Promise<ActionResult<void>> => {
      setPerms((p) => withKey(p, key, on));
      let r: ActionResult<void>;
      try {
        r = await setPermissionAction(memberId, key, on);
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

  return { perms, busy, isBusy: (key: PermissionKey) => counts.current.has(key), save };
}

export function PermissionsCard({
  memberId,
  name,
  role,
  savingRole,
  onChangeRole,
  initial,
  templates,
  puestos,
  isSelf,
  active,
  onBusyChange,
  className,
}: {
  memberId: string;
  name: string;
  role: string | null;
  /** El puesto que se está guardando (o null). */
  savingRole: string | null;
  onChangeRole: (role: string) => void;
  initial: readonly PermissionKey[];
  /** Plantillas de puesto guardadas: "Extra para…" y "Volver a lo normal" se miden contra ellas. */
  templates: Record<string, PermissionKey[]>;
  puestos: PuestoVista[];
  isSelf: boolean;
  active: boolean;
  /** Avisa si hay algo guardándose (para avisar antes de salir). */
  onBusyChange: (busy: boolean) => void;
  className?: string;
}) {
  const { perms, busy, isBusy, save } = usePermissionQueue(memberId, initial);
  const [resetting, setResetting] = useState(false);
  const resettingRef = useRef(false);
  const anyBusy = busy.size > 0 || resetting;

  useEffect(() => {
    onBusyChange(anyBusy);
  }, [anyBusy, onBusyChange]);

  const normalDe = (k: string) => ROLE_NORMAL[k] ?? puestos.find((p) => p.clave === k)?.nombre ?? k;
  const locked = (key: PermissionKey) => isSelf && key === 'cuentas.gestionar';
  const template = role ? templates[role] : undefined;
  const extras = new Set(role ? extrasForRole(role, perms, template) : []);
  const toAdd = role ? missingForRole(role, perms, template) : [];
  // A ella misma no se le quita "Decidir quién entra" (el servidor tampoco lo deja).
  const toRemove = [...extras].filter((k) => !locked(k));
  const differs = toAdd.length + toRemove.length > 0;

  async function toggle(key: PermissionKey, on: boolean) {
    if (isBusy(key)) return;
    const r = await save(key, on);
    if (!r.ok) {
      toast.error(r.message);
      return;
    }
    // El Deshacer aparece cuando el primer guardado ya terminó: el contrario nunca se le adelanta.
    showUndo(`Listo. ${name} ${on ? 'ya' : 'ya no'} puede ${permissionPhrase(key)}.`, () => save(key, !on));
  }

  /** Aplica varios cambios y regresa los que sí se guardaron (y el primer error, si hubo). */
  async function applyMany(changes: Change[]) {
    const results = await Promise.all(changes.map((c) => save(c.key, c.on)));
    const done = changes.filter((_, i) => results[i].ok);
    const failed = results.find((r): r is Extract<ActionResult<void>, { ok: false }> => !r.ok);
    return { done, failed };
  }

  async function undoMany(changes: Change[]): Promise<ActionResult<void>> {
    const { failed } = await applyMany(changes.map((c) => ({ key: c.key, on: !c.on })));
    return failed ?? { ok: true, data: undefined };
  }

  async function backToNormal() {
    if (!role || resettingRef.current) return;
    const changes: Change[] = [...toRemove.map((key) => ({ key, on: false })), ...toAdd.map((key) => ({ key, on: true }))];
    resettingRef.current = true;
    setResetting(true);
    const { done, failed } = await applyMany(changes);
    resettingRef.current = false;
    setResetting(false);
    if (!failed) {
      showUndo(`Listo. ${name} quedó con lo normal de ${normalDe(role)}.`, () => undoMany(done));
    } else if (done.length > 0) {
      // Lo que sí se guardó se puede deshacer; lo demás se queda como estaba.
      showUndo('Algunos permisos no se guardaron. Revisa los interruptores e intenta de nuevo.', () => undoMany(done));
    } else {
      toast.error(failed.message);
    }
  }

  return (
    <section aria-labelledby="perms-title" className={className}>
      <h2 id="perms-title" className="mb-3.5 text-2xl">
        Qué puede hacer
      </h2>
      <div className="flex flex-col gap-2">
        <span id="role-label" className="text-[15px] font-medium">
          Su rol
        </span>
        {/* Su contenedor: en computadora la letra de la pista se aprieta contra el ancho de esta columna, no el de la ventana. */}
        <div className="@container flex flex-col">
          <Pista
            labelledBy="role-label"
            options={puestos.map((p) => ({ value: p.clave, label: p.nombre }))}
            value={savingRole ?? role}
            busyValue={savingRole}
            disabled={savingRole !== null}
            onChange={onChangeRole}
            // El puesto se guarda solo: con el teclado, las flechas no guardan cada puesto por el que pasa.
            selectOnFocus={false}
            className="self-start"
          />
        </div>
        {!role && <p className="text-muted-foreground">Todavía no tiene rol. Elige uno.</p>}
      </div>

      <div className="mt-3 flex flex-col items-start gap-1 border-y border-border py-3.5">
        <span className="text-[13px] font-medium tracking-[.16em] text-muted-foreground uppercase">En pocas palabras</span>
        {/* Sin aria-live: el aviso de abajo ya dice qué cambió. */}
        <p className="text-lg leading-snug">{describePermissions(name, perms)}</p>
        {role && differs && active && (
          <Button variant="link" onClick={() => void backToNormal()} loading={resetting}>
            {!resetting && <Undo2 className="size-4" aria-hidden />}
            {`Volver a lo normal de ${normalDe(role)}`}
          </Button>
        )}
      </div>

      {GROUPS.map((g) => (
        <div key={g.id} role="group" aria-labelledby={`g-${g.id}`}>
          <h3 id={`g-${g.id}`} className="mt-5.5 mb-0.5 border-t border-border pt-4.5 text-sm leading-tight font-medium tracking-[.14em] text-muted-foreground uppercase">
            {g.title}
          </h3>
          {g.items.map((p, i) => {
            const isLocked = locked(p.key);
            const saving = busy.has(p.key);
            return (
              <div key={p.key} className={cn('flex min-h-16 items-center justify-between gap-4 py-3', i > 0 && 'border-t border-border')}>
                <div className="min-w-0">
                  <p className="flex flex-col gap-1 lg:flex-row lg:flex-wrap lg:items-center lg:gap-2">
                    <b id={`perm-${p.key}-title`} className="font-medium">
                      {p.label}
                    </b>
                    {role && extras.has(p.key) && (
                      <Pill tone="accent" className="min-h-[22px] w-max px-2.5 py-px">{`Extra para ${normalDe(role)}`}</Pill>
                    )}
                  </p>
                  {p.description && (
                    <p id={`perm-${p.key}-desc`} className="text-muted-foreground">
                      {p.description}
                    </p>
                  )}
                  {isLocked && (
                    <p id={`perm-${p.key}-lock`} className="mt-1 font-medium">
                      No puedes quitarte este permiso a ti.
                    </p>
                  )}
                </div>
                <span className="flex shrink-0 items-center gap-2.5">
                  {saving && (
                    <span aria-hidden className="text-base text-muted-foreground">
                      Guardando…
                    </span>
                  )}
                  <Switch
                    aria-labelledby={`perm-${p.key}-title`}
                    aria-describedby={describedBy(p.description && `perm-${p.key}-desc`, isLocked && `perm-${p.key}-lock`)}
                    aria-busy={saving || undefined}
                    checked={perms.has(p.key)}
                    disabled={isLocked || !active}
                    readOnly={saving}
                    onCheckedChange={(checked) => void toggle(p.key, checked)}
                  />
                </span>
              </div>
            );
          })}
        </div>
      ))}
      {/* El lector oye que está guardando; el "Guardando…" visible va escondido para no repetirse. */}
      <p role="status" className="sr-only">
        {anyBusy ? 'Guardando…' : ''}
      </p>
    </section>
  );
}
