'use client';

import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Ficha } from '@/lib/equipo/ficha';
import { cn } from '@/lib/utils';
import { useHojasDeAlumnas } from './contexto';

/*
 * La nota del equipo (spec 7; `secNota`, p2-linea.js:171-175), siempre debajo de las tres secciones. La ven quienes ven
 * la ficha; la cambia quien tiene `alumnas.nota` (`Ficha.puede.nota`). Su renglón chico dice que la ve su coach y la alumna
 * no. En la columna de computadora (la ficha junto a la lista), apretada y sin ese renglón (p2-linea.css:292-295): como
 * en la vista de la 7, cada clase va con las dos variantes del corte de la columna, `@min-[56rem]:` y `lg:@min-[43rem]:`
 * (miden el `div` `@container` de `AlumnasVista`; la segunda, a 1024 con el menú abierto, la lista angosta y la ficha al
 * lado). Sin columna, con las medidas de siempre.
 */
export function FichaNota({ ficha }: { ficha: Ficha }) {
  const { abrir } = useHojasDeAlumnas();
  return <CuerpoNota ficha={ficha} alCambiar={() => abrir({ tipo: 'nota' })} />;
}

export function CuerpoNota({ ficha, alCambiar }: { ficha: Pick<Ficha, 'nota' | 'puede'>; alCambiar: () => void }) {
  const texto = ficha.nota?.texto ?? null;
  const puede = ficha.puede.nota;
  // Sin nota y sin poder escribirla, la tarjeta no sale: «Sin nota todavía.» no le sirve (apartados C, punto 6, 2026-12-12).
  if (!texto && !puede) return null;
  return (
    <section
      aria-labelledby="nota-del-equipo"
      data-seccion="nota"
      className="relative flex flex-col gap-2 rounded-card bg-surface px-5 pt-4 pb-2.5 shadow-card lg:px-6 @min-[56rem]:gap-1 lg:@min-[43rem]:gap-1 @min-[56rem]:py-3.5 lg:@min-[43rem]:py-3.5"
    >
      {/* d-et (libre-d.css:4): 12/600, .2em, mayúsculas, letra secundaria; en Outfit, no en Young Serif. `h3`: va dentro de
          la ficha, cuyo nombre es el `h2` (tarea 7). */}
      <h3 id="nota-del-equipo" className="font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">
        Nota del equipo
      </h3>
      {texto ? (
        <p
          className={cn(
            'text-base leading-[1.4] text-pretty whitespace-pre-line [overflow-wrap:anywhere] @min-[56rem]:text-[0.9375rem] lg:@min-[43rem]:text-[0.9375rem] @min-[56rem]:leading-[1.35] lg:@min-[43rem]:leading-[1.35]',
            puede && '@min-[56rem]:line-clamp-2 lg:@min-[43rem]:line-clamp-2',
          )}
        >
          {texto}
        </p>
      ) : (
        <p className="text-base leading-[1.4] text-muted-ink @min-[56rem]:text-[0.9375rem] lg:@min-[43rem]:text-[0.9375rem] @min-[56rem]:leading-[1.35] lg:@min-[43rem]:leading-[1.35]">Sin nota todavía.</p>
      )}
      {/* `.b2-no small` (p2-linea.css:167): 13/1.4 secundario. En la columna de computadora no va (p2-linea.css:293). Nunca
          menciona a Gerencia (el usuario, 2026-12-12). */}
      <small className="text-[0.8125rem] leading-[1.4] text-muted-ink @min-[56rem]:hidden lg:@min-[43rem]:hidden">Su coach la ve en su clase. La alumna no la ve.</small>
      {puede ? (
        // c-tx (libre-c.css:23); en la columna, arriba a la derecha, de 32 (p2-linea.css:295).
        <Button variant="link" aria-haspopup="dialog" onClick={alCambiar} className="self-start @min-[56rem]:absolute lg:@min-[43rem]:absolute @min-[56rem]:top-[0.3125rem] lg:@min-[43rem]:top-[0.3125rem] @min-[56rem]:right-3 lg:@min-[43rem]:right-3 @min-[56rem]:min-h-8 lg:@min-[43rem]:min-h-8">
          <Pencil className="size-[1.125rem]" strokeWidth={1.8} aria-hidden />
          {texto ? 'Cambiar la nota' : 'Escribir una nota'}
        </Button>
      ) : null}
    </section>
  );
}
