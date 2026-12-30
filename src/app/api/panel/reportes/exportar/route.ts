import { db } from '@/db';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { NO_STORE } from '@/lib/http';
import { esDeEstaPagina } from '@/lib/mismo-origen';
import { bajarExcel, fallo, type NoBajo, type PorQueNo } from '@/lib/reportes/bajar';
import { getPanelSession, type Member } from '@/lib/session';
import { assertWritable } from '@/lib/view-as';

/*
 * «Bajar a Excel» (spec de reportes, §10.3). POST y no GET porque deja rastro: una liga que el navegador abra sola no
 * exporta. Con la cuenta real y nunca en «Ver como». Lo demás, en `bajarExcel`.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** El cuerpo es solo el archivo y su periodo: con 1 KB sobra. */
const MAX_CUERPO = 1024;
const ESTADO: Record<PorQueNo, number> = { sesion: 401, permiso: 403, datos: 400, tope: 429, fallo: 500 };

const sinArchivo = ({ error, message }: NoBajo) => Response.json({ error, message } satisfies NoBajo, { status: ESTADO[error], headers: NO_STORE });

/** null si es de más (se deja de leer ahí, diga lo que diga su `content-length`) o si no es JSON. */
async function leerJson(request: Request): Promise<unknown> {
  const partes: Uint8Array[] = [];
  let van = 0;
  try {
    const lector = request.body?.getReader();
    for (let p = await lector?.read(); p?.value; p = await lector?.read()) {
      van += p.value.length;
      if (van > MAX_CUERPO) {
        await lector?.cancel();
        return null;
      }
      partes.push(p.value);
    }
    return JSON.parse(Buffer.concat(partes).toString());
  } catch {
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!esDeEstaPagina(request.headers)) return sinArchivo({ error: 'permiso', message: SIN_PERMISO });
  let quien: Member;
  try {
    const sesion = await getPanelSession();
    if (!sesion) return sinArchivo({ error: 'sesion', message: 'Tu sesión terminó. Vuelve a entrar.' });
    quien = assertWritable(sesion);
  } catch (err) {
    return sinArchivo(err instanceof UserFacingError ? { error: 'permiso', message: err.message } : fallo(null, err));
  }
  const r = await bajarExcel(db, quien, () => leerJson(request), request.signal);
  if (!r.ok) return sinArchivo(r);
  return new Response(new Uint8Array(r.contenido), {
    headers: { 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="${r.nombre}"`, 'Content-Length': String(r.contenido.length), ...NO_STORE },
  });
}
