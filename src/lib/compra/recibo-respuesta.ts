import type { DbOrTx } from '@/db';
import { loadStudioContact } from '@/lib/alumna/contacto';
import { NO_STORE } from '@/lib/http';
import { SITE_HOST } from '@/lib/site-url';
import { armarReciboPdf } from './recibo-pdf';
import type { ReciboParaPdf } from './recibos';

/*
 * El recibo en PDF como respuesta: lo mismo para la alumna («Descargar», T6) y para el equipo («Ver la venta», T8). Quién
 * puede verlo y qué recibo es lo decide cada ruta. Nunca se guarda en un caché.
 */

export const sinPdf = (status: 401 | 403 | 404 | 500) => new Response(null, { status, headers: NO_STORE });

/** «recibo-R-2026-00128.pdf»: del folio solo letras, números, punto y guion (nada de comillas ni saltos); vacío, «recibo.pdf». */
function nombreDelArchivo(folio: string): string {
  const limpio = folio.replace(/[^\w.-]/g, '');
  return limpio ? `recibo-${limpio}.pdf` : 'recibo.pdf';
}

/** `attachment`: se baja; `inline`: se abre en la pestaña. */
export async function respuestaDelRecibo(db: DbOrTx, r: ReciboParaPdf, como: 'attachment' | 'inline'): Promise<Response> {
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
      'Content-Disposition': `${como}; filename="${nombreDelArchivo(r.snapshot.folio)}"`,
      ...NO_STORE,
    },
  });
}
