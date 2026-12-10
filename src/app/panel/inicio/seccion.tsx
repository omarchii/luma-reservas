'use client';

import { useState, useTransition, type ComponentType } from 'react';
import { Forma } from '@/components/panel/forma';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import type { Quien } from '@/lib/equipo/inicio/saludo';
import { NETWORK_ERROR } from '@/lib/messages';
import { inicioSeccionAction } from './actions';
import { Marco } from './marco';
import { VISTAS, type PropsVista, type Seccion } from './vistas';

/**
 * Una sección que falló: su título y, en el lugar de lo suyo, el error con «Intentar de nuevo», que vuelve a pedir solo
 * esa (spec, 3). Las demás siguen a la vista.
 */
export function ErrorDeSeccion({ seccion, titulo, mensaje, quien }: { seccion: Seccion; titulo: string; mensaje: string; quien: Quien }) {
  const [leido, setLeido] = useState<{ datos: unknown; ahora: Date } | null>(null);
  const [error, setError] = useState(mensaje);
  const [pendiente, empezar] = useTransition();
  if (leido) {
    // `inicioSeccionAction` contesta con los datos de la clave que se le pide; el tipo no llega atado a ella.
    const Vista = VISTAS[seccion] as ComponentType<PropsVista<Seccion>>;
    return <Vista datos={leido.datos as PropsVista<Seccion>['datos']} quien={quien} ahora={leido.ahora} />;
  }
  const reintentar = () =>
    empezar(async () => {
      try {
        const r = await inicioSeccionAction(seccion);
        if (r.ok) setLeido({ datos: r.data, ahora: new Date() });
        else setError(r.message);
      } catch {
        // La acción ya traduce sus errores: si rechaza, no hubo conexión (como `useLectura`).
        setError(NETWORK_ERROR);
      }
    });
  return (
    <Marco id={seccion} titulo={titulo} enTarjeta>
      {pendiente ? <Forma alto={44} renglones={1} /> : <NoSeLeyo mensaje={error} alReintentar={reintentar} />}
    </Marco>
  );
}
