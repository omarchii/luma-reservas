import type { Metadata } from 'next';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { CabeceraHija, CerrarHija } from '@/components/alumna/cerrar-hija';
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
 * Términos y privacidad (`/cuenta/politicas`, `?ver=privacidad`). Abre también sin cuenta y con la primera vez a medias:
 * la casilla de Tus datos lleva aquí antes de aceptarlos (D-62). Por eso no llama `requireAlumna()`: en los dos casos el
 * layout de `(app)` la deja sin armazón.
 */
export default async function PoliticasPage({ searchParams }: { searchParams: Promise<{ ver?: string | string[] }> }) {
  const [{ ver }, alumna] = await Promise.all([searchParams, getAlumna()]);
  const tab = politicasTab(ver);
  const { terminos, privacidad, contacto } = await loadPoliticas(db);
  const doc = tab === 'privacidad' ? privacidad : terminos;
  const ids = anclasDe(doc.secciones.map((s) => s.titulo));
  const secciones = doc.secciones.map((s, i) => ({ id: ids[i], titulo: s.titulo }));
  const suelta = !alumna || !!alumna.firstTime;
  const cuerpo = <PoliticasCuerpo tab={tab} doc={doc} contacto={contacto} suelta={suelta} />;

  if (suelta) {
    // Con la primera vez a medias ya entró: solo la marca. Sin cuenta: la marca y «Entrar» (`btn sec xs`: 16 px a los lados en celular y 24 en computadora), como la cabecera
    // del horario sin cuenta (vitrina.tsx). `.cab` del dibujo: 16 px arriba y abajo, y 32 entre piezas en computadora.
    return (
      <div className="min-h-dvh bg-background">
        <header className="mx-auto flex w-full max-w-[1280px] items-center gap-3 px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-4 lg:min-h-20 lg:gap-8 lg:px-20">
          <Marca />
          <span className="flex-1" />
          {alumna ? null : (
            <Link href="/entrar" className={cn(aButton({ variant: 'outline', size: 'sm' }), 'px-4 lg:px-6')}>
              Entrar
            </Link>
          )}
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
      {/* Celular: LÜMA y la ✕ que regresa a Tu cuenta, donde va la campana (D-32; `.cab`: 44 px a 16 de arriba y las
          pestañas a 84, como antes con el círculo de «Regresar»). */}
      <CabeceraHija madre={{ href: '/cuenta', nombre: 'Cuenta' }} />
      {/* Computadora: «Cuenta · Términos y privacidad» (`.f2-miga`), a 16 px del texto. La liga, de 44 px de alto como
          `.et .lnk` (sin mayúsculas ni espacio entre letras, carbón y 500), igual que en `CuentaCabeza`. La ✕ al final
          de ese renglón (el título va debajo de las pestañas), en la orilla derecha de los 620 px del texto. */}
      <div className="hidden items-center justify-between gap-4 lg:-mb-2 lg:flex lg:max-w-[620px]">
        <p className={ET}>
          <Link href="/cuenta" className={cn(aTextLink, 'align-middle text-xs font-medium tracking-normal normal-case')}>
            <span>Cuenta</span>
          </Link>{' '}
          · Términos y privacidad
        </p>
        <CerrarHija href="/cuenta" nombre="Cuenta" />
      </div>
      {cuerpo}
    </AppColumns>
  );
}
