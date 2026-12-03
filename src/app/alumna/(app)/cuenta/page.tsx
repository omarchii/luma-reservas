import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { PaqueteFichas } from '@/components/alumna/cuenta/fichas';
import { MosaicoMenu } from '@/components/alumna/cuenta/mosaico';
import { TarjetaCelular } from '@/components/alumna/cuenta/tarjeta-celular';
import { ProximaClase } from '@/components/alumna/proxima-clase';
import { AppColumns } from '@/components/alumna/shell';
import { SignOutButton } from '@/components/alumna/sign-out-button';
import { db } from '@/db';
import { datosItem, menuGroups } from '@/lib/alumna/menu';
import { loadProxima } from '@/lib/alumna/rail';
import { loadSaldoHoy } from '@/lib/alumna/saldo-hoy';
import { requireAlumna } from '@/lib/alumna/session';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Tu cuenta' };

/**
 * Tu cuenta. En celular, una lista: tu nombre, tu paquete con sus fichas, el menú por grupos y «Cerrar sesión».
 * En computadora, un mosaico: tú, tu paquete, una tarjeta por renglón del menú, tu próxima clase, «LÜMA en tu celular»
 * y «Cerrar sesión». Los renglones salen de MENU (src/lib/alumna/menu.ts): cada paquete agrega el suyo.
 */
export default async function CuentaPage() {
  const alumna = await requireAlumna();
  const [saldo, { proxima }] = await Promise.all([loadSaldoHoy(alumna.id), loadProxima(db, alumna.id, new Date())]);
  const datos = datosItem();
  const nombre = [alumna.name, alumna.lastName].filter(Boolean).join(' ');

  const yo = (
    <>
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-ink font-heading text-[20px] text-background lg:size-16 lg:text-[26px]">
        {alumna.name.slice(0, 1).toUpperCase()}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="font-heading text-[20px] leading-[1.2] font-normal [overflow-wrap:anywhere] lg:text-[22px]">{nombre}</b>
        <span className="text-sm text-(--a-txt2) [overflow-wrap:anywhere]">{alumna.email}</span>
        {alumna.phone ? <span className="hidden text-sm text-(--a-txt2) lg:block">{alumna.phone}</span> : null}
      </span>
    </>
  );

  return (
    <AppColumns>
      <Marca className="lg:hidden" />
      <header className="flex flex-col gap-2">
        <p className={cn(ET, 'hidden lg:block')}>Hola, {alumna.name}</p>
        <h1 className="font-heading text-[30px] leading-[1.1] tracking-[-0.025em] lg:text-[40px]">
          Tu <em className="not-italic lg:text-em">cuenta</em>
        </h1>
      </header>

      {/* Celular: tu nombre con tu inicial. */}
      <div className="flex items-center gap-3.5 lg:hidden">{yo}</div>

      {/* Computadora, arriba: tú (lleva a Mis datos cuando existe) y tu paquete. */}
      <div className="grid gap-4 lg:grid-cols-[5fr_7fr] lg:items-stretch">
        {datos ? (
          <Link href={datos.href} aria-label={`Mis datos: ${nombre}`} className="hidden items-center gap-4 rounded-[24px] bg-(--a-card) p-5 shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink lg:flex">
            {yo}
            <span className="flex shrink-0 items-center gap-1 text-sm font-medium">
              Mis datos
              <ChevronRight aria-hidden className="size-5 text-(--a-txt2)" strokeWidth={1.6} />
            </span>
          </Link>
        ) : (
          <div className="hidden items-center gap-4 rounded-[24px] bg-(--a-card) p-5 shadow-(--a-card-shadow) lg:flex">{yo}</div>
        )}
        <PaqueteFichas saldo={saldo} />
      </div>

      <MosaicoMenu />

      {/* Celular: el menú por grupos. */}
      {menuGroups().map((group) => (
        <section key={group.id} aria-labelledby={`grupo-${group.id}`} className="flex flex-col gap-2 lg:hidden">
          <h2 id={`grupo-${group.id}`} className="px-1 font-sans text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase">
            {group.label}
          </h2>
          <div className="overflow-hidden rounded-[24px] bg-(--a-card) shadow-(--a-card-shadow)">
            {group.items.map((item) => (
              <Link key={item.id} href={item.href} className="flex min-h-16 items-center gap-3.5 px-4 py-3 outline-none not-first:border-t not-first:border-(--a-hair) hover:bg-background focus-visible:bg-background">
                <item.icon aria-hidden className="size-[22px] shrink-0" strokeWidth={1.6} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{item.title}</span>
                  <span className="block text-sm text-(--a-txt2)">{item.detail}</span>
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
              </Link>
            ))}
          </div>
        </section>
      ))}

      {/* Computadora, abajo: tu próxima clase (si tienes) junto a «LÜMA en tu celular». */}
      <div className={cn('hidden gap-4 lg:grid', proxima ? 'lg:grid-cols-2' : 'lg:grid-cols-1')}>
        {proxima ? <ProximaClase proxima={proxima} idTitulo="cuenta-proxima" nivel="h2" /> : null}
        <TarjetaCelular />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
        <div className="lg:w-56">
          <SignOutButton />
        </div>
        <p className="hidden text-sm text-(--a-txt2) [overflow-wrap:anywhere] lg:block">Entraste con {alumna.email}</p>
      </div>
    </AppColumns>
  );
}
