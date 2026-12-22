'use server';

import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { payment, sale } from '@/db/schema';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { pagoDePrueba } from '@/lib/compra/pago-de-prueba';
import { recibirAviso } from '@/lib/pagos/aviso';
import { conductorDe } from '@/lib/pagos/conductores';
import { accionSimulada } from '@/lib/pagos/simulado';
import { isUuid } from '@/lib/validation';

/**
 * La pieza de prueba de Pago (solo fuera de producción y con el simulado prendido; `pagoDePrueba`). Mueve el simulado del
 * último pago pendiente de su compra y manda su aviso firmado por el mismo camino que la ruta del simulado
 * (`recibirAviso`, el de /api/pagos/aviso/simulado), sin pasar por la red. Devuelve solo si se movió: la pantalla vuelve a
 * preguntar al servidor cómo quedó.
 */
export async function pagoDePruebaAccion(saleId: unknown, pedido: unknown): Promise<ActionResult<boolean>> {
  return runAlumnaAction((alumna) =>
    pagoDePrueba(
      {
        produccion: process.env.NODE_ENV === 'production',
        simuladoPrendido: conductorDe(db, 'simulado') !== null,
        refDe: async () => {
          if (typeof saleId !== 'string' || !isUuid(saleId)) return null;
          const [p] = await db
            .select({ ref: payment.providerRef })
            .from(payment)
            .innerJoin(sale, eq(sale.id, payment.saleId))
            .where(and(eq(payment.saleId, saleId), eq(sale.studentId, alumna.id), eq(payment.provider, 'simulado'), eq(payment.status, 'pendiente')))
            .orderBy(desc(payment.createdAt), desc(payment.id))
            .limit(1);
          return p?.ref ?? null;
        },
        mover: (ref, p) =>
          accionSimulada(
            db,
            { ref, accion: p.accion, ...(p.motivo && { motivo: p.motivo }) },
            async (cuerpo, encabezados) => (await recibirAviso(db, { proveedor: 'simulado', cuerpo, encabezados }, new Date())).status,
            new Date(),
          ),
      },
      pedido,
    ),
  );
}
