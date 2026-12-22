import { db } from '@/db';
import { loadStudioContact } from '@/lib/alumna/contacto';
import { getAlumna } from '@/lib/alumna/session';
import { armarReciboPdf } from '@/lib/compra/recibo-pdf';
import { reciboDeAlumna } from '@/lib/compra/recibos';
import { SITE_HOST } from '@/lib/site-url';

/*
 * «Descargar» del recibo (T6, P4; spec 3b §8): el PDF de un recibo suyo, hecho en el momento con lo que guardó. Sin sesión,
 * 401. El de otra alumna, uno que no existe o uno cancelado (no hay qué descargar): 404. No se guarda en ningún caché.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const sinPdf = (status: 401 | 404) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

/** «recibo-R-2026-00128.pdf»: del folio solo letras, números, punto y guion (nada de comillas ni saltos); vacío, «recibo.pdf». */
function nombreDelArchivo(folio: string): string {
  const limpio = folio.replace(/[^\w.-]/g, '');
  return limpio ? `recibo-${limpio}.pdf` : 'recibo.pdf';
}

export async function GET(_req: Request, ctx: { params: Promise<{ venta: string }> }): Promise<Response> {
  const alumna = await getAlumna();
  if (!alumna) return sinPdf(401);
  const { venta } = await ctx.params;
  // Un id que no es uuid no es de nadie: 404 sin preguntar a la base.
  if (!UUID.test(venta)) return sinPdf(404);
  const r = await reciboDeAlumna(db, alumna.id, venta);
  if (!r || r.estado !== 'vigente' || !r.snapshot) return sinPdf(404);
  // El pie: el WhatsApp de Datos del estudio (lo guardado, como Escríbenos) y la web (R16).
  const { whatsapp } = await loadStudioContact(db);
  const pdf = await armarReciboPdf({
    snapshot: r.snapshot,
    vigenciaDias: r.vigenciaDias,
    devoluciones: r.devoluciones,
    reemplazaA: r.reemplazaA,
    emitido: r.emitido,
    clases: r.clases,
    contacto: { whatsapp: whatsapp?.texto ?? null, web: SITE_HOST },
  });
  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nombreDelArchivo(r.snapshot.folio)}"`,
      'Cache-Control': 'no-store',
    },
  });
}
