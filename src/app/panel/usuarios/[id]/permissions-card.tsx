'use client';

import { Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Pill } from '@/components/kit/pill';
import { Segmented } from '@/components/kit/segmented';
import { showUndo } from '@/components/kit/undo-toast';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { ActionResult } from '@/lib/action-result';
import { NETWORK_ERROR } from '@/lib/messages';
import { ROLE_LABELS, ROLE_ORDER, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import { describePermissions, extrasForRole, missingForRole, permissionPhrase } from '@/lib/permissions/describe';
import { cn } from '@/lib/utils';
import { setPermissionAction } from '../actions';

/** Los permisos en grupos, con las palabras de esta pantalla. Cubren todo el catálogo. */
const GROUPS: { title: string; items: { key: PermissionKey; label: string; description: string }[] }[] = [
  {
    title: 'Su perfil',
    items: [{ key: 'perfil.proponer', label: 'Proponer cambios a su perfil', description: 'Su foto y su texto. Gerencia los revisa antes de publicarse.' }],
  },
  {
    title: 'Tu página',
    items: [
      { key: 'estudio.ver', label: 'Ver los datos del estudio', description: 'Teléfono, dirección y horarios, sin cambiarlos.' },
      { key: 'estudio.editar', label: 'Editar los datos del estudio', description: 'Horario, dirección, contacto y redes.' },
      { key: 'equipo.editar', label: 'Editar el equipo', description: 'Fichas de todas, orden y quién se muestra.' },
      { key: 'galeria.editar', label: 'Editar la galería', description: 'Las fotos de tu página y sus descripciones, menos las del equipo.' },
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

/** "una coach" · "gerencia" · "recepción", para "Extra para …" y "Volver a lo normal de …". */
const ROLE_NORMAL: Record<RoleKey, string> = { coach: 'una coach', duena: 'gerencia', recepcion: 'recepción' };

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
  isSelf,
  active,
  onBusyChange,
  titleRef,
  className,
}: {
  memberId: string;
  name: string;
  role: RoleKey | null;
  /** El rol que se está guardando (o null). */
  savingRole: RoleKey | null;
  onChangeRole: (role: RoleKey) => void;
  initial: readonly PermissionKey[];
  /** Plantillas de rol guardadas: "Extra para…" y "Volver a lo normal" se miden contra ellas. */
  templates: Record<RoleKey, PermissionKey[]>;
  isSelf: boolean;
  active: boolean;
  /** Avisa si hay algo guardándose (para avisar antes de salir). */
  onBusyChange: (busy: boolean) => void;
  titleRef: React.Ref<HTMLHeadingElement>;
  className?: string;
}) {
  const { perms, busy, isBusy, save } = usePermissionQueue(memberId, initial);
  const [resetting, setResetting] = useState(false);
  const resettingRef = useRef(false);
  const anyBusy = busy.size > 0 || resetting;

  useEffect(() => {
    onBusyChange(anyBusy);
  }, [anyBusy, onBusyChange]);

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
      showUndo(`Listo. ${name} quedó con lo normal de ${ROLE_NORMAL[role]}.`, () => undoMany(done));
    } else if (done.length > 0) {
      // Lo que sí se guardó se puede deshacer; lo demás se queda como estaba.
      showUndo('Algunos permisos no se guardaron. Revisa los interruptores e intenta de nuevo.', () => undoMany(done));
    } else {
      toast.error(failed.message);
    }
  }

  return (
    <section aria-labelledby="perms-title" className={className}>
      <h2 id="perms-title" ref={titleRef} tabIndex={-1} className="mb-3.5 text-2xl outline-none">
        Qué puede hacer
      </h2>
      <div className="flex flex-col gap-2">
        <span id="role-label" className="text-[15px] font-medium">
          Su rol
        </span>
        <Segmented
          labelledBy="role-label"
          options={ROLE_ORDER.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
          value={savingRole ?? role}
          busyValue={savingRole}
          disabled={savingRole !== null}
          onChange={onChangeRole}
          // El rol se guarda solo: con el teclado, las flechas no guardan cada rol por el que pasa.
          selectOnFocus={false}
          className="self-start"
        />
        {!role && <p className="text-muted-foreground">Todavía no tiene rol. Elige uno.</p>}
      </div>

      <div className="mt-3 flex flex-col items-start gap-1 rounded-(--r-m) bg-tint px-4.5 py-4">
        <span className="text-[13px] font-medium tracking-[.16em] text-muted-foreground uppercase">En pocas palabras</span>
        {/* Sin aria-live: el aviso de abajo ya dice qué cambió. */}
        <p className="text-lg leading-snug">{describePermissions(name, perms)}</p>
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
            const saving = busy.has(p.key);
            return (
              <div key={p.key} className={cn('flex min-h-16 items-center justify-between gap-4 py-3', i > 0 && 'border-t border-border')}>
                <div className="min-w-0">
                  <p className="flex flex-col gap-1 lg:flex-row lg:flex-wrap lg:items-center lg:gap-2">
                    <b id={`perm-${p.key}-title`} className="font-medium">
                      {p.label}
                    </b>
                    {role && extras.has(p.key) && (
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
                  {saving && (
                    <span aria-hidden className="text-base text-muted-foreground">
                      Guardando…
                    </span>
                  )}
                  <Switch
                    aria-labelledby={`perm-${p.key}-title`}
                    aria-describedby={isLocked ? `perm-${p.key}-desc perm-${p.key}-lock` : `perm-${p.key}-desc`}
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
