'use client';

import { IdCard, RefreshCw } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BotonesHoja, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { SignoPuesto } from '@/components/panel/puestos/icono-puesto';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import { describedBy } from '@/lib/aria-campo';
import { brinco, intentar, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { cn } from '@/lib/utils';
import type { OpcionPuesto } from './cuenta';
import { MarcoPaso } from './hojas-cuenta';
import { BloqueApoyo } from './piezas';

export type PasoSuPuestoProps = {
  persona: string;
  /** La clave del puesto de hoy; null si no tiene. */
  puestoDeHoy: string | null;
  puestos: OpcionPuesto[];
  pc: boolean;
  alCerrar: () => void;
  /**
   * Guarda el puesto elegido. En la app, `CuentaPersona` siempre lo pasa (`cambiarPuesto` de `usePermisos`): se forma detrás
   * de los permisos que se estén guardando, cierra los «Deshacer» de antes y vuelve a leer la cuenta y los puestos, también
   * si falló. No llamar a `cambiarPuestoAction` directo.
   */
  guardar: (puesto: string) => Promise<ActionResult<unknown>>;
};

/** Con cinco puestos o más, la lista va en dos columnas en computadora (`b7-2c`, p7-puesto.js:97). */
const enDosColumnas = (cuantos: number) => cuantos >= 5;

/** Y la hoja de computadora mide 720 (p7-puesto.css:61). */
export function claseDeHojaSuPuesto(cuantos: number): string | undefined {
  return enDosColumnas(cuantos) ? 'lg:w-[min(45rem,calc(100vw-2.5rem))]' : undefined;
}

export function textoDelBoton({ nuevo, tienePuesto, guardando }: { nuevo: string | null; tienePuesto: boolean; guardando: boolean }): string {
  if (guardando) return 'Guardando…';
  if (nuevo) return `Pasarla a ${nuevo}`;
  return tienePuesto ? 'Elige otro puesto' : 'Elige un puesto';
}

/**
 * «Su puesto» (bloque 7, `supuesto7`): todos los puestos con lo que hace cada uno y el de hoy marcado. Cambiarlo deja los
 * permisos de ese puesto y no lleva «Deshacer». Si falla, el error va en lugar del renglón de apoyo (D-54).
 */
export function PasoSuPuesto({ persona, puestoDeHoy, puestos, pc, alCerrar, guardar }: PasoSuPuestoProps): ReactNode {
  const idLista = useId();
  const quieta = useReducedMotion();
  const lista = useRef<HTMLDivElement>(null);
  const [elegido, setElegido] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Si otra persona quitó el elegido, la lista llega sin él: se suelta y vuelve a quedar marcado el de hoy.
  const marcado = puestos.some((p) => p.clave === elegido) ? elegido : puestoDeHoy;
  const nuevo = marcado === puestoDeHoy ? null : (puestos.find((p) => p.clave === marcado) ?? null);
  const hoy = puestos.find((p) => p.clave === puestoDeHoy);

  // Si la lista se desliza, al abrir el de hoy queda a la vista aunque sea de los últimos.
  useLayoutEffect(() => {
    const l = lista.current;
    const suya = l?.querySelector('input:checked')?.closest('label');
    if (l && suya) l.scrollTop += suya.getBoundingClientRect().bottom - l.getBoundingClientRect().bottom + 4;
  }, []);

  async function pasar() {
    if (!nuevo || guardando) return;
    setError(null);
    setGuardando(true);
    const r = await intentar(() => guardar(nuevo.clave));
    setGuardando(false);
    if (!r?.ok) {
      setError(textoDeFallo(r));
      return;
    }
    alCerrar();
    avisarListo(`Listo. ${persona} pasó a ${nuevo.nombre}.`);
  }

  return (
    <MarcoPaso
      pc={pc}
      alCerrar={alCerrar}
      className={claseDeHojaSuPuesto(puestos.length)}
      encabezado={{ icono: hoy ? <SignoPuesto clave={hoy.clave} nombre={hoy.nombre} className="text-2xl" /> : <IdCard />, titulo: `El puesto de ${persona}` }}
      cuerpo={{
        children: (
          // `b5h-rads` (p5-linea.css:458). Si no cabe, solo se desliza la lista: el renglón de apoyo y los botones se quedan a la
          // vista (p7-puesto.css:57-59; también en computadora, con la ventana baja o «Más grande»). Lo que se resta es lo demás
          // de la hoja. Los 8 de abajo, en computadora, son para la sombra de la tarjeta al pasar el ratón.
          <div
            ref={lista}
            role="radiogroup"
            aria-label="Puestos"
            className={cn(
              '-m-1 flex flex-col gap-2.5 overflow-y-auto overscroll-contain p-1 max-lg:max-h-[max(10rem,calc(94dvh-26.5rem))] lg:-mb-2 lg:pb-2',
              enDosColumnas(puestos.length) ? 'lg:grid lg:max-h-[max(10rem,calc(86dvh-19.75rem))] lg:grid-cols-2' : 'lg:max-h-[max(10rem,calc(86dvh-21rem))]',
            )}
          >
            {puestos.map((p) => {
              const on = p.clave === marcado;
              const suId = `${idLista}-${p.clave}`;
              return (
                // `b5h-rad` (p5-linea.css:459-465); al elegirla da un brinquito, al apretarla se hunde y, en computadora, sube al
                // pasar el ratón (p5-v2.css:259, 275-276 y 283).
                <motion.label
                  key={p.clave}
                  {...brinco(quieta, on)}
                  className={cn(
                    'flex shrink-0 items-start gap-3.5 rounded-[1rem] bg-surface p-4 text-left shadow-[inset_0_0_0_1px_var(--line-2)] has-checked:shadow-[inset_0_0_0_2px_var(--ink)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--em)',
                    !guardando &&
                      'cursor-pointer motion-safe:transition-[translate,scale,box-shadow] motion-safe:duration-[160ms] motion-safe:ease-ui motion-safe:active:scale-[.98] lg:motion-safe:not-has-checked:hover:-translate-y-0.5 lg:not-has-checked:hover:shadow-[inset_0_0_0_1px_var(--line-2),0_14px_26px_-18px_rgba(70,48,24,.5)]',
                  )}
                >
                  <input
                    type="radio"
                    name={idLista}
                    value={p.clave}
                    checked={on}
                    // Sin `disabled`: guardando, la lista se sigue deslizando con el teclado.
                    aria-disabled={guardando || undefined}
                    aria-labelledby={`${suId}-nombre`}
                    aria-describedby={describedBy(`${suId}-frase`)}
                    onChange={() => {
                      if (guardando) return;
                      setElegido(p.clave);
                      setError(null);
                    }}
                    className="mt-px size-[1.375rem] shrink-0 cursor-[inherit] appearance-none rounded-full shadow-[inset_0_0_0_1.5px_var(--line-2)] outline-none checked:bg-ink checked:shadow-[inset_0_0_0_1.5px_var(--ink),inset_0_0_0_5px_var(--surface)]"
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <b id={`${suId}-nombre`} className="text-base leading-[1.4] font-medium text-balance wrap-anywhere">
                      {p.clave === puestoDeHoy ? `${p.nombre} · el de hoy` : p.nombre}
                    </b>
                    <em id={`${suId}-frase`} className="text-sm leading-[1.45] text-muted-ink not-italic">
                      {p.frase}
                    </em>
                  </span>
                </motion.label>
              );
            })}
          </div>
        ),
        apoyo: puestoDeHoy
          ? [
              <BloqueApoyo key="permisos">
                <Pie icono={<RefreshCw />}>Sus permisos pasan a ser los de ese puesto. Los que le habías cambiado a mano se pierden.</Pie>
              </BloqueApoyo>,
            ]
          : [],
        error,
        botones: (
          <BotonesHoja
            principal={
              // Enfocable aunque se apague: si el puesto elegido ya no existe, el foco no se pierde.
              <Button onClick={() => void pasar()} loading={guardando} disabled={!nuevo} focusableWhenDisabled>
                {textoDelBoton({ nuevo: nuevo?.nombre ?? null, tienePuesto: puestoDeHoy !== null, guardando })}
              </Button>
            }
            secundario={
              guardando ? undefined : (
                <Button variant="secondary" onClick={alCerrar}>
                  No, dejarla así
                </Button>
              )
            }
          />
        ),
      }}
    />
  );
}
