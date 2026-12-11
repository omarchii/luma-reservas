import 'server-only';
import type { DbOrTx } from '@/db';
import { listMembers } from '@/lib/accounts/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { armarFilas } from './filas';
import { listarPuestosUnaVez, plantillasUnaVez } from './lecturas';
import type { FilaPersona, PuestoEnPermisos } from './personas';

/** Lo de Permisos: la lista y, en celular, lo que se ve detrás de la cuenta de una persona. Quien la pide ya revisó `cuentas.gestionar`. */
export async function leerListaPermisos(db: DbOrTx, quienMira: string): Promise<{ filas: FilaPersona[]; puestos: PuestoEnPermisos[] }> {
  // Soporte solo se ve a sí misma, y solo cuando es ella quien mira (duda 2): para cualquier otra, `soporteQueMira` no suma nada.
  const [cuentas, lista, plantillas] = await Promise.all([listMembers(db, { soporteQueMira: quienMira }), listarPuestosUnaVez(db), plantillasUnaVez(db)]);
  const puestos: PuestoEnPermisos[] = lista.map((p) => ({ ...p, permisos: plantillas[p.clave] ?? [] }));
  const storage = getPhotoStorage();
  return { filas: armarFilas(cuentas, puestos, { yo: quienMira, ahora: new Date(), foto: (k) => storage.url(k) }), puestos };
}
