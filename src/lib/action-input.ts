import { UserFacingError } from '@/lib/errors';

const BAD_DATA = 'Revisa los datos.';

// Las server actions reciben datos que no son de fiar: se revisa el tipo antes de usarlos.
/** Texto no vacío y sin el carácter nulo: Postgres no lo guarda (22021) y saldría «Algo salió mal» (como `texto`, equipo/sesion.ts). */
export function str(v: unknown): string {
  if (typeof v !== 'string' || !v || v.includes('\u0000')) throw new UserFacingError(BAD_DATA);
  return v;
}
export function bool(v: unknown): boolean {
  if (typeof v !== 'boolean') throw new UserFacingError(BAD_DATA);
  return v;
}
export function obj(v: unknown): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new UserFacingError(BAD_DATA);
  return v as Record<string, unknown>;
}
export function int(v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new UserFacingError(BAD_DATA);
  return v;
}
export function versionOrNull(v: unknown): number | null {
  return v === null ? null : int(v);
}
export function strOrNull(v: unknown): string | null {
  return v === null ? null : str(v);
}
