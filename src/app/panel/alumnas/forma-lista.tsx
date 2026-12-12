'use client';

import { Search } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Input } from '@/components/ui/input';
import { CURVA_UI } from '@/lib/curva';
import { cn } from '@/lib/utils';

/*
 * Lo de la lista de Alumnas que también pinta `loading.tsx` (que no sabe los permisos ni tiene el contexto): la cabeza con
 * su título y su buscador, y la forma de la lista al cargar. Así la cabeza es la misma al cargar, con error, vacía y llena.
 */

/**
 * La cabeza (`d-tit`, libre-d.css:55-58): en un renglón (no se parte: el buscador se encoge); en celular y en una caja
 * angosta el buscador baja a su renglón (p2-linea.css:229-230), a 16 en celular (libre-d.css:30) y 12 en computadora
 * (p2-linea.css:229). La caja es `@container/lista`. El dibujo lo baja a 460 px y deja encoger el buscador hasta 150, pero
 * ahí su «Nombre o teléfono» se corta (a 1024 con «Más grande»): baja desde 35rem y no se encoge de 12.5rem, lo que mide
 * el texto con su lupa; en rem, así el corte sigue a la letra. Junto a la ficha a 1280 (35.75rem) sigue en un renglón.
 */
export const CABEZA = 'flex flex-wrap items-end gap-x-5 gap-y-4 lg:gap-y-3 lg:@min-[35rem]/lista:flex-nowrap';

/** Antetítulo y «Alumnas»: 40, y 32 junto a la ficha (`--titulo-pc` lo pone `ConLado` solo con la columna a la vista, libre-d.css:57-58). */
export function TituloDeLista({ antetitulo }: { antetitulo: string }) {
  return (
    <div className="min-w-0 flex-[1_0_auto]">
      <p className="text-[0.75rem] leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">{antetitulo}</p>
      <h1 className="mt-1 font-heading text-[length:var(--titulo-pc,2.5rem)] leading-[1.1] font-normal tracking-[-.025em]">Alumnas</h1>
    </div>
  );
}

/** Dónde va el buscador (`b2-bu`, p2-linea.css:46-48): abajo a todo lo ancho; en computadora desde 35rem, en la cabeza (300, mín. 12.5rem: ver `CABEZA`). */
export const CAJA_BUSCADOR =
  'order-3 basis-full lg:@min-[35rem]/lista:order-none lg:@min-[35rem]/lista:min-w-[12.5rem] lg:@min-[35rem]/lista:shrink lg:@min-[35rem]/lista:grow-0 lg:@min-[35rem]/lista:basis-[18.75rem]';

/** La caja (`c-cp`, libre-c.css:113-115; p1-linea.css:61-63): 52 y radio 16 en celular; en computadora 48, píldora y línea .1 (p2-linea.css:49). */
export const INPUT_BUSCADOR = 'pl-[2.875rem] placeholder:opacity-100 lg:h-12 lg:rounded-full lg:shadow-[inset_0_0_0_1px_var(--line)]';

export function LupaDelBuscador() {
  return <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-[1.375rem] -translate-y-1/2 text-muted-ink" strokeWidth={1.8} />;
}

/**
 * El buscador mientras carga la página (solo computadora: el dibujo lo pone en la cabeza en todos los estados, p2-linea.js:79;
 * en celular, al cargar, no va). Aún no se puede escribir: se ve igual y no se alcanza con el Tab ni lo lee el lector.
 */
export function BuscadorQuieto() {
  return (
    <div aria-hidden className={cn(CAJA_BUSCADOR, 'max-lg:hidden')}>
      <span className="relative block">
        <LupaDelBuscador />
        <Input type="text" readOnly tabIndex={-1} placeholder="Nombre o teléfono" className={cn(INPUT_BUSCADOR, 'read-only:text-ink')} />
      </span>
    </div>
  );
}

/**
 * Un hueso (`c-hueso`, libre-c.css:49, 53): `--hueso`, baja a .55 y regresa en 1,4 s; con movimiento reducido, quieto. Es el
 * mismo latido que `Forma` (components/panel/forma.tsx), que no exporta su hueso y solo pinta barras: aquí va con la forma
 * del renglón (círculo y dos renglones).
 */
function Hueso({ className, quieto }: { className: string; quieto: boolean }) {
  return (
    <motion.i
      aria-hidden
      data-hueso=""
      className={cn('block bg-hueso', className)}
      animate={quieto ? undefined : { opacity: [1, 0.55, 1] }}
      transition={quieto ? undefined : { duration: 1.4, ease: CURVA_UI, repeat: Infinity }}
    />
  );
}

/**
 * Cargando la lista (`p.lista.que=carga`, p2-linea.js:80): cinco tarjetas de renglón (`b2-al`, p2-linea.css:16, 23-24) con
 * la foto de 40 y dos renglones (46 % de 16 y 70 % de 12). «Cargando a las alumnas» va solo para el lector, como el dibujo.
 */
export function FormaDeLista() {
  const quieto = !!useReducedMotion();
  return (
    <div role="status" aria-busy="true" aria-label="Cargando a las alumnas" className="flex flex-col gap-2 lg:gap-1.5">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex min-h-[4.75rem] items-center gap-3 rounded-[1.375rem] bg-surface px-3.5 py-3 shadow-card">
          <Hueso quieto={quieto} className="size-10 shrink-0 rounded-full" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Hueso quieto={quieto} className="mt-1 h-4 w-[46%] rounded-[0.5rem]" />
            <Hueso quieto={quieto} className="mt-1 h-3 w-[70%] rounded-[0.5rem]" />
          </span>
        </div>
      ))}
    </div>
  );
}
