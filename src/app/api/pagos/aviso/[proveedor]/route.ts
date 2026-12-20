import { db } from '@/db';
import { recibirAviso } from '@/lib/pagos/aviso';

export const runtime = 'nodejs';

/** Un aviso de pasarela pesa unos KB: 256 KiB sobra. Sin exportar (Next solo deja exportar lo suyo desde una ruta). */
const MAX_CUERPO = 256 * 1024;

/** Lee el cuerpo sin pasar de `MAX_CUERPO` (aunque no diga su tamaño); `null` si es más. */
async function leerCuerpo(request: Request): Promise<string | null> {
  const declarado = Number(request.headers.get('content-length') ?? '0');
  if (declarado > MAX_CUERPO) return null;
  if (!request.body) return '';
  const lector = request.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_CUERPO) {
      await lector.cancel();
      return null;
    }
    partes.push(value);
  }
  return Buffer.concat(partes).toString('utf8');
}

/**
 * El aviso de la pasarela (spec del dinero, §7, «Ruta»). Sin sesión: lo autoriza su firma, que lee su conductor. Llega
 * por la dirección del panel (`routeFor` lo deja pasar ahí; por la de la alumna no existe).
 */
export async function POST(request: Request, { params }: { params: Promise<{ proveedor: string }> }) {
  const { proveedor } = await params;
  const cuerpo = await leerCuerpo(request);
  if (cuerpo === null) return new Response(null, { status: 413 });
  const { status } = await recibirAviso(db, { proveedor, cuerpo, encabezados: request.headers }, new Date());
  return new Response(null, { status });
}
