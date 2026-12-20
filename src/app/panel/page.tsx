import { Suspense } from 'react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { db } from '@/db';
import { nombreDeFicha } from '@/lib/equipo/acceso';
import { saludoBase } from '@/lib/equipo/inicio/saludo';
import { sinClasesNiAlumnas } from '@/lib/panel/inicio-puesto';
import { requireMember } from '@/lib/session';
import { atajosDelPuesto } from './inicio/circulos';
import { Dia } from './inicio/dia';
import { FormaDelPuesto } from './inicio/forma-del-puesto';
import { FormaDelDia } from './inicio/formas';

/**
 * El Inicio (spec del panel, parte 2, sección 5). El saludo y todo lo que sale de él van en un `Suspense` con «Cargando tu
 * día…», y no en un `loading.tsx`: ese cubriría todas las pantallas del panel. `now` se calcula aquí una sola vez y baja a
 * todas las piezas (lo que comparten se lee una vez y su llave no lleva la hora: `unaVez`, hoy.ts). El cargando tiene la
 * forma de lo que llega: el de un puesto sin clases ni alumnas no trae la del de Gerencia (5.3).
 */
export default async function InicioPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  const now = new Date();
  // El mismo nombre que la lectura (`leerSaludo`): a una coach, el de su ficha.
  const ficha = await nombreDeFicha(db, member.id);
  const yo = saludoBase(member.name, now, ficha);
  const suyos = member.permissions;
  const forma = sinClasesNiAlumnas(suyos) ? <FormaDelPuesto atajos={atajosDelPuesto(suyos, ficha !== null)} /> : <FormaDelDia yo={yo} />;
  return (
    <AnchoPagina>
      <Suspense fallback={forma}>
        <Dia yo={yo} now={now} />
      </Suspense>
    </AnchoPagina>
  );
}
