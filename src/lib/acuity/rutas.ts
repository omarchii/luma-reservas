import { realpathSync } from 'node:fs';
import path from 'node:path';
import { ErrorAcuity } from './errores';

/** La raíz del repo (`src/lib/acuity` → tres arriba). */
export const RAIZ_DEL_REPO = path.resolve(__dirname, '../../..');

function dentroDe(raiz: string, ruta: string): boolean {
  const rel = path.relative(raiz, ruta);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

function real(ruta: string): string {
  try {
    return realpathSync.native(ruta);
  } catch {
    return ruta; // aún no existe
  }
}

/**
 * Los datos de las alumnas nunca van dentro del repo (`luma-reservas` es público). Devuelve la ruta resuelta, o lanza
 * `ErrorAcuity` si está dentro de la raíz del repo (también si llega por un enlace).
 */
export function assertFueraDelRepo(ruta: string): string {
  const resuelta = path.resolve(ruta);
  const raiz = real(RAIZ_DEL_REPO);
  if (dentroDe(RAIZ_DEL_REPO, resuelta) || dentroDe(raiz, real(resuelta))) {
    throw new ErrorAcuity(['Los datos de las alumnas no van dentro del repo: usa luma\\respaldos\\acuity\\<fecha>.']);
  }
  return resuelta;
}
