import { Calendar } from 'lucide-react';
import { DOW, fijaN } from '@/lib/alumna/fechas';
import { weekdayOf } from '@/lib/booking/time';
import { fraseSemana, tituloSemana } from '@/lib/equipo/inicio/textos';
import { cn } from '@/lib/utils';
import { Marco } from './marco';
import type { Vista } from './vistas';

/**
 * La semana de la coach (spec 5.9; `semanaCoach`, libre-d.js:253-263; `.d-sem`, libre-d.css:471-479): de lunes a domingo, una
 * píldora por día con sus clases, HOY en carbón, y abajo lo mismo en palabras, que en tableta va al centro (p9-inicio.css:124).
 * Hasta 56 de ancho y repartidas; en tableta llenan el ancho y quedan ovaladas, como el dibujo (`.d-sem`, libre-d.css:471). Sin clases (o si su cuenta no tiene ficha de coach), un solo
 * renglón con el calendario, sin píldoras (`sem8` y `.p9-lin`, p9-inicio.js:203-206; p9-inicio.css:47-51, 121).
 */
export const VistaSemana: Vista<'semana'> = ({ datos }) => {
  if (!datos) return null;
  const frase = fraseSemana(datos);
  if (!frase)
    return (
      // En celular, su tarjeta con 14 arriba y abajo y 18 a los lados (`.d-tj.p9-lt`); en computadora, a 14 del título.
      <Marco id="semana" titulo="Tu semana" enTarjeta className="max-lg:px-4.5 max-lg:py-3.5 lg:-mt-0.5">
        <div data-vacio="" className="flex items-center gap-3 min-[600px]:max-lg:justify-center">
          {/* El ícono en gris, como la frase (carbón al 75 %). */}
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-muted-ink shadow-[inset_0_0_0_1px_var(--line)] [&_svg]:size-5 [&_svg]:stroke-[1.8]">
            <Calendar />
          </span>
          <p className="text-[0.9375rem] leading-[1.35] text-pretty text-muted-ink">No tienes clases esta semana.</p>
        </div>
      </Marco>
    );
  return (
    <Marco id="semana" titulo={tituloSemana(datos)} enTarjeta className="@container">
      <div role="img" aria-label="Tus clases de la semana" className="grid grid-cols-[repeat(7,minmax(0,3.5rem))] justify-between gap-1 min-[600px]:max-lg:grid-cols-[repeat(7,minmax(0,1fr))]">
        {datos.map((d, i) => {
          const n = d.manana + d.tarde;
          return (
            <span
              key={d.dia}
              data-dia={d.dia}
              data-hoy={d.hoy || undefined}
              style={{ '--i': i } as React.CSSProperties}
              className={cn(
                'rise flex h-17 min-w-0 flex-col items-center justify-center gap-1 rounded-full',
                d.hoy ? 'bg-ink text-background' : 'bg-background shadow-[inset_0_0_0_1px_var(--line)]',
              )}
            >
              {/* 12 como el dibujo; con la letra «Más grande» en un celular angosto cede, para caber en su píldora. */}
              <span className={cn('text-[min(0.75rem,4.6cqi)] leading-[1.4] font-semibold', !d.hoy && 'text-muted-ink')}>{d.hoy ? 'HOY' : DOW[weekdayOf(d.dia)]}</span>
              <b className={cn('font-heading text-[1.25rem] leading-none font-normal', !n && !d.hoy && 'text-muted-ink')}>{n || '–'}</b>
            </span>
          );
        })}
      </div>
      <p className="mt-3 text-[0.9375rem] leading-[1.45] text-pretty text-muted-ink min-[600px]:max-lg:text-center">{fijaN(frase)}</p>
    </Marco>
  );
};
