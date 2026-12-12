'use client';

import { IdCard, RefreshCw } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useId, useState, type ReactNode } from 'react';
import { BotonesHoja, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { SignoPuesto } from '@/components/panel/puestos/icono-puesto';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import { describedBy } from '@/lib/aria-campo';
import { brinco } from '@/lib/panel/ajustes-comun';
import { cn } from '@/lib/utils';
import { useVentana } from '@/lib/use-ventana';
import type { OpcionPuesto } from './cuenta';
import { MarcoPaso, useGuardado } from './hojas-cuenta';
import { BloqueApoyo } from './piezas';

export type PasoSuPuestoProps = {
  persona: string;
  /** La clave del puesto de hoy; null si no tiene. */
  puestoDeHoy: string | null;
  puestos: OpcionPuesto[];
  pc: boolean;
  alCerrar: () => void;
  /** Avisa que empezó o terminó de guardar: mientras, la hoja no se cierra. */
  alGuardar: (si: boolean) => void;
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

/**
 * En tableta (600 a 1023) el paso va en la hoja de la persona (`CuentaPersona`): 500, o 560 con más de cuatro puestos, siempre
 * en una columna y con sus frases (ELECCIONES-P10; `def\permisos.cjs:50`).
 */
export function claseDeVentanaSuPuesto(cuantos: number): string | undefined {
  return cuantos > 4 ? 'ventana:w-[min(35rem,calc(100vw-2.5rem))]' : undefined;
}

export function textoDelBoton({ nuevo, tienePuesto, guardando }: { nuevo: string | null; tienePuesto: boolean; guardando: boolean }): string {
  if (guardando) return 'Guardando…';
  if (nuevo) return `Pasarla a ${nuevo}`;
  return tienePuesto ? 'Elige otro puesto' : 'Elige un puesto';
}

/**
 * La lista al pintarse. El de hoy queda entero a la vista, arriba de lo que se desvanece, aunque sea de los últimos: se
 * acomoda cada vez que algo cambia de tamaño (la letra, la hoja) hasta que la persona la toca. Y `--falta` dice cuánto queda por ver abajo
 * (hasta 48): de eso es el desvanecido, que se va solo al llegar al final. Va en el `ref` y no en un efecto: en computadora
 * la hoja monta lo de adentro después.
 */
function alPintarLista(l: HTMLDivElement | null) {
  if (!l) return;
  const medir = () => l.style.setProperty('--falta', `${Math.max(0, Math.min(48, l.scrollHeight - l.clientHeight - l.scrollTop))}px`);
  let tocada = false;
  const alTocar = () => {
    tocada = true;
  };
  const TOQUES = ['pointerdown', 'wheel', 'keydown'] as const;
  const ro = new ResizeObserver(() => {
    const suya = tocada ? null : l.querySelector('input:checked')?.closest('label');
    if (suya) {
      // Con `offsetTop`, que no cambia a medio brinquito. Sin pasarse de su orilla de arriba (los 4 son el aire de la lista).
      const arriba = suya.offsetTop - l.offsetTop;
      l.scrollTop = Math.min(arriba + suya.offsetHeight + 48 - l.clientHeight, arriba - 4);
    }
    medir();
  });
  // También cada tarjeta: si la lista está en su tope, que cambie lo de adentro no cambia su tamaño.
  for (const e of [l, ...l.children]) ro.observe(e);
  l.addEventListener('scroll', medir, { passive: true });
  for (const t of TOQUES) l.addEventListener(t, alTocar, { passive: true });
  return () => {
    ro.disconnect();
    l.removeEventListener('scroll', medir);
    for (const t of TOQUES) l.removeEventListener(t, alTocar);
  };
}

/**
 * «Su puesto» (bloque 7, `supuesto7`): todos los puestos con lo que hace cada uno y el de hoy marcado. Cambiarlo deja los
 * permisos de ese puesto y no lleva «Deshacer». Si falla, el error va en lugar del renglón de apoyo (D-54).
 * En celular (hasta 599; bloque 10, ELECCIONES-P10 y def\permisos.cjs:49): los puestos sin su frase y el aviso en un renglón
 * suelto, sin tarjeta. Sin ✕: trae «No, dejarla así» (D-67).
 */
export function PasoSuPuesto({ persona, puestoDeHoy, puestos, pc, alCerrar, alGuardar, guardar }: PasoSuPuestoProps): ReactNode {
  const idLista = useId();
  const quieta = useReducedMotion();
  const [elegido, setElegido] = useState<string | null>(null);
  const { guardando, fallo, limpiar, correr } = useGuardado(persona, alGuardar);
  // Se abre al tocar «Su puesto», ya hidratado: el ancho se sabe desde el primer dibujo. En computadora (`pc`) siempre es ventana.
  const ventana = useVentana();
  const largo = pc || ventana === true;
  // Si otra persona quitó el elegido, la lista llega sin él: se suelta y vuelve a quedar marcado el de hoy.
  const marcado = puestos.some((p) => p.clave === elegido) ? elegido : puestoDeHoy;
  const nuevo = marcado === puestoDeHoy ? null : (puestos.find((p) => p.clave === marcado) ?? null);
  const hoy = puestos.find((p) => p.clave === puestoDeHoy);

  async function pasar() {
    if (!nuevo || guardando) return;
    if (!(await correr(() => guardar(nuevo.clave)))) return;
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
          // vista (p7-puesto.css:57-59; `U.rueda`, def\permisos.cjs:51; también en computadora, con la ventana baja o «Más
          // grande»). Lo que se resta es lo demás de la hoja: en celular, del tope de 85 % (D-64), la manija, el encabezado de un
          // renglón, el aviso de un renglón, los dos botones uno sobre otro y los rellenos (unos 20.7rem; si el título parte en
          // dos, rueda también la hoja y los botones se quedan fijos, `CuerpoHojaD33`); en ventana (desde 600), del 86 %. Abajo
          // se desvanece mientras quede lista por ver: cortada justo entre dos tarjetas parecía completa. Los 8 de abajo, en
          // computadora, son para la sombra de la tarjeta al pasar el ratón.
          <div
            ref={alPintarLista}
            role="radiogroup"
            aria-label="Puestos"
            className={cn(
              '-m-1 flex flex-col gap-2.5 scroll-pb-12 overflow-y-auto overscroll-contain mask-[linear-gradient(to_bottom,black_calc(100%-var(--falta,0px)),transparent_calc(100%-var(--falta,0px)*.25))] p-1 max-ventana:max-h-[max(10rem,calc(85dvh-21rem))] ventana:max-h-[max(10rem,calc(86dvh-21rem))] lg:-mb-2 lg:pb-2',
              enDosColumnas(puestos.length) && 'lg:grid lg:max-h-[max(10rem,calc(86dvh-19.75rem))] lg:grid-cols-2',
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
                      limpiar();
                    }}
                    className="mt-px size-[1.375rem] shrink-0 cursor-[inherit] appearance-none rounded-full shadow-[inset_0_0_0_1.5px_var(--line-2)] outline-none checked:bg-ink checked:shadow-[inset_0_0_0_1.5px_var(--ink),inset_0_0_0_5px_var(--surface)]"
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <b id={`${suId}-nombre`} className="text-base leading-[1.4] font-medium text-balance wrap-anywhere">
                      {p.clave === puestoDeHoy ? `${p.nombre} · el de hoy` : p.nombre}
                    </b>
                    <em id={`${suId}-frase`} className="text-sm leading-[1.45] text-muted-ink not-italic max-ventana:hidden">
                      {p.frase}
                    </em>
                  </span>
                </motion.label>
              );
            })}
          </div>
        ),
        apoyo: !puestoDeHoy
          ? []
          : largo
            ? [
                <BloqueApoyo key="permisos">
                  <Pie icono={<RefreshCw />}>Sus permisos pasan a ser los de ese puesto. Los que le habías cambiado a mano se pierden.</Pie>
                </BloqueApoyo>,
              ]
            : [
                <Pie key="permisos" icono={<RefreshCw />}>
                  Lo que le cambiaste a mano se pierde.
                </Pie>,
              ],
        error: fallo?.mensaje,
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
