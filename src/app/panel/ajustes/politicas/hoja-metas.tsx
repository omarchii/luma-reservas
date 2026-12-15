'use client';

import { Star } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import type { ReglaAjuste } from '@/lib/equipo/politicas';
import { brinco, intentar, loNuevo, refrescaSiChoca, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { FELICITA, FELICITA_CEL, SON_CLASES_TOMADAS, alternarMeta, botonMetas, opcionesMetas, textoListo, type ReglaMetas } from '@/lib/panel/ajustes/politicas';
import { useDesktop } from '@/lib/use-desktop';
import { cn } from '@/lib/utils';
import { cambiarReglaAction } from '../actions';

/**
 * «¿Qué metas se festejan?» (p3-linea.js:240-242; grupo F, `e3-metas`): en computadora, bajo el título «Son clases
 * tomadas.» (en celular sale y el renglón de apoyo dice las dos cosas), las píldoras de las clases que se festejan, hasta 320 de ancho (p3-linea.css:194; píldoras de p1-linea.css:47-49: la elegida en carbón con letra marfil,
 * decisión del usuario del 2026-12-11) y el renglón de apoyo del dibujo. En computadora, al pasar el ratón, las no elegidas
 * se pintan en arena (p1-linea.css:51), sin transición de color.
 */
export function HojaMetas({ regla, open, onOpenChange }: { regla: ReglaMetas; open: boolean; onOpenChange: (o: boolean) => void }) {
  const quieta = useReducedMotion();
  // En celular, un solo renglón que dice las dos cosas (`e3-metas`); en computadora, como el bloque 3 (`null`: como celular).
  const escritorio = useDesktop();
  const router = useRouter();
  const [base, setBase] = useState(regla);
  const [elegidas, setElegidas] = useState<number[]>(regla.valor);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const boton = botonMetas(base.valor, elegidas);

  async function guardar() {
    setGuardando(true);
    setError(null);
    const r = await intentar(() => cambiarReglaAction({ clave: base.clave, valor: elegidas, marca: base.marca }));
    setGuardando(false);
    if (r?.ok) {
      const { antes, regla } = r.data;
      // «Deshacer» (`t3`, p3-linea.js:248): las de antes con la marca nueva, por la misma acción; si choca, la lista con lo de ahora.
      avisarListo(
        textoListo(r.data),
        refrescaSiChoca(
          () => router.refresh(),
          () => cambiarReglaAction({ clave: regla.clave, valor: antes, marca: regla.marca }),
        ),
      );
      return onOpenChange(false);
    }
    const nuevo = loNuevo<ReglaAjuste>(r);
    if (nuevo?.tipo === 'metas') {
      setBase(nuevo);
      setElegidas(nuevo.valor);
    }
    setError(textoDeFallo(r));
  }

  return (
    <HojaD33
      open={open}
      // Mientras guarda no se cierra; cerrarla es como era «No, dejarlo así».
      onOpenChange={(o) => (o || !guardando) && onOpenChange(o)}
      // Con ✕ y sin «No, dejarlo así»: la hoja solo sale, no se pierde nada guardado (D-69; crítica 1, 2026-12-15). Mientras
      // guarda, sin ✕.
      sinSalida={!guardando}
      icono={<Star />}
      titulo="¿Qué metas se festejan?"
      bajoTitulo={SON_CLASES_TOMADAS}
      bajoTituloSoloPc
      apoyo={[<Pie key="felicita" icono={<Star />}>{escritorio ? FELICITA : FELICITA_CEL}</Pie>]}
      error={error}
      botones={
        <BotonesHoja
          principal={
            <Button disabled={!boton.puede} loading={guardando} onClick={guardar}>
              {boton.texto}
            </Button>
          }
        />
      }
    >
      <div role="group" aria-label="Metas" className="flex max-w-80 flex-wrap justify-center gap-1.5 self-center">
        {opcionesMetas(base.valor).map((m) => {
          const on = elegidas.includes(m);
          return (
            <motion.button
              key={m}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setElegidas((e) => alternarMeta(e, m));
                setError(null);
              }}
              {...brinco(quieta, on)}
              className={cn(
                'min-h-11 rounded-full px-3.5 text-[0.9375rem] font-medium whitespace-nowrap outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                on ? 'bg-primary text-primary-foreground' : 'bg-surface text-ink shadow-card lg:hover:bg-arena',
              )}
            >
              {m.toLocaleString('es-MX')}
            </motion.button>
          );
        })}
      </div>
    </HojaD33>
  );
}
