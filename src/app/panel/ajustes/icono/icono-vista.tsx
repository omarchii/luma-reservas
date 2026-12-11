'use client';

/* Los PNG de `public/reservas` tal como los recibe el celular, sin pasar por next/image (`motion.img`). */

import { TriangleAlert, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { Entra } from '@/components/kit/entra';
import { dismissUndo } from '@/components/kit/undo-toast';
import { Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import type { IconoApp } from '@/lib/ajustes/icono';
import { CURVA_UI } from '@/lib/curva';
import type { LecturaIcono } from '@/lib/equipo/icono';
import { NO_SE_GUARDO, brinco, intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { LISTO_ICONO, NOTA_IPHONE, botonIcono, textoOpcion } from '@/lib/panel/ajustes/icono';
import { cn } from '@/lib/utils';
import { guardarIconoAction } from '../actions';

/** Las apps de junto en el celular de muestra (p3-linea.js:301); `null` es LÜMA. */
const APPS = ['Fotos', 'Mapas', null, 'Música'] as const;

/** Las de fondo marfil llevan la línea fina, como en el dibujo (b3-ic-a, -b y -e, p3-linea.css:228-232). */
const CON_LINEA: ReadonlySet<IconoApp> = new Set(['marfil-carbon', 'marfil', 'ele']);
const claseIcono = (i: IconoApp) => cn('size-14 rounded-[0.875rem]', CON_LINEA.has(i) && 'shadow-line-ring');

/**
 * El celular de muestra y las opciones de `ICONOS_APP` (p13 y p14). Las vistas son los PNG de verdad (`opciones[].vista`, los
 * mismos del manifiesto), no la Ü pintada del dibujo. En computadora van lado a lado (b3-dos, p3-linea.css:138), si caben.
 * El «Listo» lleva «Deshacer», como el dibujo (lo decidió el usuario el 2026-12-11).
 */
export function IconoVista({ lectura }: { lectura: LecturaIcono }) {
  const router = useRouter();
  const quieta = useReducedMotion();
  const titulo = useId();
  const [base, setBase] = useState(lectura);
  const [elegido, setElegido] = useState<IconoApp>(lectura.icono);
  const [recien, setRecien] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const aviso = useRef<string | null>(null);
  const vista = (i: IconoApp) => base.opciones.find((o) => o.icono === i)?.vista ?? '';
  const boton = botonIcono(elegido, base.icono, recien);

  /** Pinta lo que hay ahora (lo guardado, lo deshecho o lo que otra persona dejó) con ese elegido y sin «recién». */
  function pintar(l: LecturaIcono) {
    setBase(l);
    setElegido(l.icono);
    setRecien(false);
    setError(null);
  }

  /**
   * «Deshacer» del «Listo» (t3, p3-linea.js:37 y 298): regresa al de antes con la marca de lo recién guardado, así que
   * pasa por el mismo choque «mientras lo veías». Con choque, lo nuevo a la vista y el aviso dice qué pasó (`showUndo`).
   */
  async function deshacer(antes: IconoApp, marca: string): Promise<ActionResult<LecturaIcono>> {
    const d = await intentar(() => guardarIconoAction({ icono: antes, marca }));
    if (d?.ok) {
      pintar(d.data);
      return d;
    }
    const nuevo = loNuevo<LecturaIcono>(d);
    if (nuevo) {
      pintar(nuevo);
      router.refresh();
    }
    return d ?? { ok: false, message: NO_SE_GUARDO };
  }

  async function usar() {
    const antes = base.icono;
    setGuardando(true);
    setError(null);
    const r = await intentar(() => guardarIconoAction({ icono: elegido, marca: base.marca }));
    setGuardando(false);
    if (r?.ok) {
      setBase(r.data);
      setRecien(true);
      // Un «Deshacer» viejo ya no sirve: su marca es de antes de este guardado.
      if (aviso.current) dismissUndo(aviso.current);
      aviso.current = avisarListo(LISTO_ICONO, () => deshacer(antes, r.data.marca));
      return;
    }
    const nuevo = loNuevo<LecturaIcono>(r);
    if (nuevo) {
      setBase(nuevo);
      router.refresh();
    }
    setError(textoDeFallo(r));
  }

  return (
    <div className="@container/icono">
      {/* b3-dos (p3-linea.css:138): dos columnas, 20 de espacio, arriba. Solo en computadora (.pc del dibujo) y desde 672 de
          contenedor, lo que piden las dos piezas sin apretarse (a 1024 con el menú abierto caben; con «Más grande», no). */}
      <div className="grid gap-4 lg:@min-[42rem]/icono:grid-cols-2 lg:@min-[42rem]/icono:items-start lg:@min-[42rem]/icono:gap-5">
        <Entra i={0}>
          {/* b3-tel (p3-linea.css:221-225): 220 de alto mínimo, 28 16, radio 32, arena; una columna de 56 por app, con 18. */}
          <section aria-label="Así queda en el celular" className="grid min-h-[13.75rem] place-items-center rounded-[2rem] bg-arena px-4 py-7">
            <div className="grid grid-cols-[repeat(4,3.5rem)] gap-[1.125rem]">
              {APPS.map((app) => (
                <span key={app ?? 'luma'} className="flex flex-col items-center gap-1.5">
                  {app === null ? (
                    // La de LÜMA cambia con un brinquito (b5x-pop, p5-v2.css:226: de .9 y .4 a su tamaño, .22 s).
                    <motion.img
                      key={elegido}
                      src={vista(elegido)}
                      alt=""
                      width={56}
                      height={56}
                      className={claseIcono(elegido)}
                      initial={quieta ? false : { opacity: 0.4, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.22, ease: CURVA_UI }}
                    />
                  ) : (
                    <i aria-hidden className="block size-14 rounded-[0.875rem] bg-white/50" />
                  )}
                  <em className="text-xs not-italic">{app ?? 'LÜMA'}</em>
                </span>
              ))}
            </div>
          </section>
        </Entra>
        <Entra i={1}>
          {/* b3-io (p3-linea.css:233): tarjeta con 16 entre piezas; relleno 20, en computadora 24 (libre-d.css:5, 63). */}
          <section aria-labelledby={titulo} className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-card lg:p-6">
            {/* d-et (libre-d.css:4): 12/600, .2em, mayúsculas, secundaria. */}
            <h2 id={titulo} className="font-sans text-xs leading-[1.5] font-semibold tracking-[.2em] text-muted-ink uppercase">
              Elige uno
            </h2>
            {/* b3-ics y b3-ib (p3-linea.css:236-240): seis columnas de 44 al centro, 8 entre renglones y 6 entre columnas; cada
                opción ocupa dos (tres arriba y dos abajo, la cuarta desde la segunda); en columna con 6, relleno 10 6, radio
                18, letra 13 sin partir; la elegida con anillo de 1.5 carbón (.2 s). */}
            <div role="radiogroup" aria-labelledby={titulo} className="grid grid-cols-[repeat(6,2.75rem)] justify-center gap-x-1.5 gap-y-2 [&>:nth-child(4)]:col-start-2">
              {base.opciones.map((o) => (
                <label
                  key={o.icono}
                  className="col-span-2 flex cursor-pointer has-disabled:cursor-default flex-col items-center gap-1.5 rounded-[1.125rem] px-1.5 py-2.5 has-checked:inset-ring-[1.5px] has-checked:inset-ring-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink motion-safe:transition-[box-shadow,scale] motion-safe:duration-200 motion-safe:ease-ui motion-safe:active:scale-[.97]"
                >
                  <input
                    type="radio"
                    name="icono-app"
                    value={o.icono}
                    checked={elegido === o.icono}
                    disabled={guardando} // mientras guarda, lo elegido no cambia: queda igual a lo que se guarda
                    onChange={() => {
                      setElegido(o.icono);
                      setRecien(false);
                      setError(null);
                    }}
                    className="sr-only"
                  />
                  <motion.img src={o.vista} alt="" width={56} height={56} className={claseIcono(o.icono)} {...brinco(quieta, elegido === o.icono)} />
                  <span className="text-[0.8125rem] whitespace-nowrap">{textoOpcion(o.icono, base.icono)}</span>
                </label>
              ))}
            </div>
            {error ? (
              // El error va solo, en el lugar del renglón de apoyo (D-54), y se mece una vez (c-err b1-c, libre-c.css:118; el ícono «aviso», un triángulo).
              <p key={error} role="alert" className="mece flex items-start justify-center gap-2 self-center text-center text-[0.875rem] leading-[1.35] font-medium text-em">
                <TriangleAlert className="size-5 shrink-0" strokeWidth={1.8} aria-hidden />
                <span>{error}</span>
              </p>
            ) : (
              <Pie icono={<User />}>{NOTA_IPHONE}</Pie>
            )}
            {/* b3-ed-b (p3-linea.css:73): el botón al centro. */}
            {/* Mientras guarda, «Guardando…» (b1va, p3-linea.js:303). Recién guardado se apaga sin soltar el foco. */}
            <Button className="self-center" disabled={!boton.puede} focusableWhenDisabled={recien} loading={guardando} onClick={usar}>
              {guardando ? 'Guardando…' : boton.texto}
            </Button>
          </section>
        </Entra>
      </div>
    </div>
  );
}
