import { db } from '@/db';
import { conductorDe } from '@/lib/pagos/conductores';
import { MOTIVOS_RECHAZO, type MotivoRechazo } from '@/db/schema';
import { ACCIONES_SIMULADO, AccionSimuladaError, accionSimulada, type AccionSimulado } from '@/lib/pagos/simulado';

export const runtime = 'nodejs';

/** Las únicas acciones que llevan motivo (spec 3b §4): el intento que no pasó y el cobro que ya no sirve. */
const CON_MOTIVO: readonly string[] = ['rechazar_intento', 'rechazar'];

/** El cuerpo es `{ accion, montoCents?, motivo? }`: con 1 KB (en bytes) sobra. */
const MAX_BODY = 1024;

const noExiste = () => new Response(null, { status: 404 });
const mal = (error: string, status = 400) => Response.json({ error }, { status });

/**
 * Las acciones del conductor simulado (spec §6 y 3b §15, fila 6): pagar (también tarde), en proceso, rechazar con cobro
 * vivo o muerto y su motivo, que venza, no contestar, el aviso dos veces, otro monto, reembolsos, contracargo y SPEI. Cada una cambia el simulado y manda su aviso firmado por la misma ruta que una pasarela real
 * (`/api/pagos/aviso/simulado`, E3), en la misma dirección por la que llegó esta.
 * Solo fuera de producción y con el simulado prendido: si no, 404, aunque exista PAGOS_SIMULADO_PERMITIR (I9).
 * No pide sesión: el proxy la deja pasar por la dirección del panel y la niega por la de la alumna (routeFor,
 * src/lib/alumna/host.ts). La usan la página de prueba (/dev/pasarela/[ref], E6) y las pruebas.
 */
export async function POST(request: Request, { params }: { params: Promise<{ ref: string }> }) {
  if (process.env.NODE_ENV === 'production') return noExiste();
  if (!conductorDe(db, 'simulado')) return noExiste();
  const { ref } = await params;

  // El tope, en bytes: por el tamaño declarado antes de leer, y por lo leído (sin él, o si mintió).
  const declarado = request.headers.get('content-length');
  if (declarado !== null && /^\d+$/.test(declarado.trim()) && Number(declarado) > MAX_BODY) return mal('El cuerpo es muy grande', 413);
  let body: unknown;
  try {
    const text = await request.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_BODY) return mal('El cuerpo es muy grande', 413);
    body = JSON.parse(text);
  } catch {
    return mal('El cuerpo no es JSON');
  }
  const { accion, montoCents, motivo } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (typeof accion !== 'string' || !(ACCIONES_SIMULADO as readonly string[]).includes(accion)) return mal('Esa acción no existe');
  if (montoCents !== undefined && !(typeof montoCents === 'number' && Number.isSafeInteger(montoCents) && montoCents > 0)) {
    return mal('montoCents debe ser un entero mayor que cero');
  }
  if (motivo !== undefined && !(CON_MOTIVO.includes(accion) && (MOTIVOS_RECHAZO as readonly unknown[]).includes(motivo))) {
    return mal(`motivo va solo con rechazar_intento o rechazar, y es uno de: ${MOTIVOS_RECHAZO.join(', ')}`);
  }

  const aviso = new URL('/api/pagos/aviso/simulado', request.url);
  const enviar = async (cuerpo: string, encabezados: Headers) => (await fetch(aviso, { method: 'POST', body: cuerpo, headers: encabezados })).status;
  try {
    const input = {
      ref,
      accion: accion as AccionSimulado,
      ...(montoCents !== undefined && { montoCents: montoCents as number }),
      ...(motivo !== undefined && { motivo: motivo as MotivoRechazo }),
    };
    return Response.json(await accionSimulada(db, input, enviar, new Date()));
  } catch (err) {
    if (err instanceof AccionSimuladaError) return mal(err.message, err.status);
    throw err;
  }
}
