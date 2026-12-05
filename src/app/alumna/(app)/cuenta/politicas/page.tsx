import { ChevronLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { PoliticasCuerpo } from '@/components/alumna/politicas/cuerpo';
import { IndicePoliticas } from '@/components/alumna/politicas/indice';
import { AppColumns } from '@/components/alumna/shell';
import { aTextLink } from '@/components/alumna/text-link';
import { db } from '@/db';
import { anclasDe, loadPoliticas, politicasTab } from '@/lib/alumna/politicas';
import { getAlumna } from '@/lib/alumna/session';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Términos y privacidad' };

/**
 * Términos y privacidad (`/cuenta/politicas`, `?ver=privacidad`). Abre también sin cuenta: Entrar lleva aquí antes
 * de que haya sesión. Por eso no llama `requireAlumna()`: el layout de `(app)` ya la deja sin armazón si no hay sesión,
 * y con la primera vez a medias la manda a Entrar (por eso Conócete no lleva aquí).
 */
export default async function PoliticasPage({ searchParams }: { searchParams: Promise<{ ver?: string | string[] }> }) {
  const [{ ver }, alumna] = await Promise.all([searchParams, getAlumna()]);
  const tab = politicasTab(ver);
  const { terminos, privacidad, contacto } = await loadPoliticas(db);
  const doc = tab === 'privacidad' ? privacidad : terminos;
  const ids = anclasDe(doc.secciones.map((s) => s.titulo));
  const secciones = doc.secciones.map((s, i) => ({ id: ids[i], titulo: s.titulo }));
  const cuerpo = <PoliticasCuerpo tab={tab} doc={doc} contacto={contacto} />;

  if (!alumna) {
    // Sin cuenta: la marca y «Entrar» (`btn sec xs`: 16 px a los lados en celular y 24 en computadora), como la cabecera
    // del horario sin cuenta (vitrina.tsx). `.cab` del dibujo: 16 px arriba y abajo, y 32 entre piezas en computadora.
    return (
      <div className="min-h-dvh bg-background">
        <header className="mx-auto flex w-full max-w-[1280px] items-center gap-3 px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-4 lg:min-h-20 lg:gap-8 lg:px-20">
          <Marca />
          <span className="flex-1" />
          <Link href="/entrar" className={cn(aButton({ variant: 'outline', size: 'sm' }), 'px-4 lg:px-6')}>
            Entrar
          </Link>
        </header>
        {/* `.f2-pols-g`: en computadora, el texto y el índice juntos al centro. */}
        <main className="mx-auto w-full px-5 pt-2 pb-10 lg:grid lg:max-w-[1200px] lg:grid-cols-[minmax(0,620px)_260px] lg:items-start lg:justify-center lg:gap-[72px] lg:px-10 lg:pt-8 lg:pb-[72px]">
          {cuerpo}
          <IndicePoliticas secciones={secciones} className="hidden lg:flex" />
        </main>
      </div>
    );
  }

  return (
    // La columna derecha va sin nombre: la zona con nombre es la `nav` «En esta página» de dentro (no dos anidadas).
    <AppColumns rail={<IndicePoliticas secciones={secciones} />} railDesktopOnly>
      {/* Celular: regresar a Tu cuenta y la marca (`.cab` del dibujo: el círculo a 18 px de arriba y las pestañas a 84). */}
      <div className="-mt-0.5 mb-0.5 flex h-10 items-center gap-3 lg:hidden">
        <Link
          href="/cuenta"
          aria-label="Regresar a Tu cuenta"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
        >
          <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </Link>
        <Marca className="ml-1" />
      </div>
      {/* Computadora: «Cuenta · Términos y privacidad» (`.f2-miga`), a 16 px del texto. La liga, de 44 px de alto como
          `.et .lnk` (sin mayúsculas ni espacio entre letras, carbón y 500), igual que en `CuentaCabeza`. */}
      <p className={cn(ET, 'hidden lg:-mb-2 lg:block')}>
        <Link href="/cuenta" className={cn(aTextLink, 'align-middle font-medium tracking-normal normal-case')}>
          <span>Cuenta</span>
        </Link>{' '}
        · Términos y privacidad
      </p>
      {cuerpo}
    </AppColumns>
  );
}
