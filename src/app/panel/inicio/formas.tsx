import { PageHead } from '@/components/kit/page-head';
import { Hueso } from '@/components/panel/forma';
import type { SaludoBase } from '@/lib/equipo/inicio/saludo';
import { cn } from '@/lib/utils';

/** La tarjeta del Inicio (`.d-tj`, libre-d.css:5, 63, 583): 16 por dentro en celular, que va más junto, y 24 en computadora. */
export const TARJETA = 'rounded-card bg-surface p-4 shadow-card lg:p-6';

/** El saludo sin la foto, mientras carga o si no se pudo cargar (`saludoCel` y `titulo`, libre-d.js:303; p4-linea.js:169-179). */
export function SaludoSolo({ yo }: { yo: SaludoBase }) {
  return <PageHead eyebrow={yo.fecha} title={`${yo.momento}, ${yo.nombre}.`} parte />;
}

/** Mientras se lee el día: el saludo y «Cargando tu día…» con la forma de lo que viene (`cargando`, libre-d.js:304). */
export function FormaDelDia({ yo }: { yo: SaludoBase }) {
  return (
    <div className="cargando-tarde @container">
      <div className="flex flex-col gap-3 lg:gap-6">
        <SaludoSolo yo={yo} />
        <div className="flex flex-col gap-3 lg:gap-6 lg:@min-[43rem]:grid lg:@min-[43rem]:grid-cols-[minmax(0,1fr)_23.25rem] lg:@min-[43rem]:items-start">
          <div className="flex min-w-0 flex-col gap-3 lg:gap-6">
            <div className={TARJETA}>
              <p role="status" className="text-[0.8125rem] leading-[1.4] text-muted-ink">
                Cargando tu día…
              </p>
              <Hueso alto={30} ancho="44%" className="mt-2.5" />
              <Hueso alto={16} className="mt-2.5" />
              <Hueso alto={16} ancho="70%" className="mt-2.5" />
            </div>
            <FormaSeccion renglones={3} />
          </div>
          <FormaSeccion renglones={2} titulo="40%" className="max-lg:hidden" />
        </div>
      </div>
    </div>
  );
}

/** La forma de una sección que todavía carga: su título y sus renglones. Callada: «Cargando tu día…» ya lo dijo. */
export function FormaSeccion({ renglones = 2, titulo = '30%', className }: { renglones?: number; titulo?: string; className?: string }) {
  return (
    <div aria-hidden className={cn(TARJETA, 'cargando-tarde', className)}>
      <Hueso alto={20} ancho={titulo} className="mt-2.5" />
      {Array.from({ length: renglones }, (_, i) => (
        <Hueso key={i} alto={44} className="mt-2.5" />
      ))}
    </div>
  );
}
