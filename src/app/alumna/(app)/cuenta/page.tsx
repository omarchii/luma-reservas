import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Marca } from '@/components/alumna/marca';
import { SaldoCard } from '@/components/alumna/saldo-card';
import { AppColumns } from '@/components/alumna/shell';
import { SignOutButton } from '@/components/alumna/sign-out-button';
import { db } from '@/db';
import { menuGroups } from '@/lib/alumna/menu';
import { loadSaldo, saldoTexto } from '@/lib/alumna/saldo';
import { requireAlumna } from '@/lib/alumna/session';
import { getSetting } from '@/lib/settings/service';

export const metadata: Metadata = { title: 'Tu cuenta' };

/**
 * Tu cuenta: el menú del celular. Los renglones salen de MENU (src/lib/alumna/menu.ts): cada paquete agrega el suyo.
 * No está redibujada con la línea (PENDIENTES-FABLE.md): va con sus piezas, tarjetas blancas sobre marfil.
 */
export default async function CuentaPage() {
  const alumna = await requireAlumna();
  const pase = saldoTexto(await loadSaldo(db, alumna.id, new Date()));
  const address = (await getSetting(db, 'direccion'))?.value;
  const studio = ['LÜMA Pilates', address?.direccion, address?.ciudad].map((p) => p?.trim()).filter(Boolean).join(' · ');

  return (
    <AppColumns>
      <Marca className="lg:hidden" />
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-[30px] leading-[1.1] tracking-[-0.025em] lg:text-[40px]">Tu cuenta</h1>
        <p className="text-base [overflow-wrap:anywhere] text-(--a-txt2)">{alumna.email}</p>
      </header>

      {/* El pase «Tu paquete» (cuenta de cel2): la tarjeta del saldo, que lleva a Mis clases (2d). */}
      <Link href="/mis-clases" aria-label={`Tu paquete: ${pase.big} ${pase.title}, ${pase.sub}. Ver mi paquete`} className="rounded-[20px] outline-none focus-visible:ring-2 focus-visible:ring-ink">
        <SaldoCard texto={pase} className="shadow-(--a-card-shadow)" />
      </Link>

      {menuGroups().map((group) => (
        <section key={group.id} aria-labelledby={`grupo-${group.id}`} className="flex flex-col gap-2">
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

      <div className="lg:max-w-sm">
        <SignOutButton />
      </div>
      <p className="text-center text-sm text-(--a-txt2) lg:max-w-sm">{studio}</p>
    </AppColumns>
  );
}
