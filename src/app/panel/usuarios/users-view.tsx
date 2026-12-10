'use client';

import { ChevronRight, Search, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { AccountStatus, type AccountStatusKind } from '@/components/kit/account-status';
import { Avatar } from '@/components/kit/avatar';
import { EmptyState } from '@/components/kit/empty-state';
import { PageHead } from '@/components/kit/page-head';
import { Pill } from '@/components/kit/pill';
import { Pista } from '@/components/kit/pista';
import { Sheet } from '@/components/kit/sheet';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isDesktop } from '@/lib/breakpoints';
import type { RoleKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { NewMemberForm, SendInviteButton, type NewMemberData } from './nueva/new-member-form';

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: RoleKey | null;
  roleLabel: string;
  canChange: string;
  lastSignIn: string;
  status: AccountStatusKind;
  photoUrl: string | null;
  isSelf: boolean;
};

type Filter = '' | RoleKey;
const FILTERS: { value: Filter; label: string }[] = [
  { value: '', label: 'Todas' },
  { value: 'duena', label: 'Gerencia' },
  { value: 'recepcion', label: 'Recepción' },
  { value: 'coach', label: 'Coaches' },
];

/** Lo secundario de la tabla sale solo si cabe en la tarjeta (DESIGN_RULES §6): primero se va «Entró por última vez» y luego «Qué puede cambiar». */
const QUE_PUEDE = 'lg:@min-[42rem]:table-cell';
const ULTIMA_VEZ = 'lg:@min-[56rem]:table-cell';
const COLUMNAS: [titulo: string, desde?: string][] = [
  ['Persona'],
  ['Rol'],
  ['Qué puede cambiar', `hidden ${QUE_PUEDE}`],
  ['Entró por última vez', `hidden ${ULTIMA_VEZ}`],
  ['Estado'],
];

/** Sin acentos ni mayúsculas, para que "maria" encuentre a "María". */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function UsersView({ rows, newMember }: { rows: UserRow[]; newMember: NewMemberData }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [sending, setSending] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const shown = useMemo(() => {
    const q = fold(query.trim());
    return rows.filter((r) => (!filter || r.role === filter) && (!q || fold(`${r.name} ${r.email} ${r.roleLabel}`).includes(q)));
  }, [rows, filter, query]);

  const count = rows.length === 1 ? '1 persona del equipo' : `${rows.length} personas del equipo`;

  return (
    <div className="flex flex-col gap-6">
      <PageHead
        eyebrow="Ajustes"
        eyebrowPhoneOnly
        title="Quién entra al"
        highlight="panel"
        description={`${count} y lo que puede hacer cada una.`}
        descriptionDesktopOnly
        actions={
          <Link
            href="/panel/usuarios/nueva"
            className={buttonVariants()}
            onClick={(e) => {
              // En computadora se agrega en una hoja sin salir de la lista; en el celular, en su propia pantalla.
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              if (isDesktop()) {
                e.preventDefault();
                setAdding(true);
              }
            }}
          >
            <UserPlus className="size-5" aria-hidden />
            Agregar persona
          </Link>
        }
      />

      {/* Si no caben en un renglón (con la letra más grande, a 1024), la búsqueda baja en vez de cortarse. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Pista label="Filtrar por rol" options={FILTERS} value={filter} onChange={setFilter} className="self-start" />
        <label className="relative block w-full lg:w-auto lg:max-w-[340px] lg:min-w-[17rem] lg:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <span className="sr-only">Buscar persona</span>
          <Input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre o correo"
            className="h-12 rounded-full pr-3 pl-11 placeholder:text-[0.9375rem]"
          />
        </label>
      </div>

      <section aria-label="Personas" className="@container rounded-card bg-surface px-4 py-1 shadow-card lg:px-2.5 lg:pt-1.5 lg:pb-2.5">
        <p role="status" className="sr-only">
          {query || filter ? (shown.length === 1 ? '1 persona' : `${shown.length} personas`) : ''}
        </p>
        {shown.length === 0 ? (
          <EmptyState
            level={3}
            icon={<Search />}
            title="No encontré a nadie con ese nombre"
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery('');
                  setFilter('');
                  searchRef.current?.focus();
                }}
              >
                Quitar búsqueda y filtro
              </Button>
            }
          >
            Revisa cómo lo escribiste o quita el filtro.
          </EmptyState>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead className="hidden lg:table-header-group">
              <tr>
                {COLUMNAS.map(([h, desde]) => (
                  <th key={h} scope="col" className={cn('border-b border-border px-3.5 pt-4 pb-3 text-xs leading-none font-semibold tracking-[.2em] whitespace-nowrap text-muted-ink uppercase', desde)}>
                    {h}
                  </th>
                ))}
                <th scope="col" className="border-b border-border">
                  <span className="sr-only">Abrir</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr
                  key={r.id}
                  className={cn(
                    'relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 border-t border-border py-3.5 first:border-t-0',
                    'lg:table-row lg:border-0 lg:py-0 lg:transition-colors lg:duration-(--t-fast) lg:hover:bg-background',
                    '[&>td]:lg:border-t [&>td]:lg:border-border [&>td]:lg:px-3.5 [&>td]:lg:py-2 [&>td]:lg:align-middle lg:first:[&>td]:border-t-0',
                    'lg:[&>td:first-child]:rounded-l-xl lg:[&>td:last-child]:rounded-r-xl',
                    r.id === justAdded && 'animate-[luma-flash_1.6s_var(--e-out)] motion-reduce:animate-none',
                  )}
                >
                  <td className="col-start-1 min-w-0">
                    <Link
                      href={`/panel/usuarios/${r.id}`}
                      className="flex min-h-12 items-center gap-3.5 rounded-xl outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-(--em)"
                    >
                      <Avatar name={r.name} src={r.photoUrl} />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-2 leading-snug font-medium">
                          {r.name}
                          {r.isSelf && <Pill className="min-h-[22px] px-2.5 py-px">Tú</Pill>}
                          {r.id === justAdded && <Pill tone="accent" className="min-h-[22px] px-2.5 py-px">Nueva</Pill>}
                        </span>
                        <span className="block truncate text-muted-foreground">{r.email}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="hidden lg:table-cell">{r.roleLabel}</td>
                  <td className={cn('hidden', QUE_PUEDE)}>{r.canChange}</td>
                  <td className={cn('hidden', ULTIMA_VEZ)}>{r.lastSignIn}</td>
                  <td className="col-start-1 pl-[3.625rem] lg:pl-3.5">
                    <AccountStatus status={r.status} />
                  </td>
                  <td className="col-start-2 row-span-2 row-start-1 lg:w-[60px] lg:text-right">
                    <ChevronRight className="inline size-5 text-muted-foreground" aria-hidden />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <Sheet
        open={adding}
        onOpenChange={(o) => {
          if (!sending) setAdding(o);
        }}
        eyebrow="Permisos"
        title="Agregar persona"
        footer={
          <>
            <Button variant="outline" onClick={() => setAdding(false)} disabled={sending}>
              Cancelar
            </Button>
            <SendInviteButton pending={sending} />
          </>
        }
      >
        <NewMemberForm
          {...newMember}
          onPendingChange={setSending}
          guardLeaving={false}
          onCreated={(c) => {
            setAdding(false);
            setFilter('');
            setQuery('');
            setJustAdded(c.id);
            router.refresh();
          }}
        />
      </Sheet>
    </div>
  );
}
