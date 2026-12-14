'use client';

import { FileText, Pencil, TriangleAlert, Users } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useRef } from 'react';
import { Hueso } from '@/components/panel/forma';
import { BotonesHoja, HojaD33 } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import { CURVA_UI } from '@/lib/curva';
import type { Documento } from '@/lib/equipo/textos';
import { fraseCuenta } from '@/lib/panel/textos-ajuste';
import { useVentana } from '@/lib/use-ventana';
import { cn } from '@/lib/utils';
import type { Cuenta, Tipo } from './editor';

const BRINCO = { scale: [0.96, 1.04, 1] };

/**
 * «¿Qué tanto cambió?» (`legal`, estado `fondo`; bloque 14, parte D: `p14dHoja`, p14-d.js:94-112). Sin ✕: trae «Regresar al
 * texto» (D-67). En celular (D-64): sin renglón bajo el título, las dos opciones sin su frase y un solo renglón debajo, el de
 * la elegida, con el ícono `users`. En tableta y computadora, ventana de 500 al centro (D-66): bajo el título, el texto y la
 * sección; cada opción con su frase, que guarda dos renglones (`min-height: 2.6em`) para que la ventana no cambie de alto
 * cuando llega la cuenta. En Términos y Privacidad la cuenta de alumnas va en «Es un cambio de fondo» (mientras llega, un
 * hueso); el Permiso de salud no cuenta: «Les llega un aviso en su app» y «No se le avisa a nadie». Con flechas se cambia
 * de opción (`radiogroup`). La elegida da un brinco y el renglón de celular aparece en 200 ms (D11).
 */
export function HojaQueTanto({ open, onOpenChange, documento, bajoTitulo, cuenta = null, tipo, onTipo, onGuardar }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  documento: Documento;
  /** Solo en ventana: el nombre del texto y, si tiene secciones, la sección. */
  bajoTitulo: string;
  /** Términos y Privacidad: a cuántas se les pedirá aceptarlo (`useGuardarTexto` la pide al abrir). */
  cuenta?: Cuenta;
  tipo: Tipo;
  onTipo: (t: Tipo) => void;
  onGuardar: () => void;
}) {
  const salud = documento === 'permisoSalud';
  const ventana = useVentana();
  const quieto = useReducedMotion();
  const botones = useRef<(HTMLButtonElement | null)[]>([]);
  const llega = !salud && cuenta === 'llega';
  const deFondo = salud ? 'Les llega un aviso en su app' : fraseCuenta(cuenta === 'llega' ? null : cuenta);
  const opciones: { tipo: Tipo; icono: React.ReactNode; nombre: string; frase: string }[] = [
    { tipo: 'correccion', icono: <Pencil />, nombre: 'Solo corregí algo', frase: salud ? 'No se le avisa a nadie' : 'Nadie tiene que aceptar de nuevo' },
    { tipo: 'fondo', icono: <TriangleAlert />, nombre: 'Es un cambio de fondo', frase: deFondo },
  ];
  const elegida = opciones.find((o) => o.tipo === tipo) ?? opciones[0];
  const principal = tipo === 'fondo' ? (salud ? 'Guardar y avisarles' : 'Guardar y pedirles que acepten') : 'Guardar sin pedirles nada';

  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={<FileText />}
      titulo="¿Qué tanto cambió?"
      bajoTitulo={bajoTitulo}
      bajoTituloSoloPc
      apoyo={
        ventana === true
          ? undefined
          : [
              // b1pie('users', …) con p14d-pie (p14-d.css:34-37): alto mínimo 20; mientras llega la cuenta, un hueso de 210 × 12.
              <p key="pie" className="flex min-h-5 items-center justify-center gap-2 text-center text-[0.875rem] leading-[1.35] text-muted-ink" aria-busy={tipo === 'fondo' && llega ? true : undefined}>
                <Users aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
                {tipo === 'fondo' && llega ? (
                  <span role="img" aria-label="Contando a las alumnas" className="block">
                    <Hueso alto={12} ancho="13.125rem" className="rounded-[0.375rem]" />
                  </span>
                ) : (
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={`${elegida.tipo}:${elegida.frase}`}
                      className="text-left"
                      initial={quieto ? false : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                    >
                      {elegida.frase}.
                    </motion.span>
                  </AnimatePresence>
                )}
              </p>,
            ]
      }
      botones={
        <BotonesHoja
          principal={<Button onClick={onGuardar}>{principal}</Button>}
          secundario={
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Regresar al texto
            </Button>
          }
        />
      }
    >
      {/* .b3-fd: una columna en celular y dos con 10 desde 600 (p3-linea.css:214, 267; p14-d.css:43); cada opción .b3-fo2 (L215-219). */}
      <div role="radiogroup" aria-label="¿Qué tanto cambió?" className="grid grid-cols-1 gap-2.5 ventana:grid-cols-2">
        {opciones.map((o, i) => {
          const on = tipo === o.tipo;
          return (
            <motion.button
              key={o.tipo}
              ref={(el) => {
                botones.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              initial={false}
              animate={on && !quieto ? BRINCO : { scale: 1 }}
              transition={{ duration: 0.25, ease: CURVA_UI }}
              onClick={() => onTipo(o.tipo)}
              onKeyDown={(e) => {
                if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
                e.preventDefault();
                onTipo(opciones[(i + 1) % 2].tipo);
                botones.current[(i + 1) % 2]?.focus();
              }}
              className={cn(
                'flex flex-col items-center gap-1 rounded-card bg-surface px-2 py-4 text-center shadow-card transition-shadow duration-200 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [&>svg]:size-[1.375rem] [&>svg]:text-em [&>svg]:[stroke-width:1.8]',
                on && 'shadow-[inset_0_0_0_1.5px_var(--ink)]',
              )}
            >
              {o.icono}
              <b className="text-[0.9375rem] leading-[1.25] font-semibold text-balance">{o.nombre}</b>
              {ventana === true ? (
                <em className={cn('text-[0.8125rem] leading-[1.3] text-balance text-muted-ink not-italic', !salud && 'min-h-[2.6em]')}>
                  {o.tipo === 'fondo' && llega ? (
                    <span role="img" aria-label="Contando a las alumnas" className="inline-block max-w-full align-middle">
                      <Hueso alto={11} ancho="9.25rem" className="max-w-full rounded-[0.375rem]" />
                    </span>
                  ) : (
                    o.frase
                  )}
                </em>
              ) : null}
            </motion.button>
          );
        })}
      </div>
    </HojaD33>
  );
}
