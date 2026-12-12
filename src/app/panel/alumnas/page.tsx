import { NoAccess } from '@/components/shell/no-access';
import type { ActionResult } from '@/lib/action-result';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { NO_ALUMNA } from '@/lib/equipo/alumna-datos';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { leerDireccionAlumnas } from '@/lib/panel/alumnas/direccion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { requirePanelSession } from '@/lib/session';
import { fichaAlumnaAction, listaAlumnasAction } from './actions';
import { AlumnasVista, type Leido } from './alumnas-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const leido = <T,>(r: ActionResult<T>): Leido<T> => (r.ok ? { ok: true, data: r.data } : { ok: false, error: r.message });

/**
 * Alumnas (spec 7). La dirección manda: `?filtro=` (uno que no existe es «Todas»), `&q=` y `&alumna=` (esa ficha si es de
 * una alumna activa; si no, solo la lista). Cada lectura pasa por su acción (`runEquipoRead`: «Ver como» incluido). La
 * coach no la ve: sin `alumnas.ver`, «Sin acceso» antes de leer nada. Solo en pruebas (`existeElMuestrario`: `E2E=1` y no
 * producción), `&fallar=lista|ficha` hace fallar esa lectura para sacar la captura del error (como el cambio 16 de Hoy y Clases);
 * `&fallar=pagina` truena la página, para la de `error.tsx` (apartados A, punto 4).
 */
export default async function AlumnasPage({ searchParams }: Props) {
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  const permisos = permisosParaLeer(sesion);
  if (!permisos.has('alumnas.ver')) return <NoAccess />;
  const sp = await searchParams;
  const dir = leerDireccionAlumnas(sp);
  const fallar = existeElMuestrario(process.env) ? sp.fallar : undefined;
  if (fallar === 'pagina') throw new Error('Prueba: la página de Alumnas no cargó.');
  const caida = { ok: false as const, message: 'No pudimos cargar esto.' };
  // Al buscar se busca entre todas (ELECCIONES-P2, 2026-12-11; p2-linea.js:83-86): el filtro se queda en la dirección y
  // vuelve solo al borrar la búsqueda.
  const [lista, ficha] = await Promise.all([
    fallar === 'lista' ? caida : listaAlumnasAction({ filtro: dir.q ? 'todas' : dir.filtro, q: dir.q }),
    dir.alumna ? (fallar === 'ficha' ? caida : fichaAlumnaAction(dir.alumna)) : null,
  ]);
  // Una que no es de una alumna (o que no puede ver) deja solo la lista, como si la dirección no la trajera: sin `alumna`,
  // el título no toma el tamaño de «con ficha» y cambiar el filtro o buscar ya no la arrastran a la dirección.
  const laFicha = ficha && !(!ficha.ok && (ficha.message === NO_ALUMNA || ficha.message === SIN_PERMISO)) ? leido(ficha) : null;
  return (
    <AlumnasVista direccion={laFicha ? dir : { ...dir, alumna: null }} permisos={[...permisos]} lista={leido(lista)} ficha={laFicha} />
  );
}
