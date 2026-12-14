'use client';

import { TriangleAlert } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useState, useTransition, type ComponentType } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { CURVA_UI } from '@/lib/curva';
import { HREF_SEMANA } from '@/lib/equipo/inicio/enlaces';
import type { Quien } from '@/lib/equipo/inicio/saludo';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { inicioSeccionAction } from './actions';
import { Marco } from './marco';
import { VISTAS, type PropsVista, type Seccion } from './vistas';
import { siRedirige } from '@/lib/panel/sin-sesion';

/** Lo que dijo la lectura no se enseña: una sección que no cargó siempre dice «Esta parte no cargó.», también al volver a fallar (dibujo del bloque 9; duda 4 de la lista de diferencias). */
type Props = { seccion: Seccion; titulo: string; tituloCel?: string; quien: Quien; permisos: PermissionKey[] };

/**
 * Una sección que falló: su título y, en el lugar de lo suyo, «Esta parte no cargó.» con «Intentar de nuevo», que vuelve
 * a pedir solo esa (spec, 3). Las demás siguen a la vista. El foco no se pierde: mientras carga y si vuelve a fallar se
 * queda en la liga; si ya se leyó, pasa al título de la sección (o al contenido, si no quedó nada que enseñar).
 */
export function ErrorDeSeccion({ seccion, titulo, tituloCel, quien, permisos }: Props) {
  const [leido, setLeido] = useState<{ datos: unknown; ahora: Date } | null>(null);
  // Cuántas veces volvió a fallar: el aviso se monta de nuevo y el lector lo repite, aunque diga lo mismo.
  const [intento, setIntento] = useState(0);
  const [pendiente, empezar] = useTransition();
  useEffect(() => {
    // Solo si la liga se llevó el foco al irse: si la persona ya está en otro lado, no se le mueve.
    if (leido && document.activeElement === document.body) {
      (document.getElementById(`ini-${seccion}`) ?? document.getElementById('contenido'))?.focus({ preventScroll: true });
    }
  }, [leido, seccion]);
  // Ya leída, la página puede volver a leerse («Ya lo vi») y esta pieza se cambia por la suya, montada de nuevo: si el foco
  // estaba en la sección, pasa a su título. `useLayoutEffect`: su limpieza corre antes de quitar lo que hay en pantalla.
  useLayoutEffect(
    () => () => {
      const titulo = () => document.getElementById(`ini-${seccion}`);
      if (!titulo()?.closest('section')?.contains(document.activeElement)) return;
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) titulo()?.focus({ preventScroll: true });
      });
    },
    [seccion],
  );
  if (leido) {
    // `inicioSeccionAction` contesta con los datos de la clave que se le pide; el tipo no llega atado a ella.
    const Vista = VISTAS[seccion] as ComponentType<PropsVista<Seccion>>;
    return <Vista datos={leido.datos as PropsVista<Seccion>['datos']} quien={quien} permisos={permisos} ahora={leido.ahora} />;
  }
  const fallo = () => setIntento((i) => i + 1);
  const reintentar = () =>
    empezar(async () => {
      try {
        const r = await inicioSeccionAction(seccion);
        if (r.ok) setLeido(r.data);
        else fallo();
      } catch (e) {
        // La acción ya traduce sus errores: si rechaza, no hubo conexión (como `useLectura`), salvo la sesión vencida, que va
        // a Entrar sin decir nada (bloque 12).
        await siRedirige(e);
        fallo();
      }
    });
  return (
    <Marco
      id={seccion}
      titulo={titulo}
      tituloCel={tituloCel}
      // En computadora, «Las clases de hoy» deja «Ver la semana» junto al título también con el error (js:101), como en clases-hoy.tsx.
      liga={
        seccion === 'clases' && (
          <Link href={HREF_SEMANA} className={cn(buttonVariants({ variant: 'link' }), '-my-2.5 -ml-2 max-lg:hidden')}>
            Ver la semana
          </Link>
        )
      }
      enTarjeta
      // En celular y tableta, su tarjeta con 14 arriba y abajo y 18 a los lados (`.d-tj.p9-lt`, p9-inicio.css:49).
      className="max-lg:px-4.5 max-lg:py-3.5"
    >
      <NoCargo intento={intento} cargando={pendiente} alReintentar={reintentar} />
    </Marco>
  );
}

/**
 * «Esta parte no cargó.» y la liga «Intentar de nuevo», en un renglón (`falla8`, js:56; `.p9-se`, p9-inicio.css:52-56): el
 * ícono de aviso de 18 y la frase en tierra, 14 px en peso 500; la liga en carbón, 14 px, en peso 500 en celular y tableta y
 * 600 en computadora; 8 entre piezas y 4 más antes de la liga, 44 de alto. A la izquierda; en tableta, al centro (css:123).
 * La liga va fuera del aviso, para que el lector diga solo la frase. Con `cargando` la liga se queda (y con ella el foco).
 */
function NoCargo({ intento, cargando, alReintentar }: { intento: number; cargando: boolean; alReintentar: () => void }) {
  const quieta = useReducedMotion();
  return (
    // En computadora, 22 bajo el título y 20 sobre la orilla de la tarjeta (`.p9-lp`, css:50, medido en el dibujo a 1280).
    // `data-no-cargo`: el Inicio del puesto le cambia el aire en computadora (`ArmazonDelPuesto`, dia.tsx).
    <div data-no-cargo="" className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-0.5 min-[600px]:max-lg:justify-center lg:mt-1.5 lg:-mb-1">
      {/* Llega suave (`p9-sale`, css:65-67); si vuelve a fallar, se monta de nuevo. */}
      <motion.p
        key={intento}
        role="alert"
        initial={quieta || intento === 0 ? false : { opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: CURVA_UI }}
        className="flex items-center gap-2 text-[0.875rem] leading-[1.35] font-medium text-em"
      >
        <TriangleAlert aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.8} />
        <span>Esta parte no cargó.</span>
      </motion.p>
      <Button variant="link" loading={cargando} onClick={alReintentar} className="ml-1 lg:font-semibold">
        Intentar de nuevo
      </Button>
    </div>
  );
}
