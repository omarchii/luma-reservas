import type { Equipo } from '@/lib/equipo/acceso';
import { runEquipoRead } from '@/lib/equipo/sesion';

/** Lee por la puerta, para una parte de Reportes. Si no se pudo, truena: lo pinta su `error.tsx`. */
export async function leer<T>(fn: (e: Equipo) => Promise<T>, nombre: string): Promise<T> {
  const r = await runEquipoRead(fn, nombre);
  if (!r.ok) throw new Error(r.message);
  return r.data;
}
