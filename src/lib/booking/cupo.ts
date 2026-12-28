import { sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import { booking, reformer } from '@/db/schema';

/**
 * Cuántos lugares tuvo una clase que ya terminó (4b §3), como subconsulta: los reformers en uso, más los que están fuera de
 * uso y alguien tuvo en esa clase (reserva `tomada` o `falta`). Es la cuenta de `semana.ts`: nunca hay más alumnas que
 * lugares. La usa el cierre del reloj, y la lectura de una clase cerrada con el cupo vacío. `classId` es la columna de la
 * clase en la consulta de afuera (`classSession.id`).
 * Va en un `sql` dentro de otro a propósito: en un `select` de una sola tabla, Drizzle le quita el nombre de la tabla a las
 * columnas del primer nivel, y el id de la clase se confundiría con el del reformer.
 */
export function cupoSql(classId: SQLWrapper): SQL<number> {
  const cuenta = sql`select (select count(*) from ${reformer} where ${reformer.inUse}) + (
    select count(distinct ${booking.reformerId}) from ${booking} inner join ${reformer} on ${reformer.id} = ${booking.reformerId}
    where ${booking.classId} = ${classId} and not ${reformer.inUse} and ${booking.status} in ('tomada', 'falta'))`;
  return sql<number>`(${cuenta})::int`.mapWith(Number);
}
