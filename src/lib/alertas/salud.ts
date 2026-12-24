import { db } from '@/db';
import { NO_STORE } from '@/lib/http';
import { avisosEncendidos, avisosExigidos, compartida, encendidos, revisarAvisos, revisarRelojes, type EstadoSalud } from './relojes';

/** Las revisiones que comparten las rutas públicas del vigilante. */
export const saludRelojes = compartida(() => revisarRelojes(db, { ahora: new Date(), encendidos: encendidos(), arriba: process.uptime() * 1000 }));
export const saludAvisos = compartida(() => revisarAvisos(db, { ahora: new Date(), encendidos: avisosEncendidos(), exigidos: avisosExigidos(process.env, process.uptime() * 1000) }));

/** Pública: solo dice qué parte falla, sin horas ni detalles. `warn` y no `error`: el vigilante ya avisa de esto. */
export function responder(ruta: string, estado: EstadoSalud): Response {
  if (!estado.ok) console.warn(`[salud] ${ruta}: ${estado.falla.join(', ')}`);
  return Response.json(estado, { status: estado.ok ? 200 : 503, headers: NO_STORE });
}
