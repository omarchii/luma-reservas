import { redirect } from 'next/navigation';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { studioDate } from '@/lib/booking/time';
import { NO_ENCONTRADA, SIN_PERMISO } from '@/lib/equipo/acceso';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { listGallery } from '@/lib/gallery/service';
import { puedeVerClases } from '@/lib/panel/clases/dia';
import { hrefClases, leerDireccion, lunesDe } from '@/lib/panel/clases/direccion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { getPhotoStorage } from '@/lib/photos/storage';
import { requirePanelSession } from '@/lib/session';
import { medir } from '@/lib/tiempos';
import { claseAction, diaAction, diasCerradosAction, semanaAction, ventanaDeDiasAction } from './actions';
import { ClasesVista, type Leido } from './clases-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const leido = <T,>(r: ActionResult<T>): Leido<T> => (r.ok ? { ok: true, data: r.data } : { ok: false, error: r.message });

/**
 * Clases (spec 6.2). La dirección manda: `?dia=` (una fecha inválida es hoy), `&clase=` (esa clase si la persona la ve;
 * si no, solo el día) y `&vista=semana&semana=<lunes>`. Cada lectura pasa por su acción (`runEquipoRead`: «Ver como»
 * incluido). Una clase de otro día lleva a su día. Solo en pruebas (`existeElMuestrario`: `E2E=1` y no producción, A1),
 * `&fallar=dia|clase|semana` hace fallar esa lectura para sacar la captura del error, y `ventana`, la pantalla entera (`error.tsx`).
 */
export default async function ClasesPage({ searchParams }: Props) {
  return medir('clases', () => armarClases(searchParams));
}

async function armarClases(searchParams: Props['searchParams']) {
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  const permisos = permisosParaLeer(sesion);
  if (!puedeVerClases(permisos)) return <NoAccess />;
  const sp = await searchParams;
  // Antes de leer: si una clase termina justo en medio, se vuelve a leer (`useReleer`) y no al revés.
  const ahora = new Date();
  const dir = leerDireccion(sp, studioDate(ahora));
  // Solo en pruebas y nunca en producción (cambio aceptado 21 de la madre): la misma puerta que el muestrario.
  const fallar = existeElMuestrario(process.env) ? sp.fallar : undefined;
  const caida = { ok: false as const, message: 'No pudimos cargar esto.' };
  const [ventana, dia, cerrados, clase, semana, foto] = await Promise.all([
    fallar === 'ventana' ? caida : ventanaDeDiasAction(),
    fallar === 'dia' ? caida : diaAction(dir.dia),
    // Con el día, qué días de su semana están cerrados (crítica 1, decisión 1): los siete días de computadora.
    fallar === 'dia' ? caida : diasCerradosAction(dir.dia),
    dir.clase && dir.vista === 'dia' ? (fallar === 'clase' ? caida : claseAction(dir.clase)) : null,
    dir.vista === 'semana' ? (fallar === 'semana' ? caida : semanaAction(dir.semana ?? lunesDe(dir.dia))) : null,
    dir.vista === 'semana' ? fotoDelEstudio() : null,
  ]);
  if (!ventana.ok) throw new Error(ventana.message);
  if (clase?.ok && clase.data.localDate !== dir.dia) redirect(hrefClases({ dia: clase.data.localDate, clase: clase.data.id }));
  return (
    <ClasesVista
      direccion={dir}
      ventana={ventana.data}
      permisos={[...permisos]}
      dia={leido(dia)}
      // Sin poder leerlos, ninguno: los siete días dicen «Sin abrir» como su día (el día enseña su propio error).
      cerrados={cerrados.ok ? cerrados.data : []}
      clase={!clase || (!clase.ok && (clase.message === NO_ENCONTRADA || clase.message === SIN_PERMISO)) ? null : leido(clase)}
      semana={semana ? leido(semana) : null}
      foto={foto}
      leido={ahora.getTime()}
    />
  );
}

/** La foto de arriba de la semana: la primera de la galería (versión chica). */
async function fotoDelEstudio(): Promise<string | null> {
  const fotos = await listGallery(db, getPhotoStorage());
  return fotos.find((g) => g.photo)?.photo?.small ?? null;
}
