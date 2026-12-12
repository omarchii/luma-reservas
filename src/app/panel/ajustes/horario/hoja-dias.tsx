'use client';

import { Calendar, Minus, Plus } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { CURVA_UI } from '@/lib/curva';
import type { HorarioEquipo } from '@/lib/equipo/horario';
import { intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { guardarAbreDiasAction } from '../actions';
import { ABRE_DIAS_MAX, ABRE_DIAS_MIN, apoyoDeDias, botonDeDias, diasTexto, textoListoDias } from './logica';

type AbreDias = HorarioEquipo['abreDias'];

/** «¿Cuántos días ven las alumnas?» (`numHoja` y `NDIAS`, p3-linea.js:59-66 y 132; .b3-num, p3-linea.css:67-72). De 1 a 60. */
export function HojaDias({ abreDias: deLaPagina, hoy, open, onOpenChange, alChocar }: { abreDias: AbreDias; hoy: string; open: boolean; onOpenChange: (open: boolean) => void; alChocar: (actual: AbreDias) => void }) {
  // Mientras guarda y al cerrarse, lo de antes (como en la hoja del turno).
  const [congelado, setCongelado] = useState<AbreDias | null>(null);
  const abreDias = congelado ?? deLaPagina;
  const quieta = useReducedMotion();
  const [n, setN] = useState(abreDias.valor);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const boton = botonDeDias(abreDias, n);
  const paso = (d: -1 | 1) => {
    setN((x) => Math.min(ABRE_DIAS_MAX, Math.max(ABRE_DIAS_MIN, x + d)));
    setError(null);
  };
  const circulo =
    'grid size-11 shrink-0 place-items-center rounded-full bg-surface shadow-[inset_0_0_0_1px_var(--line-2)] outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:opacity-35 motion-safe:transition-[scale] motion-safe:active:scale-95';

  async function guardar() {
    setGuardando(true);
    setCongelado(abreDias);
    setError(null);
    const r = await intentar(() => guardarAbreDiasAction({ abreDias: n, marca: abreDias.marca }));
    setGuardando(false);
    const nuevo = loNuevo<AbreDias>(r);
    if (nuevo) {
      alChocar(nuevo);
      setN(nuevo.valor);
    }
    if (!r || !r.ok) {
      setCongelado(null);
      setError(textoDeFallo(r));
      return;
    }
    onOpenChange(false);
    avisarListo(textoListoDias(r.data.abreDias.valor));
  }

  return (
    <HojaD33
      open={open}
      // Mientras guarda no se cierra (como la hoja del turno).
      onOpenChange={(o) => (o || !guardando) && onOpenChange(o)}
      icono={<Calendar />}
      titulo="¿Cuántos días ven las alumnas?"
      apoyo={apoyoDeDias(abreDias, n, hoy).map((t) => (
        <Pie key={t} icono={<Calendar />}>
          {t}
        </Pie>
      ))}
      error={error}
      botones={
        <BotonesHoja
          principal={
            <Button onClick={guardar} disabled={boton.apagado} loading={guardando}>
              {guardando ? 'Guardando…' : boton.texto}
            </Button>
          }
          secundario={
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={guardando}>
              No, dejarlo así
            </Button>
          }
        />
      }
    >
      <div className="flex items-center justify-center gap-[1.125rem]">
        <button type="button" aria-label="Menos" disabled={n <= ABRE_DIAS_MIN} onClick={() => paso(-1)} className={circulo}>
          <Minus aria-hidden className="size-[1.375rem]" strokeWidth={1.8} />
        </button>
        {/* 170 de ancho; con la letra grande se aprieta para que los botones no se salgan. */}
        <p aria-live="polite" className="flex min-w-0 flex-[0_1_10.625rem] flex-col items-center gap-0.5 text-center">
          <motion.b
            key={n}
            initial={quieta ? false : { scale: 0.94, opacity: 0.6 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.2, ease: CURVA_UI }}
            className="font-heading text-[1.875rem] leading-[1.15] font-normal whitespace-nowrap"
          >
            {diasTexto(n)}
          </motion.b>
          {/* En celular sale (un renglón de apoyo como máximo, D-64 y D-66: el botón ya dice a cuántos días cambia; `dias.pro`,
              def/ajustes.cjs del bloque 10). Desde 600 se queda, como en el dibujo de 768 y de computadora. */}
          <span className="text-sm whitespace-nowrap text-muted-ink max-ventana:hidden">{n === abreDias.valor ? 'Como está hoy' : `Hoy: ${diasTexto(abreDias.valor)}`}</span>
        </p>
        <button type="button" aria-label="Más" disabled={n >= ABRE_DIAS_MAX} onClick={() => paso(1)} className={circulo}>
          <Plus aria-hidden className="size-[1.375rem]" strokeWidth={1.8} />
        </button>
      </div>
    </HojaD33>
  );
}
