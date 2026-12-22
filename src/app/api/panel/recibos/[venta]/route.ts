import { db } from '@/db';
import { respuestaDelRecibo, sinPdf } from '@/lib/compra/recibo-respuesta';
import { reciboDeVenta } from '@/lib/compra/recibos';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { getPanelSession } from '@/lib/session';
import { isUuid } from '@/lib/validation';

/*
 * «Ver la venta» en «Por revisar» (T8, respuesta A3 del usuario): el recibo vigente de una venta, el mismo PDF que baja la
 * alumna, en la pestaña. Sin sesión (o con la cuenta dada de baja), 401. Pide `caja.ingresos`, como la página, con los
 * permisos de quien se ve en «Ver como»; sin él, 403 antes de mirar la venta. Sin recibo vigente, 404.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ venta: string }> }): Promise<Response> {
  try {
    const sesion = await getPanelSession();
    if (!sesion) return sinPdf(401);
    if (!permisosParaLeer(sesion).has('caja.ingresos')) return sinPdf(403);
    const { venta } = await ctx.params;
    if (!isUuid(venta)) return sinPdf(404);
    const r = await reciboDeVenta(db, venta);
    return r ? await respuestaDelRecibo(db, r, 'inline') : sinPdf(404);
  } catch (err) {
    console.error('[recibos] no se pudo armar el recibo de una venta', err);
    return sinPdf(500);
  }
}
