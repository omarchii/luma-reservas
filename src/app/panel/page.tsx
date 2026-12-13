import { Suspense } from 'react';
import { db } from '@/db';
import { nombreDeFicha } from '@/lib/equipo/acceso';
import { saludoBase } from '@/lib/equipo/inicio/saludo';
import { requireMember } from '@/lib/session';
import { Dia } from './inicio/dia';
import { FormaDelDia } from './inicio/formas';

/**
 * El Inicio (spec del panel, parte 2, sección 5). El saludo y todo lo que sale de él van en un `Suspense` con «Cargando tu
 * día…», y no en un `loading.tsx`: ese cubriría todas las pantallas del panel. `now` se calcula aquí una sola vez y baja a
 * todas las piezas (lo que comparten se lee una vez y su llave no lleva la hora: `unaVez`, hoy.ts).
 */
export default async function InicioPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  const now = new Date();
  // El mismo nombre que la lectura (`leerSaludo`): a una coach, el de su ficha.
  const yo = saludoBase(member.name, now, await nombreDeFicha(db, member.id));
  return (
    <Suspense fallback={<FormaDelDia yo={yo} />}>
      <Dia yo={yo} now={now} />
    </Suspense>
  );
}
