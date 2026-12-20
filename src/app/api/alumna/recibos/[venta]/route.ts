import { db } from '@/db';
import { getAlumna } from '@/lib/alumna/session';
import { armarReciboPdf } from '@/lib/compra/recibo-pdf';
import { reciboDeAlumna } from '@/lib/compra/recibos';

/*
 * «Descargar» del recibo (T6, P4; spec 3b §8): el PDF de un recibo suyo, hecho en el momento con lo que guardó. Sin sesión,
 * 401. El de otra alumna, uno que no existe o uno cancelado (no hay qué descargar): 404. No se guarda en ningún caché.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const sinPdf = (status: 401 | 404) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(_req: Request, ctx: { params: Promise<{ venta: string }> }): Promise<Response> {
  const alumna = await getAlumna();
  if (!alumna) return sinPdf(401);
  const { venta } = await ctx.params;
  // Un id que no es uuid no es de nadie: 404 sin preguntar a la base.
  if (!UUID.test(venta)) return sinPdf(404);
  const r = await reciboDeAlumna(db, alumna.id, venta);
  if (!r || r.estado !== 'vigente' || !r.snapshot) return sinPdf(404);
  const pdf = await armarReciboPdf({ snapshot: r.snapshot, vigenciaDias: r.vigenciaDias, devoluciones: r.devoluciones, reemplazaA: r.reemplazaA });
  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="recibo-${r.snapshot.folio.replace(/[^\w.-]/g, '')}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
