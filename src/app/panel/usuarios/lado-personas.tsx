import { ChevronRight, UserPlus } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { Entra } from '@/components/kit/entra';
import { IconoPuesto } from '@/components/panel/puestos/icono-puesto';
import { buttonVariants } from '@/components/ui/button';
import { agregarPersonaHref, personaHref } from '@/lib/puestos/direccion';
import { cn } from '@/lib/utils';
import { EstadoCuenta } from './estado-cuenta';
import { recordarLista } from './lista-detras';
import type { FilaPersona, OpcionFiltro } from './personas';

/**
 * Las columnas de la tabla, por el ancho de la propia tabla (`container-type`, p5-linea.css:424). De la más chica a la más
 * grande, como `@container (max-width:760px)` y `(max-width:860px)` del dibujo: hasta 760, Persona, Puesto y Estado (a 1024 con
 * el menú abierto ya no se enseña «Qué puede cambiar», D-46); hasta 860, también «Qué puede cambiar»; desde 860, todo.
 * Más angosta que 616 (a 1024 con la letra «Grande» o «Más grande»), el estado baja debajo de su nombre, como en la lista del
 * celular: así no se corta nada y el puesto se queda.
 * Con los tres de siempre (p5-v2.css:140; p5-linea.css:428, 425); con puestos agregados, «Puesto» de 124 y 132 (p7-puesto.css:44-46).
 */
const COLUMNAS = {
  tres: 'grid-cols-[minmax(0,1fr)_5.75rem_1.25rem] @min-[38.5rem]:grid-cols-[minmax(14.375rem,1.6fr)_5.75rem_9.375rem_1.25rem] @min-[47.5rem]:grid-cols-[minmax(11.875rem,1.4fr)_5.5rem_minmax(8.125rem,1.3fr)_10rem_1.25rem] @min-[53.75rem]:grid-cols-[minmax(12.5rem,1.5fr)_5.75rem_minmax(8.75rem,1.4fr)_minmax(6.875rem,.9fr)_10.625rem_1.25rem]',
  agregados:
    'grid-cols-[minmax(0,1fr)_7.75rem_1.25rem] @min-[38.5rem]:grid-cols-[minmax(15.25rem,1.6fr)_7.75rem_9.375rem_1.25rem] @min-[47.5rem]:grid-cols-[minmax(15.25rem,1.4fr)_7.75rem_minmax(7.5rem,1.3fr)_10rem_1.25rem] @min-[53.75rem]:grid-cols-[minmax(15.25rem,1.5fr)_8.25rem_minmax(8.125rem,1.4fr)_minmax(6.5rem,.9fr)_10.625rem_1.25rem]',
};
const QUE_PUEDE = 'hidden @min-[47.5rem]:block';
const ENTRO = 'hidden @min-[53.75rem]:block';
/** Angosta: Persona arriba y su estado abajo, alineado con el nombre (la foto de 40 y sus 14); Puesto y la flecha, a lo alto de los dos. */
const ESTADO = 'flex col-start-1 row-start-2 pl-[3.375rem] @min-[38.5rem]:col-auto @min-[38.5rem]:row-auto @min-[38.5rem]:pl-0';
const A_LO_ALTO = 'row-span-2 @min-[38.5rem]:row-span-1';

/** «Tú» a 8 de su nombre (`b5h-tu`, p5-linea.css:431): 20 de alto, línea marcada, 12/500. Si no cabe, baja alineado con él. */
function Tu() {
  return <small className="inline-flex h-5 items-center rounded-full px-2 text-xs leading-none font-medium text-ink shadow-[inset_0_0_0_1px_var(--line-2)]">Tú</small>;
}

/**
 * Computadora: la tabla (`b5h-tb`, p5-linea.css:424-431): tarjeta con 6×10 de relleno; renglones de 12×14, 16 entre columnas,
 * línea fina arriba, 15/1.45; encabezado 12/600 con .14em, en mayúsculas y letra secundaria, 16 arriba. Todo el renglón se
 * toca (el enlace lo cubre). Al pasar el ratón el renglón se pinta apenas en marfil con esquinas de 16 y su flecha avanza 4 px
 * (`b5v-hv-fondo`, p5-v2.css:21-28; spec, sección 3, «Al pasar el ratón»).
 */
function Tabla({ filas, conAgregados }: { filas: FilaPersona[]; conAgregados: boolean }) {
  const fila = cn('grid items-center gap-x-4 gap-y-1 px-3.5', conAgregados ? COLUMNAS.agregados : COLUMNAS.tres);
  return (
    <div role="table" aria-label="Personas del equipo" className="@container hidden rounded-card bg-surface px-2.5 py-1.5 shadow-card lg:block">
      <div role="rowgroup">
        <div role="row" className={cn(fila, 'pt-4 pb-3 text-xs leading-[1.45] font-semibold tracking-[.14em] text-muted-ink uppercase')}>
          <span role="columnheader">Persona</span>
          <span role="columnheader">Puesto</span>
          <span role="columnheader" className={QUE_PUEDE}>
            Qué puede cambiar
          </span>
          <span role="columnheader" className={ENTRO}>
            Entró por última vez
          </span>
          <span role="columnheader" className="sr-only @min-[38.5rem]:not-sr-only">
            Estado
          </span>
          <span role="columnheader">
            <span className="sr-only">Abrir</span>
          </span>
        </div>
      </div>
      <div role="rowgroup">
        {filas.map((f) => (
          <div
            key={f.id}
            role="row"
            data-persona={f.correo}
            className={cn(
              fila,
              'group relative isolate border-t border-line py-3 text-[0.9375rem] leading-[1.45]',
              'before:absolute before:inset-x-0 before:inset-y-[3px] before:-z-10 before:rounded-2xl before:bg-background before:opacity-0 before:transition-opacity before:duration-[250ms] before:ease-ui hover:before:opacity-100 motion-reduce:before:transition-none',
            )}
          >
            <span role="cell" className="min-w-0">
              <Link
                href={personaHref(f.id)}
                className="flex min-w-0 items-center gap-3.5 rounded-xl outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-(--em)"
              >
                <Avatar name={f.nombre} src={f.foto} className="size-10" />
                <span className="flex min-w-0 flex-col gap-px">
                  {/* Con «Tú» el renglón del nombre mide 22.8 y no 20.8 (dibujo: la fila propia, 68; las demás, 66). */}
                  <b className={cn('flex flex-wrap items-center gap-x-2 text-base leading-[1.3] font-medium', f.esTuya && 'min-h-[1.425rem]')}>
                    <span className="min-w-0 wrap-break-word">{f.nombre}</span>
                    {f.esTuya && <Tu />}
                  </b>
                  <em className="truncate text-sm leading-[1.35] text-muted-ink not-italic">{f.correo}</em>
                </span>
              </Link>
            </span>
            <span role="cell" className={cn(A_LO_ALTO, 'min-w-0 wrap-break-word')}>
              {f.puestoNombre}
            </span>
            {/* A lo más cuatro renglones: alguien con muchos permisos a su medida no alarga la tabla; todos se ven en su cuenta. */}
            <span role="cell" className={QUE_PUEDE}>
              <span className="line-clamp-4">{f.quePuede}</span>
            </span>
            <span role="cell" className={ENTRO}>
              {f.entro}
            </span>
            <span role="cell" className={ESTADO}>
              <EstadoCuenta estado={f.estado} invitacionMandada={f.invitacionMandada} />
            </span>
            <span role="cell" className={cn(A_LO_ALTO, 'flex justify-end')}>
              <ChevronRight aria-hidden className="size-5 text-muted-ink transition-transform duration-[250ms] ease-ui group-hover:translate-x-1 group-hover:text-ink motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Celular: la lista (`b5h-ul` y `b5h-ur`, p5-linea.css:432-438): tarjeta con 4×16; cada persona con su foto de 48, su nombre
 * de 17, su correo y su estado 6 abajo, 16 arriba y abajo y línea fina entre una y otra. Al apretar se hunde a .99 (p5-v2.css:278).
 */
function Lista({ filas }: { filas: FilaPersona[] }) {
  return (
    <ul aria-label="Personas del equipo" className="rounded-card bg-surface px-4 py-1 shadow-card lg:hidden">
      {filas.map((f, i) => (
        <li key={f.id} data-persona={f.correo} className={cn(i > 0 && 'border-t border-line')}>
          <Link
            href={personaHref(f.id)}
            // Su cuenta es una hoja encima de esta lista: detrás sigue a la misma altura (`lista-detras.ts`).
            scroll={false}
            onClick={() => recordarLista(f.id)}
            className="flex items-center gap-3.5 rounded-xl py-4 text-left outline-none transition-transform duration-[160ms] ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:scale-[.99] motion-reduce:transition-none motion-reduce:active:scale-100"
          >
            <Avatar name={f.nombre} src={f.foto} className="size-12 self-start" />
            <span className="flex min-w-0 flex-1 flex-col gap-px">
              <b className="flex flex-wrap items-center gap-x-2 text-[1.0625rem] leading-[1.3] font-medium">
                <span className="min-w-0 wrap-break-word">{f.nombre}</span>
                {f.esTuya && <Tu />}
              </b>
              <em className="truncate text-sm leading-[1.35] text-muted-ink not-italic">{f.correo}</em>
              <EstadoCuenta estado={f.estado} invitacionMandada={f.invitacionMandada} className="mt-1.5" />
            </span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-ink" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Un puesto sin nadie (`b7-vac`, p7-puesto.css:38-41; spec, renglón 711): en el lugar de la tabla o la lista, su ícono o su
 * inicial en un círculo de 52, «Todavía no hay nadie en Redes» (20/1.25 en serif) e «Invitar a alguien», que abre Agregar
 * persona con ese puesto elegido. Sin renglón de apoyo (spec, sección 3: se quitó «A quien invites aquí empieza…»).
 */
function SinNadie({ puesto }: { puesto: NonNullable<OpcionFiltro['puesto']> }) {
  return (
    <section aria-labelledby="permisos-sin-nadie" className="flex flex-col items-center gap-3.5 rounded-card bg-surface px-5 py-9 text-center shadow-card">
      <IconoPuesto clave={puesto.clave} nombre={puesto.nombre} tamano="lg" />
      <h2 id="permisos-sin-nadie" className="font-heading text-xl leading-[1.25] text-balance wrap-anywhere">
        Todavía no hay nadie en {puesto.nombre}
      </h2>
      <Link href={agregarPersonaHref(puesto.clave)} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'px-5')}>
        <UserPlus aria-hidden />
        Invitar a alguien
      </Link>
    </section>
  );
}

/** `Entra`, salvo que ya estuviera a la vista (detrás de la hoja de una persona, o al cerrarla). */
export function Llega({ quieta, i, className, children }: { quieta: boolean; i?: number; className?: string; children: ReactNode }) {
  return quieta ? (
    <div className={className}>{children}</div>
  ) : (
    <Entra i={i} className={className}>
      {children}
    </Entra>
  );
}

/**
 * Lo de «Personas» debajo del renglón de arriba. Entra al llegar y cada vez que cambia el filtro (quien lo usa le pone
 * `key` con el filtro): `.rise`, 8 px en .25 s (4.3; `b5x-entra` .22 s en p7-puesto.css:72). `i`: su lugar al entrar.
 */
export function LadoPersonas({ filas, elegido, conAgregados, i = 0, quieta = false }: { filas: FilaPersona[]; elegido: OpcionFiltro; conAgregados: boolean; i?: number; quieta?: boolean }) {
  return (
    <Llega i={i} quieta={quieta}>
      {filas.length === 0 && elegido.puesto ? (
        <SinNadie puesto={elegido.puesto} />
      ) : (
        <>
          <Tabla filas={filas} conAgregados={conAgregados} />
          <Lista filas={filas} />
        </>
      )}
    </Llega>
  );
}
