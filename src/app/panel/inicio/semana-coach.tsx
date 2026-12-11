import { DOW, fijaN } from '@/lib/alumna/fechas';
import { weekdayOf } from '@/lib/booking/time';
import { fraseSemana, tituloSemana } from '@/lib/equipo/inicio/textos';
import { cn } from '@/lib/utils';
import { Marco } from './marco';
import type { Vista } from './vistas';

/**
 * La semana de la coach (spec 5.9; `semanaCoach`, libre-d.js:253-263; `.d-sem`, libre-d.css:471-479): de lunes a domingo, una
 * píldora por día con sus clases, HOY en carbón, y abajo lo mismo en palabras. Sin clases (o si su cuenta no tiene ficha de
 * coach), los siete días en «–» y una sola frase que lo dice. Con más lugar (768), las píldoras llegan a 56 y se reparten.
 */
export const VistaSemana: Vista<'semana'> = ({ datos }) => {
  if (!datos) return null;
  const frase = fraseSemana(datos);
  return (
    <Marco id="semana" titulo={frase ? tituloSemana(datos) : 'Tu semana'} enTarjeta className="@container">
      <div role="img" aria-label="Tus clases de la semana" className="grid grid-cols-[repeat(7,minmax(0,3.5rem))] justify-between gap-1">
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
      <p className="mt-3 text-[0.9375rem] leading-[1.45] text-pretty text-muted-ink">{fijaN(frase ?? 'No tienes clases esta semana.')}</p>
    </Marco>
  );
};
