import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { Avatar } from '@/components/kit/avatar';
import { IconoPuesto } from '@/components/panel/puestos/icono-puesto';
import { buttonVariants } from '@/components/ui/button';
import { PUESTO_NUEVO_HREF, puestoHref } from '@/lib/puestos/direccion';
import { cn } from '@/lib/utils';
import type { FilaPersona, PuestoEnPermisos } from './personas';
import { tarjetasDePuestos, type TarjetaPuesto } from './tarjetas';

/**
 * Lo del renglón de arriba en «Puestos» (p7-puesto.js:50; p7-puesto.css:7-8, 14): debajo de la pista, como en celular, «N
 * puestos» (12/600, .2em, en mayúsculas y letra secundaria, `d-et`, libre-d.css:4) junto al botón; con la pista en el mismo
 * renglón (desde 640, como en computadora), solo el botón. Más angosto que 288 (la letra «Más grande» a 390) se quita la
 * cuenta, que es lo secundario, y el botón llena su renglón. «Agregar un puesto» es la única entrada (decisión 22).
 * `arriba` es el contenedor del renglón (users-view.tsx).
 */
export function AccionesPuestos({ cuantos }: { cuantos: number }) {
  return (
    <>
      <p className="m-0 hidden text-xs leading-[1.5] font-semibold tracking-[.2em] text-muted-ink uppercase @min-[18rem]/arriba:block @min-[40rem]/arriba:hidden">
        {cuantos === 1 ? '1 puesto' : `${cuantos} puestos`}
      </p>
      <Link href={PUESTO_NUEVO_HREF} className={cn(buttonVariants({ size: 'sm' }), 'w-full shrink-0 px-4 @min-[18rem]/arriba:ml-auto @min-[18rem]/arriba:w-auto lg:px-5')}>
        <Plus aria-hidden />
        Agregar un puesto
      </Link>
    </>
  );
}

/**
 * Una tarjeta (`b7-pu`, p7-puesto.css:18-29, 33-34): blanca, esquinas de 18, sombra de tarjeta. Una columna: acostada, 16 de
 * relleno, 14 entre piezas y la flecha a la derecha, 10 abajo. Dos o tres: de pie, 20 de relleno, la flecha arriba a la
 * derecha (18 y 30). Nombre 16/500, «Empieza con…» 14/1.45 en letra secundaria; fotos de 28 con un aro blanco de 2, encimadas
 * 8, «+N» en marfil con línea fina (12/600), y «N personas» 13 a 10 de las fotos. Al apretar se hunde a .98; en computadora,
 * al pasar el ratón sube 2 px, se suma la sombra de abajo y la flecha avanza 3 px (p7-puesto.css:70-75). Con movimiento
 * reducido no se mueve nada; la sombra sí cambia, sin transición.
 */
function Tarjeta({ t }: { t: TarjetaPuesto }) {
  return (
    <Link
      href={puestoHref(t.clave)}
      className={cn(
        'group/pu relative flex h-full items-start gap-3.5 rounded-[1.125rem] bg-surface p-4 text-left shadow-card outline-none',
        'transition-transform duration-[160ms] ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:scale-[.98] lg:hover:-translate-y-0.5',
        'motion-reduce:transition-none motion-reduce:active:scale-100 lg:motion-reduce:hover:translate-y-0',
        'after:pointer-events-none after:absolute after:inset-0 after:rounded-[1.125rem] after:opacity-0 after:shadow-[0_14px_26px_-18px_rgba(70,48,24,.5)] after:transition-opacity after:duration-200 lg:hover:after:opacity-100 motion-reduce:after:transition-none',
        '@min-[30rem]:flex-col @min-[30rem]:p-5',
      )}
    >
      <IconoPuesto clave={t.clave} nombre={t.nombre} />
      <span className="flex min-w-0 flex-1 flex-col gap-[3px] @min-[30rem]:w-full">
        <b className="text-base leading-[1.3] font-medium text-balance wrap-anywhere">{t.nombre}</b>
        <em className="text-sm leading-[1.45] text-muted-ink not-italic">{t.empieza}</em>
        {/* Acostada, este renglón usa también lo que queda debajo de la flecha: a 390 con la letra «Más grande», «6 personas» no se parte. */}
        <span className="-mr-[2.125rem] mt-[9px] flex min-h-7 items-center @min-[30rem]:mr-0">
          {t.fotos.map((f, i) => (
            <Avatar key={f.id} name={f.nombre} src={f.foto} className={cn('size-7 text-xs shadow-[0_0_0_2px_var(--surface)]', i > 0 && '-ml-2')} />
          ))}
          {t.mas > 0 && (
            <i aria-hidden className="-ml-2 grid h-7 min-w-7 place-items-center rounded-full bg-background px-[7px] text-xs font-semibold text-muted-ink not-italic shadow-[0_0_0_2px_var(--surface),inset_0_0_0_1px_var(--line)]">
              +{t.mas}
            </i>
          )}
          <small className={cn('text-[0.8125rem] leading-[1.3] whitespace-nowrap text-muted-ink', t.fotos.length > 0 && 'ml-2.5')}>{t.gente}</small>
        </span>
      </span>
      <ChevronRight
        aria-hidden
        className="mt-2.5 size-5 shrink-0 text-muted-ink transition-transform duration-200 ease-ui lg:group-hover/pu:translate-x-[3px] motion-reduce:transition-none lg:motion-reduce:group-hover/pu:translate-x-0 @min-[30rem]:absolute @min-[30rem]:top-[1.875rem] @min-[30rem]:right-[1.125rem] @min-[30rem]:mt-0"
      />
    </Link>
  );
}

/**
 * «Puestos» (spec, sección 9; `perm7`): una tarjeta por puesto, por el ancho del contenido: una por renglón (12 entre una y
 * otra); de dos en dos desde 480 (16 entre una y otra), para que a 1024 sigan siendo dos con la letra «Más grande»; de tres en
 * tres desde 820, que es el área de 900 del dibujo menos los 80 de márgenes de la página (p7-puesto.css:17, 32, 35): a 1024,
 * dos con el menú abierto y tres cerrado. Entran al llegar y al cambiar de lado, una tras otra (`.rise` con `--i` hasta 4;
 * p7-puesto.css:65-69), a partir de `i`: 2 al llegar, después del título y del renglón de arriba; 0 al cambiar de lado.
 */
export function TarjetasPuestos({ puestos, filas, i: desde = 0 }: { puestos: PuestoEnPermisos[]; filas: FilaPersona[]; i?: number }) {
  const tarjetas = tarjetasDePuestos(puestos, filas);
  return (
    <div className="@container">
      <ul aria-label="Puestos" className="m-0 grid list-none grid-cols-1 gap-3 p-0 @min-[30rem]:grid-cols-2 @min-[30rem]:gap-4 @min-[51.25rem]:grid-cols-3">
        {tarjetas.map((t, i) => (
          <li key={t.clave} className="rise" style={{ '--i': desde + Math.min(i, 4) } as React.CSSProperties}>
            <Tarjeta t={t} />
          </li>
        ))}
      </ul>
    </div>
  );
}
