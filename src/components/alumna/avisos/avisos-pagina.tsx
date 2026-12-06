'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAvisos } from '@/components/alumna/avisos/avisos-contexto';
import { Bandeja } from '@/components/alumna/avisos/bandeja';
import { CampanaPc, useDesdeCampana } from '@/components/alumna/avisos/campana';
import { aButton } from '@/components/alumna/button';
import { CabeceraCel } from '@/components/alumna/cabecera-cel';
import { ET } from '@/components/alumna/et';
import { AppColumns } from '@/components/alumna/shell';
import { aTextLink } from '@/components/alumna/text-link';
import { useDesktop } from '@/components/alumna/use-desktop';
import type { BandejaVista } from '@/lib/avisos/bandeja';
import { cuantosNuevos } from '@/lib/avisos/bandeja-vista';
import { cn } from '@/lib/utils';

/**
 * `/avisos` y `/cuenta/avisos` (spec 2A, sección 5, aprobado el 2026-12-05). En computadora las dos son la misma
 * página: la bandeja al centro y «Qué te avisamos» (`elegir`) a la derecha. En celular, `/avisos` es solo la bandeja y
 * `/cuenta/avisos` solo elegir (`cabeceraElegir` y `elegir`). La bandeja marca todo visto cuando se ve: siempre en
 * `/avisos`; en `/cuenta/avisos`, solo en computadora (en celular no se pinta).
 * Lo que pinta: `PINTA.avcel2f` (celular) y `PINTA.avpc` con `f: 'una'` (computadora) de mas-2f.js.
 */
export function AvisosPagina({ vista, elegir, cabeceraElegir }: { vista: 'bandeja' | 'elegir'; elegir?: React.ReactNode; cabeceraElegir?: React.ReactNode }) {
  const desktop = useDesktop();
  const { unread } = useAvisos();
  // «N nuevos» sale desde el principio con el número de la campana; luego, el de la respuesta (0 si no se pudo cargar).
  const [nuevos, setNuevos] = useState(unread);
  // Lo que enseña la bandeja: la campana del título (computadora) conserva su punto mientras diga «N nuevos».
  const [lista, setLista] = useState<BandejaVista | null>(null);
  // Llegó un aviso estando aquí (el número se vuelve a pedir al volver a la app): la bandeja se pide otra vez, así la
  // página, la campana y su panel dicen lo mismo. Mientras llega, la campana dice lo del servidor.
  const [vuelta, setVuelta] = useState(0);
  if (unread > 0 && lista) {
    setLista(null);
    setVuelta((v) => v + 1);
  }
  const conBandeja = vista === 'bandeja' || desktop === true;
  // Crece desde la ✕ solo si se llegó tocando la campana; al volver con «atrás», al recargar o desde un aviso, entra quieta.
  const crece = useDesdeCampana() && vista === 'bandeja';

  const bandeja = (
    <div className={cn('flex-col gap-[22px]', vista === 'elegir' ? 'hidden lg:flex' : 'flex')}>
      {vista === 'bandeja' ? <CabeceraCel cerrar /> : null}
      {/* `.avc-p`: 22 px entre partes en celular; en computadora, los 24 de la columna. En celular, si se llegó desde la campana, crece desde la ✕. */}
      <div className={cn('flex flex-col gap-[22px] lg:gap-6', crece && 'a-avisos-crece')}>
        {/* Computadora: `.pc-tit` (el título con la campana al final del renglón). Celular: `.tit` con 6 px. */}
        <header className="flex flex-col gap-1.5 lg:flex-row lg:items-end lg:justify-between lg:gap-4">
          <div className="flex flex-col gap-1.5 lg:gap-2">
            {/* «Cuenta» es `.lnk`: 44 px de alto, sin mayúsculas, en carbón; el texto en su `span` (ahí pinta `.a-lnk` la línea). */}
            <p className={cn(ET, 'hidden whitespace-pre lg:flex lg:items-center')}>
              <Link href="/cuenta" className={cn(aTextLink, 'tracking-normal normal-case')}>
                <span>Cuenta</span>
              </Link>
              {' · Avisos'}
            </p>
            {nuevos ? <p className={cn(ET, 'lg:hidden')}>{cuantosNuevos(nuevos)}</p> : null}
            <h1 className="font-heading text-[30px] leading-[1.1] tracking-[-0.025em] lg:text-[40px]">Tus avisos</h1>
          </div>
          <CampanaPc pagina={lista} />
        </header>
        {/* `.f2-nn`: 12 px más pegado al título y 8 a la bandeja. */}
        {nuevos ? <p className="-mt-3 -mb-2 hidden text-sm leading-[1.45] text-(--a-txt2) lg:block">{cuantosNuevos(nuevos)}</p> : null}
        {conBandeja ? <Bandeja key={vuelta} marcar onNuevos={setNuevos} onLista={setLista} /> : null}
        {/* `btn sec w`: de contorno, a lo ancho, con la campana de 16. */}
        <Link href="/cuenta/avisos" className={cn(aButton({ variant: 'outline', block: true }), '[&_svg]:size-4 lg:hidden')}>
          <Bell aria-hidden strokeWidth={1.6} />
          Elegir qué me avisan
        </Link>
      </div>
    </div>
  );

  const derecha = (
    // `.pc-rail`: 24 px entre partes en computadora (los 10 de dentro de cada grupo son de Elegir, tarea 19). En celular,
    // con `vista='bandeja'`, `railDesktopOnly` ya la esconde.
    <div className="flex flex-col gap-[22px] lg:gap-6">
      {vista === 'elegir' ? <div className="lg:hidden">{cabeceraElegir}</div> : null}
      <p className={cn(ET, 'hidden lg:block')}>Qué te avisamos</p>
      {elegir}
    </div>
  );

  return (
    <AppColumns rail={derecha} railLabel="Qué te avisamos" railDesktopOnly={vista === 'bandeja'} soloRailEnCelular={vista === 'elegir'}>
      {bandeja}
    </AppColumns>
  );
}
