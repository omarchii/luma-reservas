'use client';

import { Star } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import type { ReglaAjuste } from '@/lib/equipo/politicas';
import { brinco, intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { FELICITA, SON_CLASES_TOMADAS, alternarMeta, botonMetas, opcionesMetas, textoListo, type ReglaMetas } from '@/lib/panel/ajustes/politicas';
import { cn } from '@/lib/utils';
import { cambiarReglaAction } from '../actions';

/**
 * «¿Qué metas se festejan?» (p3-linea.js:240-242): bajo el título «Son clases tomadas.», las píldoras de las clases que se
 * festejan, hasta 320 de ancho (p3-linea.css:194; píldoras de p1-linea.css:47-48, la elegida en arena por D-49) y el
 * renglón de apoyo del dibujo.
 */
export function HojaMetas({ regla, open, onOpenChange }: { regla: ReglaMetas; open: boolean; onOpenChange: (o: boolean) => void }) {
  const quieta = useReducedMotion();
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
      avisarListo(textoListo(r.data));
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
      onOpenChange={onOpenChange}
      icono={<Star />}
      titulo="¿Qué metas se festejan?"
      bajoTitulo={SON_CLASES_TOMADAS}
      apoyo={[<Pie key="felicita" icono={<Star />}>{FELICITA}</Pie>]}
      error={error}
      botones={
        <BotonesHoja
          principal={
            <Button disabled={!boton.puede} loading={guardando} onClick={guardar}>
              {boton.texto}
            </Button>
          }
          secundario={
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              No, dejarlo así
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
                'min-h-11 rounded-full px-3.5 text-[0.9375rem] font-medium whitespace-nowrap text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-colors motion-safe:duration-250 motion-safe:ease-ui',
                on ? 'bg-arena' : 'bg-surface shadow-card lg:hover:bg-arena',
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
