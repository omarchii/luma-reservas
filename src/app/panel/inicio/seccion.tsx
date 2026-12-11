'use client';

import { useEffect, useLayoutEffect, useState, useTransition, type ComponentType } from 'react';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import type { Quien } from '@/lib/equipo/inicio/saludo';
import { NETWORK_ERROR } from '@/lib/messages';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { inicioSeccionAction } from './actions';
import { Marco } from './marco';
import { VISTAS, type PropsVista, type Seccion } from './vistas';

/** El ícono va con la primera palabra: si el error ocupa dos renglones, no se queda solo a la izquierda. */
const AVISO_AL_CENTRO = 'block text-balance [&_svg]:mr-2 [&_svg]:inline [&_svg]:align-[-0.3125rem]';

type Props = { seccion: Seccion; titulo: string; tituloCel?: string; mensaje: string; quien: Quien; permisos: PermissionKey[] };

/**
 * Una sección que falló: su título y, en el lugar de lo suyo, el error con «Intentar de nuevo», que vuelve a pedir solo
 * esa (spec, 3). Las demás siguen a la vista. El foco no se pierde: mientras carga y si vuelve a fallar se queda en la
 * liga; si ya se leyó, pasa al título de la sección (o al contenido, si no quedó nada que enseñar).
 */
export function ErrorDeSeccion({ seccion, titulo, tituloCel, mensaje, quien, permisos }: Props) {
  const [leido, setLeido] = useState<{ datos: unknown; ahora: Date } | null>(null);
  const [error, setError] = useState({ mensaje, intento: 0 });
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
  const fallo = (m: string) => setError((e) => ({ mensaje: m, intento: e.intento + 1 }));
  const reintentar = () =>
    empezar(async () => {
      try {
        const r = await inicioSeccionAction(seccion);
        if (r.ok) setLeido(r.data);
        else fallo(r.message);
      } catch {
        // La acción ya traduce sus errores: si rechaza, no hubo conexión (como `useLectura`).
        fallo(NETWORK_ERROR);
      }
    });
  return (
    <Marco id={seccion} titulo={titulo} tituloCel={tituloCel} enTarjeta>
      <NoSeLeyo mensaje={error.mensaje} intento={error.intento} cargando={pendiente} alReintentar={reintentar} claseAviso={AVISO_AL_CENTRO} />
    </Marco>
  );
}
