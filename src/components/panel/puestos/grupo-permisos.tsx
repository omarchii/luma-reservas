'use client';

import { ArrowRightLeft, Banknote, Calendar, ChartNoAxesColumn, ChevronRight, Globe, Heart, Lock, Settings, Users, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useId, useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { describedBy } from '@/lib/aria-campo';
import { CURVA_UI } from '@/lib/curva';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PermissionGroup } from '@/lib/permissions/groups';
import { cuentaDeGrupo, textoDeCuenta } from '@/lib/puestos/grupos';
import { cn } from '@/lib/utils';

/** El ícono de cada grupo (`PG`, p3-linea.js:308-318: cal, cora, users, gear, globo, candado), con los de lucide del menú (nav-icons.ts). */
export const ICONO_DE_GRUPO: Record<string, LucideIcon> = {
  clases: Calendar, // el calendario liso de los dibujos (`cal`, libre-d.js:10; hojas-2026-12-11\motor.html:3244)
  salud: Heart,
  alumnas: Users,
  caja: Banknote, // el ícono aprobado con los textos de Caja (ELECCIONES-CAJA-PERMISOS.md, 2026-12-16)
  reportes: ChartNoAxesColumn, // el del dibujo de Reportes, el mismo que en el menú
  ajustes: Settings,
  pagina: Globe,
  accesos: Lock,
};

/** El círculo de 40 con el ícono de 20 (`d-ci`, libre-d.css:20-21). Lo usa también la lista de grupos de la página del puesto (B3). */
export function IconoGrupo({ id, className }: { id: string; className?: string }) {
  const Icono = ICONO_DE_GRUPO[id] ?? Settings;
  return (
    <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-background text-ink shadow-[inset_0_0_0_1px_var(--line)]', className)}>
      <Icono className="size-5" strokeWidth={1.8} />
    </span>
  );
}

/**
 * Cómo va marcado un permiso: `distintoDe`, el nombre del puesto del que se apartó («Distinto de Recepción», p3-linea.js:331);
 * `candado`, la frase de por qué no se puede tocar («No te lo puedes quitar a ti»).
 */
export type MarcaPermiso = { distintoDe?: string | null; candado?: string | null };

/** Lo que se abre entra (D-47): sube 8 px en .22 s (`b5x-entra`, p5-v2.css:224 y 262). */
const ENTRA = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.22, ease: CURVA_UI } };

/**
 * «N de M»: la cuenta que cambió da un brinquito (D-47; `b5x-pop` en `.b3-gt em`, p5-v2.css:226 y 261: de .9 y opacidad .4
 * a su tamaño, en .22 s); al llegar no se mueve. Las dos caben en la misma celda: la que sale no empuja a la que entra.
 * Va dentro de un h2, que en toda la app es de letra de título (globals.css): `font-sans` la regresa a la de texto, como el dibujo.
 */
function Cuenta({ prendidos, total }: { prendidos: number; total: number }) {
  const quieta = useReducedMotion();
  return (
    <span className="inline-grid shrink-0">
      <AnimatePresence initial={false}>
        <motion.em
          key={prendidos}
          initial={quieta ? false : { opacity: 0.4, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, transition: { duration: 0 } }}
          transition={{ duration: 0.22, ease: CURVA_UI }}
          className="[grid-area:1/1] font-sans text-sm tracking-normal whitespace-nowrap text-muted-ink not-italic"
        >
          {textoDeCuenta({ prendidos, total })}
        </motion.em>
      </AnimatePresence>
    </span>
  );
}

type Item = PermissionGroup['items'][number];

/**
 * Un permiso (`b3-r b3-pm`, p3-linea.css:44-49 y 248-249): su nombre, su apoyo, sus marcas y el interruptor. El lector de
 * pantalla oye en el interruptor su nombre y, si los hay, el apoyo, el candado y de qué puesto se apartó. Cinco permisos van
 * solo con su nombre (el usuario, 2026-12-09): sin renglón de apoyo, y el nombre centrado con su interruptor.
 */
function Renglon({ item, on, alCambiar, marca, ocupado }: { item: Item; on: boolean; alCambiar?: (key: PermissionKey, on: boolean) => void; marca: MarcaPermiso | null; ocupado: boolean }) {
  const candado = marca?.candado ?? null;
  const distintoDe = marca?.distintoDe ?? null;
  const soloLee = !alCambiar;
  const soloNombre = !item.description && !candado && !distintoDe;
  const id = useId();
  return (
    <div data-permiso={item.key} className={cn('flex min-h-16 w-full gap-3 border-t border-line py-3', soloNombre ? 'items-center' : 'items-start')}>
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <b className="text-base leading-[1.3] font-medium">{item.label}</b>
        {item.description && (
          <em id={`${id}-apoyo`} className="min-w-0 text-sm leading-[1.35] wrap-anywhere text-muted-ink not-italic">
            {item.description}
          </em>
        )}
        {/* El usuario lo pidió así (2026-12-09): el interruptor en gris y la frase debajo, más a la vista que el candado del dibujo. */}
        {candado && (
          <small id={`${id}-candado`} className="text-[0.8125rem] leading-[1.4] font-medium text-em">
            {candado}
          </small>
        )}
        {distintoDe && (
          <small id={`${id}-distinto`} className="inline-flex items-start gap-1 text-[0.8125rem] leading-[1.4] text-em">
            <ArrowRightLeft aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.8} />
            {/* El nombre de un puesto llega a 24 letras sin espacios: se parte antes que salirse. */}
            <span className="min-w-0 wrap-anywhere">{`Distinto de ${distintoDe}`}</span>
          </small>
        )}
      </span>
      {/* Sin el candadito que el Switch pinta al estar apagado: aquí lo dice la frase, y el interruptor no se recorre de su columna. */}
      <span className={cn('shrink-0 [&_svg]:hidden', !soloNombre && 'mt-1')}>
        <Switch
          checked={on}
          aria-label={item.label}
          aria-describedby={describedBy(item.description && `${id}-apoyo`, candado && `${id}-candado`, distintoDe && `${id}-distinto`)}
          disabled={Boolean(candado)}
          // Solo se lee (la cuenta desactivada, `sw(…, Q.off)` en p5-v2.js; `.b3-sw[disabled]`, p3-linea.css:62): al .45, pero sin
          // `disabled`, para que el teclado y el lector de pantalla lleguen a ver qué tiene.
          readOnly={soloLee}
          aria-readonly={soloLee || undefined}
          aria-disabled={soloLee || Boolean(candado) || undefined}
          className={soloLee ? 'cursor-default opacity-45' : undefined}
          aria-busy={ocupado || undefined}
          onCheckedChange={(v: boolean) => {
            if (!alCambiar || candado || ocupado) return;
            alCambiar(item.key, v);
          }}
        />
      </span>
    </div>
  );
}

/**
 * Un grupo de permisos con su ícono, su título, «N de M» y sus interruptores (bloque 3, `perm`; bloque 5, `persona` y `puesto`).
 * - `tarjeta` (la de siempre): todo a la vista, con «N de M» (la cuenta de una persona en computadora, B4).
 * - `desplegable`: el encabezado abre y cierra sus permisos (celular: la página del puesto, B3, y la cuenta, B4). Sin `abierto`,
 *   empieza cerrado y se abre solo; con `abierto` (y `alAbrir`), lo decide quien lo usa (por ejemplo, uno abierto a la vez).
 * - `lista`: sin «N de M» (la columna derecha de la página del puesto en computadora, que ya lo dice a la izquierda, B3).
 * Sin `alCambiar`, solo se lee. `ocupado`: el permiso que se está guardando, o varios. `nivel`: h2 (el dibujo) o h3.
 */
export function GrupoPermisos({
  grupo,
  prendidos,
  alCambiar,
  marcaDe,
  ocupado = null,
  como = 'tarjeta',
  abierto,
  alAbrir,
  nivel = 2,
  className,
}: {
  grupo: PermissionGroup;
  prendidos: ReadonlySet<PermissionKey>;
  alCambiar?: (key: PermissionKey, on: boolean) => void;
  marcaDe?: (key: PermissionKey) => MarcaPermiso | null;
  ocupado?: PermissionKey | ReadonlySet<PermissionKey> | null;
  como?: 'tarjeta' | 'desplegable' | 'lista';
  abierto?: boolean;
  alAbrir?: (abierto: boolean) => void;
  nivel?: 2 | 3;
  className?: string;
}) {
  const quieta = useReducedMotion();
  const [abiertoSolo, setAbiertoSolo] = useState(false);
  const idTitulo = useId();
  const idCuerpo = useId();
  const cuenta = cuentaDeGrupo(grupo, prendidos);
  const desplegable = como === 'desplegable';
  const estaAbierto = !desplegable || (abierto ?? abiertoSolo);
  const Titulo = nivel === 3 ? 'h3' : 'h2';
  // El id va en el nombre y no en todo el encabezado: el lector de pantalla oye «Salud», no «Salud 1 de 2», al entrar al grupo.
  const nombre = (
    <span id={idTitulo} className="min-w-0 flex-1 font-heading text-[1.1875rem] leading-[1.2]">
      {grupo.title}
    </span>
  );
  const icono = <IconoGrupo id={grupo.id} className="@max-[12rem]:hidden" />;
  const renglones = grupo.items.map((item) => (
    <Renglon key={item.key} item={item} on={prendidos.has(item.key)} alCambiar={alCambiar} marca={marcaDe?.(item.key) ?? null} ocupado={typeof ocupado === 'string' ? ocupado === item.key : Boolean(ocupado?.has(item.key))} />
  ));

  function alternar() {
    const siguiente = !estaAbierto;
    if (abierto === undefined) setAbiertoSolo(siguiente);
    alAbrir?.(siguiente);
  }

  return (
    // La tarjeta `d-tj b3-tj`: 8×20 en celular y 10×24 en computadora (p3-linea.css:41-42). Es contenedor: con menos de 12rem
    // por dentro (270 de ancho con la letra «Más grande») se quita el ícono del grupo, antes que encimar el título con su cuenta.
    <section aria-labelledby={idTitulo} data-grupo={grupo.id} className={cn('@container rounded-card bg-surface px-5 py-2 shadow-card lg:px-6 lg:py-2.5', className)}>
      {desplegable ? (
        <Titulo className="m-0">
          {/* `b3-gt` con `aria-expanded` (p3-linea.css:188-191): 60 de alto, al apretar se hunde a .99 (p5-v2.css:278). */}
          <button
            type="button"
            aria-expanded={estaAbierto}
            aria-controls={estaAbierto ? idCuerpo : undefined}
            onClick={alternar}
            className="flex min-h-[3.75rem] w-full items-center gap-3 rounded-xl text-left outline-none transition-transform duration-[160ms] ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:scale-[.99] motion-reduce:transition-none motion-reduce:active:scale-100"
          >
            {icono}
            {nombre}
            <Cuenta {...cuenta} />
            <ChevronRight
              aria-hidden
              className={cn('size-[1.125rem] shrink-0 text-muted-ink transition-transform duration-200 ease-ui motion-reduce:transition-none', estaAbierto && 'rotate-90')}
              strokeWidth={1.8}
            />
          </button>
        </Titulo>
      ) : (
        <Titulo className="m-0 flex min-h-[3.75rem] items-center gap-3">
          {icono}
          {nombre}
          {como === 'tarjeta' && <Cuenta {...cuenta} />}
        </Titulo>
      )}
      {desplegable ? (
        <AnimatePresence initial={false}>
          {estaAbierto && (
            <motion.div
              key="cuerpo"
              id={idCuerpo}
              initial={quieta ? false : ENTRA.initial}
              animate={ENTRA.animate}
              exit={{ opacity: 0, transition: { duration: 0 } }}
              transition={ENTRA.transition}
            >
              {renglones}
            </motion.div>
          )}
        </AnimatePresence>
      ) : (
        <div>{renglones}</div>
      )}
    </section>
  );
}
